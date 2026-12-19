import { browser, l, userMessage } from "./platform.js";
import {
  clearSitePreferences, config, configure, disconnect, finishPair, forgetIfDenied, models, request, saveChoices,
  saveSitePreference, serialize, sitePreference, snapshot, startPair, status,
} from "./connection.js";
import { LANGUAGES } from "./languages.js";
import { read as readConnection, updateGuide } from "./state.js";
import {
  MAX_BATCH_SEGMENTS, MAX_ENTRY_CHARS, MAX_ROUND_CHARS, MAX_ROUND_SEGMENTS, charCount, classifyBatchFailure,
  packFragments, prepareEntry, taskScope,
} from "./core.js";

const menuId = "transstack-selection";
const paragraphMenuId = "transstack-paragraph";
const articleJobs = new Map();
const articleCaches = new Map();
const selectionSessions = new Map();
const selectionSetups = new Map();
const notices = new Map();
const selectionTools = new Map();
const trustedPages = new Set(["options.html", "popup.html", "welcome.html"].map(path => browser.runtime.getURL(path)));
const openGuide = () => browser.tabs.create({ url: browser.runtime.getURL("welcome.html") });
const send = (tabId, message) => browser.tabs.sendMessage(tabId, { from: "transstack", ...message }, { frameId: 0 });
const isPage = url => /^https?:\/\//i.test(url ?? "");
const pageOrigin = url => isPage(url) ? new URL(url).origin : "";
const supports = (directory, capability) => Boolean(directory?.capabilities?.[capability]);
const initialQuick = () => ({
  status: "idle", text: "", sourceLanguage: "auto", targetLanguage: "", secondTargetLanguage: "",
  modelId: "", result: "", secondResult: "", secondStatus: "idle", secondError: "",
  detectedLanguage: "", error: "", modelName: "",
});
let quick = initialQuick();
let runtimeEpoch = 0;

function quickPublic() {
  return {
    status: quick.status, text: quick.text, sourceLanguage: quick.sourceLanguage, targetLanguage: quick.targetLanguage,
    secondTargetLanguage: quick.secondTargetLanguage, secondResult: quick.secondResult,
    secondStatus: quick.secondStatus, secondError: quick.secondError, detectedLanguage: quick.detectedLanguage,
    modelId: quick.modelId, result: quick.result, error: quick.error, modelName: quick.modelName,
    requestKey: quick.id ?? "", running: quick.status === "running" || quick.secondStatus === "running",
  };
}

function resetQuick() {
  if (quick.controller) quick.controller.abort();
  quick = initialQuick();
}

function stopQuick() {
  if (quick.controller) quick.controller.abort();
  if (quick.status === "running") quick = { ...quick, status: "cancelled", error: "cancelled", controller: undefined };
  if (quick.secondStatus === "running") quick = { ...quick, secondStatus: "cancelled", secondError: "cancelled", controller: undefined };
}

function quickIdentity(current) {
  return [current?.origin ?? "", current?.deviceId ?? "", current?.expiresAt ?? ""].join("|");
}

async function syncQuickScope() {
  if (!quick.identity) return;
  const current = await config();
  if (!current.token || current.expiresAt <= Date.now() || quick.identity !== quickIdentity(current)) resetQuick();
}

async function clearMark(tabId) {
  notices.delete(tabId);
  await browser.action.setBadgeText({ tabId, text: "" }).catch(() => {});
}

async function failTab(tabId, code) {
  notices.set(tabId, code);
  await browser.action.setBadgeText({ tabId, text: "!" }).catch(() => {});
}

function stopArticle(tabId, { notify = true, clearCache = true } = {}) {
  const job = articleJobs.get(tabId);
  if (job) {
    articleJobs.delete(tabId);
    job.controller.abort();
    job.batch?.abort();
    if (notify) void send(tabId, { type: "close", id: job.id }).catch(() => {});
  }
  if (clearCache) articleCaches.delete(tabId);
  return job;
}

function closeSelection(tabId, { notify = true } = {}) {
  const session = selectionSessions.get(tabId);
  const setup = selectionSetups.get(tabId);
  session?.controller?.abort();
  setup?.controller?.abort();
  selectionSessions.delete(tabId);
  selectionSetups.delete(tabId);
  const id = session?.panelId ?? setup?.id;
  if (notify && id) void send(tabId, { type: "close", id }).catch(() => {});
  return session;
}

function clearTabState(tabId, { notify = false } = {}) {
  stopArticle(tabId, { notify, clearCache: true });
  closeSelection(tabId, { notify });
  selectionTools.delete(tabId);
  notices.delete(tabId);
  articleCaches.delete(tabId);
  if (notify) void send(tabId, { type: "selectionTools", enabled: false }).catch(() => {});
}

async function invalidateRuntime() {
  runtimeEpoch++;
  resetQuick();
  const articleMessages = [...articleJobs.entries()].map(([tabId, job]) => ({ tabId, id: job.id }));
  const selectionMessages = [...selectionSessions.entries()].map(([tabId, session]) => ({ tabId, id: session.panelId }));
  const setupMessages = [...selectionSetups.entries()].map(([tabId, setup]) => ({ tabId, id: setup.id }));
  const toolTabs = [...selectionTools.keys()];
  for (const job of articleJobs.values()) {
    job.controller.abort();
    job.batch?.abort();
  }
  for (const session of selectionSessions.values()) session.controller?.abort();
  for (const setup of selectionSetups.values()) setup.controller.abort();
  articleJobs.clear();
  articleCaches.clear();
  selectionSessions.clear();
  selectionSetups.clear();
  selectionTools.clear();
  notices.clear();
  await Promise.allSettled([
    ...articleMessages.map(({ tabId, id }) => send(tabId, { type: "close", id })),
    ...[...selectionMessages, ...setupMessages].map(({ tabId, id }) => send(tabId, { type: "close", id })),
    ...toolTabs.map(tabId => send(tabId, { type: "selectionTools", enabled: false })),
  ]);
}

async function inject(tabId, script = "content.js") {
  try { await browser.scripting.executeScript({ target: { tabId, frameIds: [0] }, files: [script] }); }
  catch { throw new Error("restricted_page"); }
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
    return { opened: false, code: "not_paired" };
  }
  try {
    await status(current);
    await models(current, AbortSignal.timeout(8000));
  } catch (error) {
    if (await forgetIfDenied(current, error)) await invalidateRuntime();
    return { opened: false, code: error.message };
  }
  await browser.tabs.create({ url: current.origin + "/document" });
  return { opened: true, url: current.origin + "/document" };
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
  let raw = "", size = 0, end, meta;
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
      if (event === "meta") {
        const data = /^data: (.+)$/m.exec(frame)?.[1];
        if (data) {
          try { meta = JSON.parse(data); } catch { meta = undefined; }
        }
        continue;
      }
      if (!["done", "error", "truncated", "cancelled"].includes(event)) continue;
      const data = /^data: (.+)$/m.exec(frame)?.[1];
      if (data) end = { event, ...JSON.parse(data) };
    }
  } catch { throw new Error("interrupted"); }
  finally { void reader.cancel().catch(() => {}); reader.releaseLock(); }
  if (end?.event !== "done") {
    const error = new Error(end?.code ?? "interrupted");
    error.terminal = Boolean(end);
    throw error;
  }
  return { ...end, detectedLanguage: typeof meta?.detectedLanguage === "string" ? meta.detectedLanguage : "" };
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
  await syncQuickScope();
  if (quick.status === "running") throw new Error("quick_running");
  if (quick.secondStatus === "running") throw new Error("quick_running");
  const text = typeof message.text === "string" ? message.text : "";
  if (!text.trim()) throw new Error("empty_input");
  const current = await config();
  const epoch = runtimeEpoch;
  const directory = await models(current);
  if (epoch !== runtimeEpoch) throw new Error("cancelled");
  const model = chooseModel(directory, message.modelId || current.model);
  const sourceLanguage = message.sourceLanguage || "auto";
  const targetLanguage = message.targetLanguage || current.language || directory.target;
  if (sourceLanguage !== "auto" && !LANGUAGES.some(item => item.code === sourceLanguage)) throw new Error("invalid_language");
  if (!LANGUAGES.some(item => item.code === targetLanguage)) throw new Error("invalid_language");
  const secondTargetLanguage = typeof message.secondTargetLanguage === "string" ? message.secondTargetLanguage : "";
  if (secondTargetLanguage && (!LANGUAGES.some(item => item.code === secondTargetLanguage) ||
      secondTargetLanguage === targetLanguage)) throw new Error("invalid_language");
  const maxInput = Math.min(10_000, model.maxInput, directory.maxInput);
  if (charCount(text) > maxInput) throw new Error("input_too_large");
  await saveChoices(model.id, current.language || "", current.glossary);
  if (epoch !== runtimeEpoch) throw new Error("cancelled");
  const job = {
    id: crypto.randomUUID(), status: "running", text, sourceLanguage, targetLanguage, modelId: model.id,
    secondTargetLanguage, secondRequestId: secondTargetLanguage ? crypto.randomUUID() : "",
    modelName: model.displayName, result: "", error: "", detectedLanguage: "",
    secondResult: "", secondStatus: secondTargetLanguage ? "pending" : "idle", secondError: "",
    controller: new AbortController(), identity: quickIdentity(current), scope: taskScope(current, directory),
  };
  quick = job;
  void (async () => {
    const body = requestId => ({
      requestId, modelId: model.id, sourceLanguage, targetLanguage,
      text, actionId: "builtin-translate",
      useGlossary: Boolean(current.glossary && supports(directory, "glossary")),
    });
    const failure = async (requestId, error, part) => {
      const discard = await forgetIfDenied(current, error);
      if (discard) {
        await invalidateRuntime();
        return;
      }
      if (quick !== job) return;
      const cancelled = job.controller.signal.aborted || error.message === "cancelled";
      if (part === "primary") {
        job.status = cancelled ? "cancelled" : "error";
        job.error = cancelled ? "cancelled" : error.message;
        if (job.secondStatus === "pending") job.secondStatus = "idle";
      } else {
        job.secondStatus = cancelled ? "cancelled" : "error";
        job.secondError = cancelled ? "cancelled" : error.message;
      }
    };
    try {
      const result = await translate(current, body(job.id), job.controller.signal);
      if (quick !== job) return;
      job.status = "done";
      job.result = typeof result.text === "string" ? result.text : "";
      job.detectedLanguage = result.detectedLanguage || "";
      if (!job.secondTargetLanguage) {
        job.controller = undefined;
        return;
      }
      if (job.controller.signal.aborted) {
        job.secondStatus = "cancelled";
        return;
      }
      job.secondStatus = "running";
      try {
        const second = await translate(current, { ...body(job.secondRequestId), targetLanguage: job.secondTargetLanguage },
          job.controller.signal);
        if (quick !== job) return;
        job.secondResult = typeof second.text === "string" ? second.text : "";
        job.secondStatus = "done";
        job.controller = undefined;
      } catch (error) {
        await failure(job.secondRequestId, error, "secondary");
        if (quick === job) job.controller = undefined;
      }
    } catch (error) {
      await failure(job.id, error, "primary");
      if (quick === job) job.controller = undefined;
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
  if (selectionSessions.get(tabId) !== session) return;
  session.controller?.abort();
  const controller = new AbortController();
  session.controller = controller;
  const active = () => selectionSessions.get(tabId) === session && session.controller === controller;
  try {
    session.done = false;
    const directory = await models(session.current, controller.signal);
    if (!active()) return;
    const model = chooseModel(directory, session.current.model);
    session.language = session.language || session.current.language || directory.target;
    session.directory = directory;
    const dictionary = session.actionId === "builtin-dictionary";
    if (dictionary && !supports(directory, "dictionary")) throw new Error("server_update_required");
    if (context && (!supports(directory, "dictionaryContext") || !session.context)) throw new Error("server_update_required");
    const names = new Intl.DisplayNames([navigator.language], { type: "language" });
    const allowContext = dictionary && supports(directory, "dictionaryContext") && Boolean(session.context);
    const allowSave = dictionary && supports(directory, "saveVocabulary");
    await send(tabId, { type: "selectionMeta", id: session.panelId, model: model.displayName,
      language: names.of(session.language) ?? session.language, languageCode: session.language, actionId: session.actionId,
      allowContext, allowSave });
    if (!active()) return;
    const maxInput = Math.min(model.maxInput, directory.maxInput ?? model.maxInput, 10_000);
    if (charCount(session.text) + (context ? charCount(session.context) : 0) > maxInput) throw new Error("input_too_large");
    const requestBody = selectionBody(session, directory, context ? session.context : "").body;
    const result = await translate(session.current, requestBody, controller.signal);
    if (!active()) return;
    session.done = true;
    session.contextResult = context;
    session.output = typeof result.text === "string" ? result.text : "";
    await send(tabId, { type: "selectionResult", id: session.panelId, text: session.output, context });
  } catch (error) {
    const discard = await forgetIfDenied(session.current, error);
    if (discard) {
      await invalidateRuntime();
      return;
    }
    if (active() && error.message !== "cancelled") {
      session.done = false;
      const retry = !["input_too_large", "server_update_required", "no_selection"].includes(error.message);
      await send(tabId, { type: "selectionError", id: session.panelId, text: userMessage(error.message),
        code: error.message, discard: false, retry }).catch(() => {});
    }
  } finally {
    if (session.controller === controller) session.controller = undefined;
  }
}

async function selection(tab, retry, preset = {}) {
  if (!tab?.id || !isPage(tab.url)) throw new Error("restricted_page");
  const tabId = tab.id;
  closeSelection(tabId);
  const id = preset.panelId ?? crypto.randomUUID();
  const controller = new AbortController();
  const setup = { id, url: tab.url, controller };
  selectionSetups.set(tabId, setup);
  let current;
  let sample;
  try {
    await clearMark(tabId);
    current = await config();
    await inject(tabId);
    if (selectionSetups.get(tabId) !== setup) return;
    const preference = await sitePreference(tab.url);
    sample = await send(tabId, { type: "selection", id, origin: current.origin, retry,
      actionId: preset.actionId ?? "builtin-translate", presetText: preset.text ?? "", presetContext: preset.context ?? "",
      presetTargetKey: preset.targetKey ?? "" });
    if (selectionSetups.get(tabId) !== setup) return;
    if (sample?.error) throw new Error(sample.error);
    const actionId = preset.actionId === "builtin-dictionary" ? "builtin-dictionary" : "builtin-translate";
    const session = {
      panelId: id, url: tab.url, text: sample.text,
      context: actionId === "builtin-dictionary" ? String(sample.context ?? preset.context ?? "").slice(0, 2000) : "",
      actionId, current, language: preference.targetLanguage || current.language || "", done: false, output: "",
    };
    selectionSetups.delete(tabId);
    selectionSessions.set(tabId, session);
    await runSelection(tabId, session, false);
  } catch (error) {
    if (selectionSetups.get(tabId) === setup) selectionSetups.delete(tabId);
    const discard = current ? await forgetIfDenied(current, error) : false;
    if (discard) {
      await invalidateRuntime();
      return;
    }
    if (error.message === "restricted_page") await failTab(tabId, error.message);
    else await send(tabId, { type: "selectionError", id, text: userMessage(error.message),
      code: error.message, discard: false,
      retry: Boolean(sample?.text) && !["input_too_large", "no_selection"].includes(error.message) }).catch(() => {});
  }
}

async function startArticle(tab, preset = {}) {
  if (!tab?.id || !isPage(tab.url)) throw new Error("restricted_page");
  const tabId = tab.id;
  stopArticle(tabId, { notify: true, clearCache: false });
  const job = {
    id: crypto.randomUUID(), url: tab.url, controller: new AbortController(), article: true,
    roundSegments: 0, roundCharacters: 0, totalSegments: 0, totalCharacters: 0,
    regionKey: typeof preset.regionKey === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(preset.regionKey)
      ? preset.regionKey : "",
  };
  articleJobs.set(tabId, job);
  try {
    await clearMark(tabId);
    const current = await config();
    job.current = current;
    const directory = await models(current, job.controller.signal);
    const model = chooseModel(directory, current.model);
    const preference = await sitePreference(tab.url);
    const language = preference.targetLanguage || current.language || directory.target;
    job.model = model.id;
    job.language = language;
    job.useGlossary = Boolean(current.glossary && supports(directory, "glossary"));
    job.maxInput = Math.max(1, Math.min(2000, model.maxInput, directory.maxInput ?? 2000));
    job.mode = preference.displayMode ?? "bilingual";
    await inject(tabId, "article-content.js");
    if (articleJobs.get(tabId) !== job) return;
    const cacheKey = JSON.stringify([tab.url, current.origin, current.deviceId, model.id, language]);
    const previous = articleCaches.get(tabId);
    job.cache = previous?.key === cacheKey ? previous.value : new Map();
    job.fragmentCache = previous?.key === cacheKey ? previous.fragments : new Map();
    articleCaches.delete(tabId);
    articleCaches.set(tabId, { key: cacheKey, value: job.cache, fragments: job.fragmentCache });
    if (articleCaches.size > 8) articleCaches.delete(articleCaches.keys().next().value);
    const names = new Intl.DisplayNames([navigator.language], { type: "language" });
    await send(tabId, { type: "article", id: job.id, origin: current.origin,
      model: model.displayName, language: names.of(language) ?? language, maxInput: job.maxInput, mode: job.mode,
      regionKey: job.regionKey });
  } catch (error) {
    if (articleJobs.get(tabId) === job) stopArticle(tabId, { notify: true, clearCache: true });
    if (job.current && await forgetIfDenied(job.current, error)) await invalidateRuntime();
    throw error;
  }
}

async function translateParagraph(tab) {
  if (!tab?.id || !isPage(tab.url)) throw new Error("restricted_page");
  const tabId = tab.id;
  await inject(tabId, "content.js");
  const target = await send(tabId, { type: "paragraphTarget" });
  if (target?.closed) return true;
  if (target?.error) throw new Error(target.error);
  const text = typeof target?.text === "string" ? target.text.trim() : "";
  if (!text) throw new Error("no_paragraph");
  if (charCount(text) > 10_000) throw new Error("input_too_large");
  await selection(tab, false, {
    panelId: crypto.randomUUID(), text, actionId: "builtin-translate",
    targetKey: typeof target.key === "string" ? target.key : "",
  });
  return true;
}

async function startRegionPicker(tab) {
  if (!tab?.id || !isPage(tab.url)) throw new Error("restricted_page");
  const tabId = tab.id;
  if (articleJobs.get(tabId)?.article) stopArticle(tabId, { notify: true, clearCache: true });
  await inject(tabId, "content.js");
  await send(tabId, { type: "regionPick" });
  return true;
}

async function segmentKey(text) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return btoa(String.fromCharCode(...bytes));
}

function cacheSet(map, key, value, limit) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > limit) map.delete(map.keys().next().value);
}

function aggregateFragments(group, read) {
  let output = "";
  for (const fragment of group.fragments) {
    const value = read(fragment);
    if (typeof value !== "string") return null;
    output += (output && fragment.joiner ? fragment.joiner : "") + value;
  }
  return output.trim();
}

async function articleBatch(tabId, job, segments) {
  if (articleJobs.get(tabId) !== job || job.paused || job.batch || job.controller.signal.aborted) {
    throw new Error("cancelled");
  }
  if (!Array.isArray(segments) || !segments.length || segments.length > MAX_BATCH_SEGMENTS ||
      segments.some(segment => !segment || typeof segment.id !== "string" || !/^[a-zA-Z0-9_-]{1,24}$/.test(segment.id) ||
        typeof segment.text !== "string" || !segment.text.trim()) ||
      new Set(segments.map(segment => segment.id)).size !== segments.length) throw new Error("input_too_large");

  const results = new Map();
  const prepared = [];
  for (const segment of segments) {
    if (charCount(segment.text) > MAX_ENTRY_CHARS) {
      results.set(segment.id, { id: segment.id, text: null, state: "failed", error: "input_too_large" });
      continue;
    }
    const entry = prepareEntry(segment, job.maxInput);
    if (!entry) results.set(segment.id, { id: segment.id, text: null, state: "failed", error: "input_too_large" });
    else prepared.push(entry);
  }
  if (!prepared.length) return segments.map(({ id }) => results.get(id));

  const groups = new Map();
  for (const entry of prepared) {
    const key = await segmentKey(entry.text);
    entry.key = key;
    if (!groups.has(key)) {
      groups.set(key, {
        key, text: entry.text, entries: [],
        fragments: entry.fragments.map((fragment, index) => ({
          ...fragment, index, cacheKey: `${key}:${index}`,
        })),
      });
    }
    groups.get(key).entries.push(entry);
  }

  const accepted = [];
  const unsent = [];
  for (const group of groups.values()) {
    if (job.cache.has(group.key)) {
      for (const entry of group.entries) {
        results.set(entry.id, { id: entry.id, text: job.cache.get(group.key), state: "done" });
      }
      continue;
    }
    group.missing = group.fragments.filter(fragment => !job.fragmentCache.has(fragment.cacheKey));
    if (!group.missing.length) {
      const text = aggregateFragments(group, fragment => job.fragmentCache.get(fragment.cacheKey));
      cacheSet(job.cache, group.key, text, 160);
      for (const entry of group.entries) results.set(entry.id, { id: entry.id, text, state: "done" });
      continue;
    }
    const chars = group.missing.reduce((total, fragment) => total + charCount(fragment.text), 0);
    if (job.roundSegments + group.missing.length > MAX_ROUND_SEGMENTS ||
        job.roundCharacters + chars > MAX_ROUND_CHARS) {
      unsent.push(group);
      continue;
    }
    accepted.push(group);
  }
  if (!accepted.length && unsent.length) throw new Error("round_limit");

  const queue = [];
  for (const group of accepted) {
    for (const fragment of group.missing) queue.push({ fragment, group });
  }
  const batches = packFragments(queue.map(item => item.fragment), job.maxInput);
  const batchResults = new Map();
  const controller = new AbortController();
  job.batch = controller;
  let stopSending = false;
  try {
    outer: for (const batch of batches) {
      if (stopSending || controller.signal.aborted) {
        for (const fragment of batch.fragments) batchResults.set(fragment.id, { state: "unsent" });
        continue;
      }
      if (job.roundSegments + batch.fragments.length > MAX_ROUND_SEGMENTS ||
          job.roundCharacters + batch.characters > MAX_ROUND_CHARS) {
        for (const fragment of batch.fragments) batchResults.set(fragment.id, { state: "unsent", error: "round_limit" });
        stopSending = true;
        continue;
      }
      job.roundSegments += batch.fragments.length;
      job.roundCharacters += batch.characters;
      job.totalSegments += batch.fragments.length;
      job.totalCharacters += batch.characters;
      try {
        const result = await translate(job.current, {
          requestId: crypto.randomUUID(), modelId: job.model, sourceLanguage: "auto", targetLanguage: job.language,
          segments: batch.fragments.map(({ id, text }) => ({ id, text })), useGlossary: Boolean(job.useGlossary),
        }, controller.signal, "/batch");
        if (articleJobs.get(tabId) !== job || controller.signal.aborted) throw new Error("cancelled");
        const received = new Map();
        for (const item of Array.isArray(result?.segments) ? result.segments : []) {
          if (!item || typeof item.id !== "string") continue;
          received.set(item.id, !received.has(item.id) && typeof item.text === "string" && item.text.length <= 20_000 &&
            item.text.trim() ? item.text : null);
        }
        for (const fragment of batch.fragments) {
          const text = received.get(fragment.id);
          if (text) {
            batchResults.set(fragment.id, { state: "done", text });
            cacheSet(job.fragmentCache, fragment.cacheKey, text, 400);
          } else batchResults.set(fragment.id, { state: "failed", error: "upstream_empty" });
        }
      } catch (error) {
        if (await forgetIfDenied(job.current, error)) {
          await invalidateRuntime();
          throw error;
        }
        const state = classifyBatchFailure(error);
        for (const fragment of batch.fragments) batchResults.set(fragment.id, { state, error: error.message });
        stopSending = true;
        continue outer;
      }
    }

    for (const group of accepted) {
      let state = "done", error = "";
      const outputs = new Map();
      for (const fragment of group.fragments) {
        if (job.fragmentCache.has(fragment.cacheKey)) {
          outputs.set(fragment.id, job.fragmentCache.get(fragment.cacheKey));
          continue;
        }
        const result = batchResults.get(fragment.id) ?? { state: "unsent", error: "round_limit" };
        if (result.state === "done") outputs.set(fragment.id, result.text);
        else {
          if (state === "done" || (state === "unsent" && result.state === "unknown") ||
              (state === "unsent" && result.state === "failed")) {
            state = result.state;
            error = result.error ?? "";
          }
        }
      }
      for (const entry of group.entries) {
        if (state === "done") {
          const text = aggregateFragments(group, fragment => outputs.get(fragment.id));
          if (!text) {
            results.set(entry.id, { id: entry.id, text: null, state: "failed", error: "upstream_empty" });
            continue;
          }
          cacheSet(job.cache, group.key, text, 160);
          results.set(entry.id, { id: entry.id, text, state: "done" });
        } else {
          results.set(entry.id, { id: entry.id, text: null, state, error });
        }
      }
    }
    for (const group of unsent) {
      for (const entry of group.entries) {
        results.set(entry.id, { id: entry.id, text: null, state: "unsent", error: "round_limit" });
      }
    }
    if (job.article && !job.regionKey && articleJobs.get(tabId) === job && !controller.signal.aborted &&
        accepted.some(group => group.entries.some(entry => results.get(entry.id)?.state === "done") &&
          group.fragments.some(fragment => batchResults.get(fragment.id)?.state === "done"))) {
      // Store only a completion flag. The guide never receives the page or the translation.
      void updateGuide("completed", true).catch(() => {});
    }
    return segments.map(({ id }) => results.get(id) ?? { id, text: null, state: "failed", error: "interrupted" });
  } finally {
    if (job.batch === controller) delete job.batch;
  }
}

async function fromPage(message, sender) {
  if (!sender.tab?.id || sender.frameId !== 0 || !isPage(sender.url)) throw new Error("unsupported");
  const tabId = sender.tab.id;
  if (message.type === "selectionButton") {
    if (selectionTools.get(tabId) !== sender.url) throw new Error("selection_not_enabled");
    const mode = message.mode === "dictionary" ? "builtin-dictionary" : "builtin-translate";
    const text = typeof message.text === "string" ? message.text.trim() : "";
    if (!text) throw new Error("no_selection");
    if (charCount(text) > 20_000) throw new Error("input_too_large");
    const context = typeof message.context === "string" ? message.context.trim().slice(0, 2000) : "";
    void selection(sender.tab, false, { panelId: crypto.randomUUID(), text, context, actionId: mode })
      .catch(error => failTab(tabId, error.message));
    return true;
  }
  if (message.type === "regionSelected") {
    const regionKey = typeof message.regionKey === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(message.regionKey)
      ? message.regionKey : "";
    if (!regionKey) throw new Error("invalid_input");
    await startArticle(sender.tab, { regionKey });
    return true;
  }

  const article = articleJobs.get(tabId);
  if (article && article.id === message.id && article.url === sender.url) {
    if (message.type === "close") {
      stopArticle(tabId, { notify: false, clearCache: true });
      return true;
    }
    if (message.type === "articleStop") {
      article.paused = true;
      const batch = article.batch;
      if (batch) {
        delete article.batch;
        batch.abort();
      }
      return true;
    }
    if (message.type === "articleResume") {
      if (article.batch) throw new Error("cancelled");
      article.paused = false;
      if (message.nextRound === true) {
        article.roundSegments = 0;
        article.roundCharacters = 0;
      }
      return true;
    }
    if (message.type === "articleMode") {
      if (!["original", "bilingual", "translation"].includes(message.mode)) throw new Error("invalid_input");
      article.mode = message.mode;
      await saveSitePreference(sender.url, { displayMode: message.mode });
      return true;
    }
    if (message.type === "articleBatch") return articleBatch(tabId, article, message.segments);
    if (message.type === "open") { await openWorkspace(); return true; }
    throw new Error("unsupported");
  }

  const session = selectionSessions.get(tabId);
  if (session && session.panelId === message.id && session.url === sender.url) {
    if (message.type === "close") {
      closeSelection(tabId, { notify: false });
      return true;
    }
    if (message.type === "stop") {
      session.controller?.abort();
      session.done = false;
      return true;
    }
    if (message.type === "retry") {
      void runSelection(tabId, session, false);
      return true;
    }
    if (message.type === "editQuery") {
      if (session.actionId !== "builtin-dictionary") throw new Error("unsupported");
      const text = typeof message.text === "string" ? message.text.trim() : "";
      if (!text || charCount(text) > 120) throw new Error("invalid_input");
      session.text = text;
      session.context = "";
      session.done = false;
      session.output = "";
      void runSelection(tabId, session, false);
      return true;
    }
    if (message.type === "dictionaryContext") {
      if (session.actionId !== "builtin-dictionary" || !session.context) throw new Error("unsupported");
      void runSelection(tabId, session, true);
      return true;
    }
    if (message.type === "saveVocabulary") {
      if (session.actionId !== "builtin-dictionary" || !session.done || !supports(session.directory, "saveVocabulary")) {
        throw new Error("server_update_required");
      }
      const live = await config();
      if (!live.token || live.expiresAt <= Date.now() || live.origin !== session.current.origin ||
          live.deviceId !== session.current.deviceId || live.token !== session.current.token) {
        throw new Error("device_unauthorized");
      }
      const word = typeof message.word === "string" ? message.word.trim() : "";
      if (!word || word.length > 120) throw new Error("invalid_input");
      const body = { word, sourceLanguage: "auto", meaningLanguage: session.language };
      if (Object.hasOwn(message, "definition")) {
        if (typeof message.definition !== "string" || message.definition.length > 4000) throw new Error("invalid_input");
        body.definition = message.definition;
      }
      if (Object.hasOwn(message, "context")) {
        if (typeof message.context !== "string" || message.context.length > 2000) throw new Error("invalid_input");
        body.context = message.context;
      }
      try {
        const response = await request(session.current, "/vocabulary", {
          body, signal: AbortSignal.timeout(10_000),
        });
        return response.json();
      } catch (error) {
        if (await forgetIfDenied(session.current, error)) await invalidateRuntime();
        throw error;
      }
    }
    if (message.type === "open") { await openWorkspace(); return true; }
    throw new Error("unsupported");
  }

  const setup = selectionSetups.get(tabId);
  if (setup && setup.id === message.id && setup.url === sender.url) {
    if (message.type === "close" || message.type === "stop") {
      setup.controller.abort();
      selectionSetups.delete(tabId);
      return true;
    }
    throw new Error("unsupported");
  }

  if (!article && !session && message.type === "open") { await openWorkspace(); return true; }
  return false;
}

async function activeTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function trusted(message) {
  if (message.type === "openGuide") { await openGuide(); return true; }
  if (message.type === "skipGuide") { await updateGuide("shown", true); return true; }
  if (message.type === "guideStatus") {
    const { origin, paired, account, error } = await trusted({ type: "snapshot" });
    return { origin, paired, username: account?.username, error, completed: paired && (await updateGuide()).completed === true };
  }
  if (message.type === "openGuideExample") {
    const current = await config();
    if (!current.token || current.expiresAt <= Date.now()) throw new Error("device_unauthorized");
    try {
      const site = await status(current);
      await models(current);
      if (site.guideExample !== true || !current.origin.startsWith("https://")) return { opened: false };
      await browser.tabs.create({ url: current.origin + "/extension-demo.html" });
      return { opened: true };
    } catch (error) {
      if (await forgetIfDenied(current, error)) await invalidateRuntime();
      throw error;
    }
  }
  if (message.type === "snapshot") {
    const state = await snapshot();
    if (["device_unauthorized", "extensions_disabled"].includes(state.error)) await invalidateRuntime();
    return state;
  }
  if (message.type === "configure") return serialize(async () => {
    const previous = (await readConnection()).origin;
    await invalidateRuntime();
    await configure(message.origin);
    if (message.origin !== previous) await updateGuide("completed", false).catch(() => {});
  });
  if (message.type === "test") return status(await config());
  if (message.type === "startPair") return serialize(async () => { await invalidateRuntime(); await startPair(); });
  if (message.type === "finishPair") return serialize(async () => {
    await finishPair();
    await updateGuide("completed", false).catch(() => {});
    await invalidateRuntime();
  });
  if (message.type === "disconnect") return serialize(async () => {
    await invalidateRuntime();
    return disconnect();
  });
  if (message.type === "choices") return serialize(async () => {
    await invalidateRuntime();
    await saveChoices(message.model, message.language, message.glossary);
  });
  if (message.type === "open") return openWorkspace();
  if (message.type === "openPdf") return openPdf();
  if (message.type === "quickSnapshot") { await syncQuickScope(); return quickPublic(); }
  if (message.type === "quickStart") return startQuick(message);
  if (message.type === "quickStop") {
    await syncQuickScope();
    stopQuick();
    return quickPublic();
  }
  if (message.type === "quickClear") {
    if (quick.status === "running" || quick.secondStatus === "running") throw new Error("quick_running");
    resetQuick();
    return quickPublic();
  }
  const tab = await activeTab();
  if (message.type === "tabStatus") {
    const origin = pageOrigin(tab?.url);
    const article = Boolean(tab?.id && articleJobs.get(tab.id)?.url === tab.url);
    return {
      notice: notices.get(tab?.id), reachable: Boolean(origin), article,
      pageOrigin: origin, selectionEnabled: Boolean(tab?.id && selectionTools.get(tab.id) === tab.url),
      sitePreference: origin ? await sitePreference(origin) : {},
    };
  }
  if (message.type === "toggleSelectionTool") {
    const enabled = Boolean(tab?.id && selectionTools.get(tab.id) === tab.url);
    return { enabled: await setSelectionTool(tab, !enabled) };
  }
  if (message.type === "startArticle") return startArticle(tab);
  if (message.type === "pickArticleRegion") return startRegionPicker(tab);
  if (message.type === "restoreArticle") {
    if (tab?.id) stopArticle(tab.id, { notify: true, clearCache: true });
    return;
  }
  if (message.type === "translateParagraph") return translateParagraph(tab);
  if (message.type === "translateSelection") {
    if (!tab?.id || !isPage(tab.url)) throw new Error("restricted_page");
    void selection(tab, false).catch(error => failTab(tab.id, error.message));
    return true;
  }
  if (message.type === "saveSitePreference") {
    const preference = await saveSitePreference(message.origin, message.preference ?? {});
    if (tab?.id && tab.url && pageOrigin(tab.url) === pageOrigin(message.origin) &&
        message.preference?.disableSelection === true && selectionTools.get(tab.id) === tab.url) {
      await setSelectionTool(tab, false).catch(() => {});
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

browser.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") {
    void updateGuide("shown", true).then(alreadyShown => alreadyShown || openGuide()).catch(() => {});
  }
  void browser.contextMenus.removeAll().then(() => {
    browser.contextMenus.create({
      id: menuId, title: l("用译桌翻译", "Translate with TransStack"), contexts: ["selection"],
    });
    browser.contextMenus.create({
      id: paragraphMenuId, title: l("翻译指针处段落", "Translate paragraph at pointer"), contexts: ["page"],
    });
  });
});
browser.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return;
  if (info.frameId) { void failTab(tab.id, "restricted_page"); return; }
  if (info.menuItemId === menuId) {
    void selection(tab, false, { actionId: "builtin-translate" }).catch(error => failTab(tab.id, error.message));
  } else if (info.menuItemId === paragraphMenuId) {
    void translateParagraph(tab).catch(error => failTab(tab.id, error.message));
  }
});
browser.commands.onCommand.addListener(async command => {
  const tab = await activeTab();
  if (!tab?.id) return;
  try {
    if (command === "translate-selection") await selection(tab, false, { actionId: "builtin-translate" });
    if (command === "translate-paragraph") await translateParagraph(tab);
    if (command === "toggle-article") {
      if (articleJobs.get(tab.id)?.article) stopArticle(tab.id, { notify: true, clearCache: true });
      else await startArticle(tab);
    }
  } catch (error) { await failTab(tab.id, error.message); }
});
browser.tabs.onRemoved.addListener(tabId => {
  clearTabState(tabId);
});
browser.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === "loading" || change.url) {
    clearTabState(tabId, { notify: true });
    void clearMark(tabId);
  }
});
browser.runtime.onConnect.addListener(port => {
  const { sender } = port;
  const tabId = sender?.tab?.id;
  if (sender?.id !== browser.runtime.id || sender.frameId !== 0 || !isPage(sender.url) || !tabId) return;
  const article = articleJobs.get(tabId);
  if (article?.id === port.name) {
    port.onDisconnect.addListener(() => {
      if (articleJobs.get(tabId) === article) stopArticle(tabId, { notify: false, clearCache: true });
    });
    return;
  }
  const session = selectionSessions.get(tabId);
  const setup = selectionSetups.get(tabId);
  if (session?.panelId === port.name || setup?.id === port.name) {
    port.onDisconnect.addListener(() => {
      if (selectionSessions.get(tabId) === session || selectionSetups.get(tabId) === setup) {
        closeSelection(tabId, { notify: false });
      }
    });
  }
});

browser.runtime.onMessage.addListener((message, sender, reply) => {
  if (!message || sender.id !== browser.runtime.id) return false;
  const result = trustedPages.has(sender.url) ? trusted(message) : fromPage(message, sender);
  Promise.resolve(result).then(value => reply({ ok: true, value }), error => reply({
    ok: false, code: error.message, ...(error.terminal ? { terminal: true } : {}),
    ...(error.httpStatus ? { httpStatus: error.httpStatus } : {}),
  }));
  return true;
});
