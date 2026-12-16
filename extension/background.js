import { browser, l, userMessage } from "./platform.js";
import {
  clearSitePreferences, config, configure, disconnect, finishPair, forgetIfDenied, models, request, saveChoices,
  saveSitePreference, serialize, sitePreference, snapshot, startPair, status,
} from "./connection.js";
import { LANGUAGES } from "./languages.js";

const menuId = "transstack-selection";
const jobs = new Map();
const present = new Map();
const notices = new Map();
const articleCaches = new Map();
const selectionSessions = new Map();
const selectionTools = new Map();
const trustedPages = new Set(["options.html", "popup.html"].map(path => browser.runtime.getURL(path)));
const send = (tabId, message) => browser.tabs.sendMessage(tabId, { from: "transstack", ...message }, { frameId: 0 });
const isPage = url => /^https?:\/\//i.test(url ?? "");
const pageOrigin = url => isPage(url) ? new URL(url).origin : "";
const supports = (directory, capability) => Boolean(directory?.capabilities?.[capability]);

let quick = { status: "idle", text: "", sourceLanguage: "auto", targetLanguage: "", modelId: "", result: "", error: "", modelName: "" };

function quickPublic() {
  return {
    status: quick.status, text: quick.text, sourceLanguage: quick.sourceLanguage, targetLanguage: quick.targetLanguage,
    modelId: quick.modelId, result: quick.result, error: quick.error, modelName: quick.modelName,
    requestKey: quick.id ?? "", running: quick.status === "running",
  };
}

function stopQuick() {
  if (quick.controller) quick.controller.abort();
  if (quick.status === "running") quick = { ...quick, status: "cancelled", error: "cancelled", controller: undefined };
}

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
  try { await browser.scripting.executeScript({ target: { tabId, frameIds: [0] }, files: [script] }); }
  catch { throw new Error("restricted_page"); }
}

async function closeTab(tabId) {
  stopJob(tabId);
  selectionSessions.delete(tabId);
  const id = present.get(tabId);
  present.delete(tabId);
  if (id) await send(tabId, { type: "close", id }).catch(() => {});
}

async function setSelectionTool(tab, enabled) {
  if (!tab?.id || !isPage(tab.url)) throw new Error("restricted_page");
  const tabId = tab.id;
  if (!enabled) {
    selectionTools.delete(tabId);
    await send(tabId, { type: "selectionTools", enabled: false }).catch(() => {});
    return false;
  }
  await clearMark(tabId);
  await inject(tabId);
  await send(tabId, { type: "selectionTools", enabled: true });
  selectionTools.set(tabId, tab.url);
  return true;
}

async function openWorkspace() {
  const current = await config();
  if (!current.origin) return browser.runtime.openOptionsPage();
  await browser.tabs.create({ url: current.origin + "/" });
}

async function openPdf() {
  const current = await config();
  if (!current.origin || !current.token || current.expiresAt <= Date.now()) {
    await browser.runtime.openOptionsPage();
    return;
  }
  await browser.tabs.create({ url: current.origin + "/document" });
}

function chooseModel(directory, selected) {
  const model = directory.models.find(item => item.id === (selected || directory.modelId));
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

async function startQuick(message) {
  if (quick.status === "running") throw new Error("quick_running");
  const text = typeof message.text === "string" ? message.text : "";
  if (!text.trim()) throw new Error("empty_input");
  const current = await config();
  const directory = await models(current);
  const model = chooseModel(directory, message.modelId || current.model);
  const sourceLanguage = message.sourceLanguage || "auto";
  const targetLanguage = message.targetLanguage || current.language || directory.target;
  if (sourceLanguage !== "auto" && !LANGUAGES.some(item => item.code === sourceLanguage)) throw new Error("invalid_language");
  if (!LANGUAGES.some(item => item.code === targetLanguage)) throw new Error("invalid_language");
  const maxInput = Math.min(10_000, model.maxInput, directory.maxInput);
  if ([...text].length > maxInput) throw new Error("input_too_large");
  await saveChoices(model.id, current.language || "", current.glossary);
  const job = {
    id: crypto.randomUUID(), status: "running", text, sourceLanguage, targetLanguage, modelId: model.id,
    modelName: model.displayName, result: "", error: "", controller: new AbortController(),
  };
  quick = job;
  void (async () => {
    try {
      const result = await translate(current, {
        requestId: job.id, modelId: model.id, sourceLanguage, targetLanguage, text,
        actionId: "builtin-translate",
        useGlossary: Boolean(current.glossary && supports(directory, "glossary")),
      }, job.controller.signal);
      if (quick !== job) return;
      quick = { ...job, status: "done", result: typeof result.text === "string" ? result.text : "", controller: undefined };
    } catch (error) {
      if (quick !== job) return;
      const discard = await forgetIfDenied(current, error);
      if (discard) await cancelAllExcept();
      if (quick !== job) return;
      quick = { ...job, status: job.controller.signal.aborted ? "cancelled" : "error",
        error: job.controller.signal.aborted ? "cancelled" : error.message, controller: undefined };
    }
  })();
  return quickPublic();
}

function selectionBody(session, directory, contextText) {
  const model = chooseModel(directory, session.current.model);
  const language = session.language || session.current.language || directory.target;
  const dictionary = session.actionId === "builtin-dictionary";
  return {
    model, language,
    body: {
      requestId: crypto.randomUUID(), modelId: model.id, sourceLanguage: "auto", targetLanguage: language,
      text: session.text, actionId: session.actionId,
      ...(dictionary && contextText ? { contextText } : {}),
      useGlossary: !dictionary && Boolean(session.current.glossary && supports(directory, "glossary")),
    },
  };
}

async function runSelection(tabId, session, context = false) {
  stopJob(tabId);
  const job = { id: session.panelId, url: session.url, controller: new AbortController(), selection: true };
  jobs.set(tabId, job);
  const active = () => jobs.get(tabId) === job && present.get(tabId) === session.panelId;
  try {
    session.done = false;
    const directory = await models(session.current, job.controller.signal);
    const model = chooseModel(directory, session.current.model);
    session.language = session.language || session.current.language || directory.target;
    if (session.actionId === "builtin-dictionary" && !supports(directory, "dictionary")) throw new Error("server_update_required");
    if (context && (!supports(directory, "dictionaryContext") || !session.context)) throw new Error("server_update_required");
    const names = new Intl.DisplayNames([navigator.language], { type: "language" });
    await send(tabId, { type: "selectionMeta", id: session.panelId, model: model.displayName,
      language: names.of(session.language) ?? session.language, actionId: session.actionId,
      allowContext: session.actionId === "builtin-dictionary" && supports(directory, "dictionaryContext") });
    if (!active()) return;
    if ([...session.text].length > Math.min(model.maxInput, directory.maxInput, 10_000)) throw new Error("input_too_large");
    const requestBody = selectionBody(session, directory, context ? session.context : "").body;
    const result = await translate(session.current, requestBody, job.controller.signal);
    if (!active()) return;
    session.done = true;
    session.contextResult = context;
    session.output = typeof result.text === "string" ? result.text : "";
    await send(tabId, { type: "selectionResult", id: session.panelId, text: session.output, context });
  } catch (error) {
    const discard = await forgetIfDenied(session.current, error);
    if (discard) await cancelAllExcept(tabId);
    if (discard) {
      selectionTools.delete(tabId);
      await send(tabId, { type: "selectionTools", enabled: false }).catch(() => {});
    }
    if (active()) {
      session.done = false;
      const retry = !discard && !["input_too_large", "server_update_required", "cancelled", "no_selection"].includes(error.message);
      await send(tabId, { type: "selectionError", id: session.panelId, text: userMessage(error.message),
        discard, retry }).catch(() => {});
    }
  } finally {
    if (jobs.get(tabId) === job) jobs.delete(tabId);
  }
}

async function selection(tab, retry, preset = {}) {
  if (!tab?.id || !isPage(tab.url)) throw new Error("restricted_page");
  const tabId = tab.id;
  if (jobs.get(tabId)?.article) await closeTab(tabId);
  else stopJob(tabId);
  const id = preset.panelId ?? crypto.randomUUID();
  const setup = { id, url: tab.url, controller: new AbortController(), selection: true };
  jobs.set(tabId, setup);
  const current = await config();
  let sample;
  try {
    await clearMark(tabId);
    await inject(tabId);
    if (jobs.get(tabId) !== setup) return;
    const preference = await sitePreference(tab.url);
    present.set(tabId, id);
    sample = await send(tabId, { type: "selection", id, origin: current.origin, retry,
      actionId: preset.actionId ?? "builtin-translate", presetText: preset.text ?? "", presetContext: preset.context ?? "" });
    if (jobs.get(tabId) !== setup) return;
    if (sample.error) throw new Error(sample.error);
    const actionId = preset.actionId === "builtin-dictionary" ? "builtin-dictionary" : "builtin-translate";
    const session = {
      panelId: id, url: tab.url, text: sample.text,
      context: actionId === "builtin-dictionary" ? String(sample.context ?? preset.context ?? "").slice(0, 2000) : "",
      actionId, current, language: preference.targetLanguage || current.language || "", done: false, output: "",
    };
    selectionSessions.set(tabId, session);
    jobs.delete(tabId);
    await runSelection(tabId, session, false);
  } catch (error) {
    const discard = await forgetIfDenied(current, error);
    if (discard) await cancelAllExcept(tabId);
    if (error.message === "restricted_page") await failTab(tabId, error.message);
    else await send(tabId, { type: "selectionError", id, text: userMessage(error.message),
      discard, retry: Boolean(sample?.text) && !discard && !["input_too_large", "no_selection"].includes(error.message) }).catch(() => {});
    if (jobs.get(tabId) === setup) jobs.delete(tabId);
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
    const model = chooseModel(directory, current.model);
    const preference = await sitePreference(tab.url);
    const language = preference.targetLanguage || current.language || directory.target;
    job.current = current;
    job.model = model.id;
    job.language = language;
    job.useGlossary = Boolean(current.glossary && supports(directory, "glossary"));
    job.maxInput = Math.min(2000, model.maxInput, directory.maxInput);
    job.segments = job.characters = 0;
    job.mode = preference.displayMode ?? "bilingual";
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
      model: model.displayName, language: names.of(language) ?? language, maxInput: job.maxInput, mode: job.mode });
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
    new Set(segments.map(segment => segment.id)).size !== segments.length) throw new Error("input_too_large");
  const size = segments.reduce((count, segment) => count + [...segment.text].length, 0);
  if (size > job.maxInput) throw new Error("input_too_large");
  const controller = new AbortController();
  job.batch = controller;
  try {
    const keys = new Map(await Promise.all(segments.map(async ({ id, text }) => [id, await segmentKey(text)])));
    controller.signal.throwIfAborted();
    const missing = segments.filter(({ id }) => !job.cache.has(keys.get(id)));
    const missingCharacters = missing.reduce((count, { text }) => count + [...text].length, 0);
    if (job.segments + missing.length > 40 || job.characters + missingCharacters > 12000) {
      throw new Error("round_limit");
    }
    job.segments += missing.length;
    job.characters += missingCharacters;
    const result = missing.length ? await translate(job.current, {
      requestId: crypto.randomUUID(), modelId: job.model, sourceLanguage: "auto", targetLanguage: job.language,
      segments: missing.map(({ id, text }) => ({ id, text })), useGlossary: Boolean(job.useGlossary),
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
  stopQuick();
  articleCaches.clear();
  selectionSessions.clear();
  const tabs = new Set([...present.keys(), ...jobs.keys()]);
  for (const tab of selectionTools.keys()) {
    selectionTools.delete(tab);
    await send(tab, { type: "selectionTools", enabled: false }).catch(() => {});
  }
  for (const other of tabs) {
    if (other === tabId) continue;
    await closeTab(other);
  }
}

async function fromPage(message, sender) {
  if (!sender.tab?.id || sender.frameId !== 0 || !isPage(sender.url)) throw new Error("unsupported");
  const tabId = sender.tab.id;
  if (message.type === "selectionButton") {
    if (selectionTools.get(tabId) !== sender.url) throw new Error("selection_not_enabled");
    const mode = message.mode === "dictionary" ? "builtin-dictionary" : message.mode === "paragraph" ? "builtin-translate" : "builtin-translate";
    const text = typeof message.text === "string" ? message.text.trim() : "";
    if (!text || text.length > 20_000) throw new Error(!text ? "no_selection" : "input_too_large");
    const context = typeof message.context === "string" ? message.context.trim().slice(0, 2000) : "";
    // Keep the originating tab URL in background-only memory while the request runs.
    void selection(sender.tab, false, { panelId: crypto.randomUUID(), text, context, actionId: mode }).catch(error => failTab(tabId, error.message));
    return true;
  }
  if (present.get(tabId) !== message.id) return;
  const job = jobs.get(tabId);
  if (message.type === "close") {
    stopJob(tabId);
    selectionSessions.delete(tabId);
    present.delete(tabId);
  } else if (job?.article && message.type === "articleStop") {
    job.paused = true;
    job.batch?.abort();
  } else if (job?.article && message.type === "articleResume") {
    if (job.batch) throw new Error("cancelled");
    job.paused = false;
    job.segments = job.characters = 0;
  } else if (job?.article && message.type === "articleMode") {
    if (!["original", "bilingual", "translation"].includes(message.mode)) throw new Error("invalid_input");
    job.mode = message.mode;
    await saveSitePreference(sender.url, { displayMode: message.mode });
  } else if (job?.article && message.type === "articleBatch") {
    if (sender.url !== job.url) throw new Error("cancelled");
    return articleBatch(tabId, job, message.segments);
  } else if (job?.article && message.type === "open") await openWorkspace();
  else if (job?.article) throw new Error("unsupported");
  else if (job?.selection && message.type === "stop") stopJob(tabId);
  else if (job?.selection && message.type === "retry") {
    const session = selectionSessions.get(tabId);
    if (session?.panelId === message.id) void runSelection(tabId, session, false);
  } else if (job?.selection && message.type === "open") await openWorkspace();
  else if (message.type === "dictionaryContext") {
    const session = selectionSessions.get(tabId);
    if (session?.panelId !== message.id || session.actionId !== "builtin-dictionary" || !session.context) throw new Error("unsupported");
    void runSelection(tabId, session, true);
  } else if (message.type === "saveVocabulary") {
    const session = selectionSessions.get(tabId);
    if (session?.panelId !== message.id || session.actionId !== "builtin-dictionary" || !session.done) throw new Error("unsupported");
    const word = typeof message.word === "string" ? message.word.trim().slice(0, 120) : "";
    const definition = typeof message.definition === "string" ? message.definition.trim().slice(0, 4000) : "";
    const context = typeof message.context === "string" ? message.context.trim().slice(0, 2000) : "";
    if (!word) throw new Error("invalid_input");
    const response = await request(session.current, "/vocabulary", { body: {
      word, sourceLanguage: "auto", meaningLanguage: session.language, definition, context,
    }, signal: AbortSignal.timeout(10_000) });
    return response.json();
  } else if (job?.selection && ["stop", "retry"].includes(message.type)) throw new Error("cancelled");
  else if (message.type === "open") await openWorkspace();
  else if (!job && message.type === "retry") {
    const session = selectionSessions.get(tabId);
    if (session?.panelId === message.id) void runSelection(tabId, session, false);
  }
}

async function activeTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab;
}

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
    await cancelAllExcept();
    await saveChoices(message.model, message.language, message.glossary);
  });
  if (message.type === "open") return openWorkspace();
  if (message.type === "openPdf") return openPdf();
  if (message.type === "quickSnapshot") return quickPublic();
  if (message.type === "quickStart") return startQuick(message);
  if (message.type === "quickStop") {
    stopQuick();
    return quickPublic();
  }
  if (message.type === "quickClear") {
    if (quick.status === "running") throw new Error("quick_running");
    quick = { status: "idle", text: "", sourceLanguage: "auto", targetLanguage: "", modelId: "", result: "", error: "", modelName: "" };
    return quickPublic();
  }
  const tab = await activeTab();
  if (message.type === "tabStatus") {
    const origin = pageOrigin(tab?.url);
    const article = Boolean(tab?.id && jobs.get(tab.id)?.article);
    return {
      notice: notices.get(tab?.id), reachable: Boolean(origin), article,
      pageOrigin: origin, selectionEnabled: Boolean(tab?.id && selectionTools.get(tab.id) === tab.url),
      sitePreference: origin ? await sitePreference(origin) : {},
    };
  }
  if (message.type === "toggleSelectionTool") {
    const enabled = selectionTools.get(tab?.id) === tab?.url;
    return { enabled: await setSelectionTool(tab, !enabled) };
  }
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
  if (message.type === "saveSitePreference") {
    const preference = await saveSitePreference(message.origin, message.preference ?? {});
    if (tab?.id && tab.url && pageOrigin(tab.url) === pageOrigin(message.origin) &&
        message.preference && Object.hasOwn(message.preference, "disableSelection")) {
      await setSelectionTool(tab, !message.preference.disableSelection).catch(() => {});
    }
    return preference;
  }
  if (message.type === "clearSitePreference") {
    if (message.origin) {
      await clearSitePreferences(message.origin);
      if (tab?.id && pageOrigin(tab.url) === pageOrigin(message.origin)) await setSelectionTool(tab, false).catch(() => {});
    } else await clearSitePreferences();
    return true;
  }
  throw new Error("unsupported");
}

browser.runtime.onInstalled.addListener(() => {
  void browser.contextMenus.removeAll().then(() => browser.contextMenus.create({
    id: menuId, title: l("用译桌翻译", "Translate with TransStack"), contexts: ["selection"],
  }));
});
browser.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== menuId || !tab?.id) return;
  if (info.frameId) { void failTab(tab.id, "restricted_page"); return; }
  void selection(tab, false, { actionId: "builtin-translate" }).catch(error => failTab(tab.id, error.message));
});
browser.commands.onCommand.addListener(async command => {
  const tab = await activeTab();
  if (!tab?.id) return;
  try {
    if (command === "translate-selection") await selection(tab, false, { actionId: "builtin-translate" });
    if (command === "toggle-article") {
      if (jobs.get(tab.id)?.article) await closeTab(tab.id);
      else await startArticle(tab);
    }
  } catch (error) { await failTab(tab.id, error.message); }
});
browser.tabs.onRemoved.addListener(tabId => {
  stopJob(tabId); present.delete(tabId); notices.delete(tabId); articleCaches.delete(tabId);
  selectionSessions.delete(tabId); selectionTools.delete(tabId);
});
browser.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === "loading" || change.url) {
    articleCaches.delete(tabId);
    selectionSessions.delete(tabId);
    selectionTools.delete(tabId);
    void send(tabId, { type: "selectionTools", enabled: false }).catch(() => {});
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

browser.runtime.onMessage.addListener((message, sender, reply) => {
  if (!message || sender.id !== browser.runtime.id) return false;
  const result = trustedPages.has(sender.url) ? trusted(message) : fromPage(message, sender);
  Promise.resolve(result).then(value => reply({ ok: true, value }), error => reply({ ok: false, code: error.message }));
  return true;
});
