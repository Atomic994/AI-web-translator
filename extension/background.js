import { browser, l, userMessage } from "./platform.js";
import { config, configure, disconnect, finishPair, forgetIfDenied, models, request, saveChoices, serialize, snapshot, startPair, status } from "./connection.js";

const menuId = "transstack-selection";
const jobs = new Map();
const present = new Map();
const notices = new Map();
const articleCaches = new Map();
const trustedPages = new Set(["options.html", "popup.html"].map(path => browser.runtime.getURL(path)));
const send = (tabId, message) => browser.tabs.sendMessage(tabId, { from: "transstack", ...message }, { frameId: 0 });
const isPage = url => /^https?:\/\//i.test(url ?? "");

async function clearMark(tabId) {
  notices.delete(tabId);
  await browser.action.setBadgeText({ tabId, text: "" }).catch(() => {});
}

async function failTab(tabId, code) {
  notices.set(tabId, code);
  await browser.action.setBadgeText({ tabId, text: "!" }).catch(() => {});
}

function stopJob(tabId) {
  const job = jobs.get(tabId);
  if (job) {
    jobs.delete(tabId);
    job.controller.abort();
    job.batch?.abort();
  }
  return job;
}

async function inject(tabId, script = "content.js") {
  try { await browser.scripting.executeScript({ target: { tabId }, files: [script] }); }
  catch { throw new Error("restricted_page"); }
}

async function closeTab(tabId) {
  stopJob(tabId);
  const id = present.get(tabId);
  present.delete(tabId);
  if (id) await send(tabId, { type: "close", id }).catch(() => {});
}

async function openWorkspace() {
  const current = await config();
  if (!current.origin) return browser.runtime.openOptionsPage();
  await browser.tabs.create({ url: current.origin + "/" });
}

function chooseModel(directory, current) {
  const selected = current.model || directory.modelId;
  const model = directory.models.find(item => item.id === selected);
  if (!model) throw new Error(selected ? "model_unavailable" : "no_models");
  return model;
}

async function terminal(response) {
  if (!response.headers.get("Content-Type")?.includes("text/event-stream")) throw new Error("interrupted");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("interrupted");
  let raw = "", size = 0, end;
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > 1_000_000) throw new Error("interrupted");
      raw += decoder.decode(part.value, { stream: true });
    }
    raw += decoder.decode();
    for (const frame of raw.split(/\r?\n\r?\n/)) {
      const event = /^event: (.+)$/m.exec(frame)?.[1];
      if (!["done", "error", "truncated", "cancelled"].includes(event)) continue;
      const data = /^data: (.+)$/m.exec(frame)?.[1];
      if (data) end = { event, ...JSON.parse(data) };
    }
  } catch { throw new Error("interrupted"); }
  finally { void reader.cancel().catch(() => {}); reader.releaseLock(); }
  if (end?.event !== "done") throw new Error(end?.code ?? "interrupted");
  return end;
}

async function translate(latest, body, signal, path = "/translate") {
  const cancel = () => {
    void request(latest, "/cancel", { body: { requestId: body.requestId }, signal: AbortSignal.timeout(5000) }).catch(() => {});
  };
  signal.addEventListener("abort", cancel, { once: true });
  try { return await terminal(await request(latest, path, { body, signal })); }
  finally { signal.removeEventListener("abort", cancel); }
}

async function selection(tab, retry) {
  if (!tab?.id || !isPage(tab.url)) throw new Error("restricted_page");
  const tabId = tab.id;
  if (jobs.get(tabId)?.article) await closeTab(tabId);
  else stopJob(tabId);
  const id = crypto.randomUUID();
  const job = { id, url: tab.url, controller: new AbortController() };
  jobs.set(tabId, job);
  const current = await config();
  const isCurrent = () => jobs.get(tabId) === job;
  let sample;
  try {
    await clearMark(tabId);
    await inject(tabId);
    if (!isCurrent()) return;
    present.set(tabId, id);
    sample = await send(tabId, { type: "selection", id, origin: current.origin, retry });
    if (!isCurrent()) return;
    if (sample.error) throw new Error(sample.error);
    const directory = await models(current, job.controller.signal);
    const model = chooseModel(directory, current);
    const language = current.language || directory.target;
    const names = new Intl.DisplayNames([navigator.language], { type: "language" });
    await send(tabId, { type: "selectionMeta", id, model: model.displayName, language: names.of(language) ?? language });
    if (!isCurrent()) return;
    if ([...sample.text].length > Math.min(model.maxInput, directory.maxInput)) throw new Error("input_too_large");
    const result = await translate(current, {
      requestId: id, modelId: model.id, sourceLanguage: "auto", targetLanguage: language, text: sample.text,
    }, job.controller.signal);
    if (isCurrent()) await send(tabId, { type: "selectionResult", id, text: result.text });
  } catch (error) {
    const discard = await forgetIfDenied(current, error);
    if (discard) await cancelAllExcept(tabId);
    if (isCurrent()) {
      if (error.message === "restricted_page") await failTab(tabId, error.message);
      else await send(tabId, { type: "selectionError", id, text: userMessage(error.message),
        discard, retry: Boolean(sample?.text) && !discard && !["input_too_large", "no_selection"].includes(error.message) }).catch(() => {});
    }
  } finally {
    if (isCurrent()) jobs.delete(tabId);
  }
}

async function startArticle(tab) {
  if (!tab?.id || !isPage(tab.url)) throw new Error("restricted_page");
  const tabId = tab.id;
  await closeTab(tabId);
  const job = { id: crypto.randomUUID(), url: tab.url, controller: new AbortController(), article: true };
  jobs.set(tabId, job);
  try {
    await clearMark(tabId);
    const current = await config();
    const directory = await models(current, job.controller.signal);
    const model = chooseModel(directory, current);
    const language = current.language || directory.target;
    job.current = current;
    job.model = model.id;
    job.language = language;
    job.maxInput = Math.min(2000, model.maxInput, directory.maxInput);
    job.segments = job.characters = 0;
    await inject(tabId, "article-content.js");
    if (jobs.get(tabId) !== job) return;
    const cacheKey = JSON.stringify([tab.url, current.origin, current.deviceId, model.id, language]);
    const previous = articleCaches.get(tabId);
    job.cache = previous?.key === cacheKey ? previous.value : new Map();
    articleCaches.delete(tabId);
    articleCaches.set(tabId, { key: cacheKey, value: job.cache });
    if (articleCaches.size > 8) articleCaches.delete(articleCaches.keys().next().value);
    present.set(tabId, job.id);
    const names = new Intl.DisplayNames([navigator.language], { type: "language" });
    await send(tabId, { type: "article", id: job.id, origin: current.origin,
      model: model.displayName, language: names.of(language) ?? language, maxInput: job.maxInput });
  } catch (error) {
    if (jobs.get(tabId) === job) await closeTab(tabId);
    if (job.current && await forgetIfDenied(job.current, error)) await cancelAllExcept();
    throw error;
  }
}

async function segmentKey(text) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return btoa(String.fromCharCode(...bytes));
}

async function articleBatch(tabId, job, segments) {
  if (job.paused || job.batch || job.controller.signal.aborted) throw new Error("cancelled");
  if (!Array.isArray(segments) || !segments.length || segments.length > 8 || segments.some(segment =>
    !segment || typeof segment.id !== "string" || !/^[a-zA-Z0-9_-]{1,40}$/.test(segment.id) ||
    typeof segment.text !== "string" || !segment.text.trim() || segment.text.length > 4000) ||
    new Set(segments.map(segment => segment.id)).size !== segments.length) {
    throw new Error("input_too_large");
  }
  const size = segments.reduce((count, segment) => count + [...segment.text].length, 0);
  if (size > job.maxInput || job.segments + segments.length > 40 || job.characters + size > 12000) {
    throw new Error("input_too_large");
  }
  const controller = new AbortController();
  job.batch = controller;
  job.segments += segments.length;
  job.characters += size;
  try {
    const keys = new Map(await Promise.all(segments.map(async ({ id, text }) => [id, await segmentKey(text)])));
    controller.signal.throwIfAborted();
    const missing = segments.filter(({ id }) => !job.cache.has(keys.get(id)));
    const result = missing.length ? await translate(job.current, {
      requestId: crypto.randomUUID(), modelId: job.model, sourceLanguage: "auto", targetLanguage: job.language,
      segments: missing.map(({ id, text }) => ({ id, text })),
    }, controller.signal, "/batch") : undefined;
    if (jobs.get(tabId) !== job || controller.signal.aborted) throw new Error("cancelled");
    const received = new Map();
    for (const item of Array.isArray(result?.segments) ? result.segments : []) {
      if (!item || typeof item.id !== "string") continue;
      received.set(item.id, !received.has(item.id) && typeof item.text === "string" && item.text.length <= 20_000 &&
        item.text.trim() ? item.text : null);
    }
    for (const { id } of missing) {
      const text = received.get(id);
      if (text) job.cache.set(keys.get(id), text);
    }
    const output = segments.map(({ id }) => ({ id, text: job.cache.get(keys.get(id)) ?? null }));
    while (job.cache.size > 160) job.cache.delete(job.cache.keys().next().value);
    return output;
  } catch (error) {
    if (await forgetIfDenied(job.current, error)) {
      await cancelAllExcept(tabId);
      stopJob(tabId);
    }
    throw error;
  } finally {
    delete job.batch;
  }
}

async function cancelAllExcept(tabId) {
  articleCaches.clear();
  const tabs = new Set([...present.keys(), ...jobs.keys()]);
  for (const other of tabs) {
    if (other === tabId) continue;
    await closeTab(other);
  }
}

browser.runtime.onInstalled.addListener(() => {
  void browser.contextMenus.removeAll().then(() => browser.contextMenus.create({
    id: menuId, title: l("用译桌翻译", "Translate with TransStack"), contexts: ["selection"],
  }));
});
browser.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== menuId || !tab?.id) return;
  if (info.frameId) { void failTab(tab.id, "restricted_page"); return; }
  void selection(tab, false).catch(error => failTab(tab.id, error.message));
});
browser.tabs.onRemoved.addListener(tabId => {
  stopJob(tabId); present.delete(tabId); notices.delete(tabId); articleCaches.delete(tabId);
});
browser.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === "loading" || change.url) {
    articleCaches.delete(tabId);
    void closeTab(tabId);
    void clearMark(tabId);
  }
});
browser.runtime.onConnect.addListener(port => {
  const { sender } = port;
  const tabId = sender?.tab?.id;
  if (sender?.id !== browser.runtime.id || sender.frameId !== 0 || !isPage(sender.url) ||
      !tabId || present.get(tabId) !== port.name) return;
  port.onDisconnect.addListener(() => {
    if (present.get(tabId) !== port.name) return;
    stopJob(tabId);
    present.delete(tabId);
  });
});

async function trusted(message) {
  if (message.type === "snapshot") {
    const state = await snapshot();
    if (["device_unauthorized", "extensions_disabled"].includes(state.error)) await cancelAllExcept();
    return state;
  }
  if (message.type === "configure") return serialize(async () => { await cancelAllExcept(); await configure(message.origin); });
  if (message.type === "test") return status(await config());
  if (message.type === "startPair") return serialize(startPair);
  if (message.type === "finishPair") return serialize(finishPair);
  if (message.type === "disconnect") return serialize(async () => { await cancelAllExcept(); return disconnect(); });
  if (message.type === "choices") return serialize(async () => {
    await saveChoices(message.model, message.language);
    await cancelAllExcept();
  });
  if (message.type === "open") return openWorkspace();
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (message.type === "tabStatus") return {
    notice: notices.get(tab?.id), reachable: isPage(tab?.url), article: Boolean(jobs.get(tab?.id)?.article),
  };
  if (message.type === "startArticle") return startArticle(tab);
  if (message.type === "restoreArticle") {
    if (jobs.get(tab?.id)?.article) await closeTab(tab.id);
    return;
  }
  if (message.type === "translateSelection") {
    if (!tab?.id || !isPage(tab.url)) throw new Error("restricted_page");
    void selection(tab, false).catch(error => failTab(tab.id, error.message));
    return true;
  }
  throw new Error("unsupported");
}

async function fromPage(message, sender) {
  if (!sender.tab?.id || sender.frameId !== 0 || !isPage(sender.url)) throw new Error("unsupported");
  const tabId = sender.tab.id;
  if (present.get(tabId) !== message.id) return;
  const job = jobs.get(tabId);
  if (message.type === "close") { stopJob(tabId); present.delete(tabId); }
  else if (job?.article && message.type === "articleStop") {
    job.paused = true;
    job.batch?.abort();
  }
  else if (job?.article && message.type === "articleResume") {
    if (job.batch) throw new Error("cancelled");
    job.paused = false;
    job.segments = job.characters = 0;
  }
  else if (job?.article && message.type === "articleBatch") {
    if (sender.url !== job.url) throw new Error("cancelled");
    return articleBatch(tabId, job, message.segments);
  }
  else if (job?.article && message.type === "open") await openWorkspace();
  else if (job?.article) throw new Error("unsupported");
  else if (message.type === "stop") stopJob(tabId);
  else if (message.type === "retry") void selection({ id: tabId, url: sender.url }, true).catch(error => failTab(tabId, error.message));
  else if (message.type === "open") await openWorkspace();
}

browser.runtime.onMessage.addListener((message, sender, reply) => {
  if (!message || sender.id !== browser.runtime.id) return false;
  const result = trustedPages.has(sender.url) ? trusted(message) : fromPage(message, sender);
  result.then(value => reply({ ok: true, value }), error => reply({ ok: false, code: error.message }));
  return true;
});
