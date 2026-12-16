(() => {
  if (globalThis.__transstackArticleV1) return;
  globalThis.__transstackArticleV1 = true;
  const browser = globalThis.browser ?? globalThis.chrome;
  const l = (zh, en) => navigator.language.toLowerCase().startsWith("zh") ? zh : en;
  const roots = "main,article,[role=main]";
  const blocks = "h1,h2,h3,h4,h5,h6,p,li,blockquote";
  const excluded = [
    "nav", "aside", "header", "footer", "form", "input", "textarea", "select", "button", "label",
    "pre", "code", "table", "script", "style", "noscript", "template", "iframe", "svg", "canvas",
    "[contenteditable]:not([contenteditable=false])", "[role=textbox]", "[role=navigation]", "[role=complementary]",
    "[role=banner]", "[role=contentinfo]", "[role=search]", "[role=dialog]", "[hidden]", "[inert]",
    "[aria-hidden=true]", "[data-ad]", "[data-ad-slot]", "[data-captcha]",
  ].join(",");
  const maxRecords = 240;
  const maxSamples = 160;
  const owned = new WeakSet();
  const css = new CSSStyleSheet();
  css.replaceSync(`
    :host { all:initial; color-scheme:light dark; }
    .tools { position:fixed; right:16px; bottom:16px; z-index:2147483647; box-sizing:border-box;
      width:min(360px,calc(100vw - 32px)); max-height:45vh; overflow:auto; padding:12px; border:1px solid #bccbe0;
      border-radius:12px; background:#fff; color:#27344c; box-shadow:0 6px 24px #15284724;
      text-align:start; font:14px/1.5 system-ui,sans-serif; }
    p { margin:5px 0; overflow-wrap:anywhere; }
    .meta { color:#4d5f7a; font-size:12px; }
    .actions { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
    .modes { display:flex; flex-wrap:wrap; gap:5px; margin-top:8px; }
    button { font:inherit; cursor:pointer; color:#284c85; background:#eef4fc; border:1px solid #c7d9f0;
      padding:3px 8px; min-height:34px; border-radius:7px; }
    button:focus-visible { outline:2px solid #284fa2; outline-offset:2px; }
    button[aria-pressed="true"] { color:#fff; background:#284c85; border-color:#284c85; }
    button[hidden] { display:none; }
    .translation { box-sizing:border-box; display:block; margin:4px 0 12px; padding:5px 9px;
      border-inline-start:2px solid #5480c4; color:#244779; background:#eef4fc;
      font:inherit; text-align:start; unicode-bidi:isolate;
      white-space:pre-wrap; overflow-wrap:anywhere; }
    :host([data-mode="original"]) .translation { display:none !important; }
    @media (prefers-color-scheme:dark) {
      .tools { background:#172033; color:#e8eefb; border-color:#40516d; box-shadow:0 6px 24px #0008; }
      .meta { color:#aebed6; }
      button { color:#d6e4ff; background:#243552; border-color:#405a80; }
      button[aria-pressed="true"] { color:#0f1a2c; background:#b9d2ff; border-color:#b9d2ff; }
      .translation { color:#d8e6ff; background:#21314b; border-color:#79a5ee; }
      button:focus-visible { outline-color:#8fb6ff; }
    }
  `);

  let article;
  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function button(text, click) {
    const node = element("button", text);
    node.type = "button";
    node.addEventListener("click", event => { if (event.isTrusted) void click(); });
    return node;
  }
  function host(kind, content) {
    const node = element("div");
    node.dataset.transstackOverlay = kind;
    owned.add(node);
    const shadow = node.attachShadow({ mode: "closed" });
    shadow.adoptedStyleSheets = [css];
    shadow.append(content);
    return node;
  }
  async function rpc(task, type, value) {
    const reply = await browser.runtime.sendMessage({ type, id: task.id, ...value });
    if (!reply?.ok) throw new Error(reply?.code ?? "interrupted");
    return reply.value;
  }
  function active(task) {
    return article === task && task.url === location.href && task.host.isConnected;
  }
  function saveNodeStyle(record) {
    if (record.savedStyle === undefined) record.savedStyle = record.node.getAttribute("style");
  }
  function restoreNodeStyle(record) {
    if (record.savedStyle === undefined) return;
    if (record.savedStyle === null) record.node.removeAttribute("style");
    else record.node.setAttribute("style", record.savedStyle);
    record.savedStyle = undefined;
  }
  function applyRecordMode(task, record) {
    if (!record.translation) return;
    record.translation.dataset.mode = task.mode;
    if (task.mode === "translation") {
      saveNodeStyle(record);
      if (record.node.querySelector(blocks)) {
        record.node.style.setProperty("color", "transparent", "important");
        record.node.style.setProperty("text-shadow", "none", "important");
      } else record.node.style.setProperty("display", "none", "important");
    } else restoreNodeStyle(record);
  }
  function applyMode(task) {
    for (const record of task.records.values()) applyRecordMode(task, record);
    for (const [mode, control] of task.modeButtons) control.setAttribute("aria-pressed", String(task.mode === mode));
  }
  function setMode(task, mode, notify = true) {
    if (!active(task) || !["original", "bilingual", "translation"].includes(mode)) return;
    task.mode = mode;
    applyMode(task);
    update(task);
    if (mode !== "original") schedule(task);
    if (notify) void rpc(task, "articleMode", { mode }).catch(() => {});
  }
  function restore(notify = true) {
    const task = article;
    if (!task) return;
    article = undefined;
    task.observer.disconnect();
    clearTimeout(task.timer);
    clearInterval(task.locationTimer);
    window.removeEventListener("scroll", task.schedule, true);
    window.removeEventListener("resize", task.schedule);
    for (const record of task.records.values()) record.translation?.remove();
    for (const record of task.records.values()) restoreNodeStyle(record);
    task.host.remove();
    task.port.disconnect();
    if (notify) void rpc(task, "close").catch(() => {});
  }
  function visible(node, ignoreSelf = false) {
    if (node.closest(excluded)) return false;
    for (let current = ignoreSelf ? node.parentElement : node; current; current = current.parentElement) {
      const style = getComputedStyle(current);
      if (style.visibility !== "visible" || style.display === "none" || style.opacity === "0" ||
          style.contentVisibility === "hidden") return false;
    }
    return true;
  }
  function sample(node, maxInput) {
    if (!visible(node, true)) return "";
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const parts = [];
    let length = 0;
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const parent = text.parentElement;
      if (!parent || parent.closest(blocks) !== node || !visible(parent, parent === node)) continue;
      const value = text.data.replace(/\s+/gu, " ");
      length += value.length;
      if (length > maxInput * 2 + 100) return null;
      parts.push(value);
    }
    const text = parts.join("").trim();
    return [...text].length <= maxInput ? text : null;
  }
  function near(node) {
    const rect = node.getBoundingClientRect();
    const margin = Math.min(window.innerHeight, 600);
    return rect.width > 0 && rect.height > 0 && rect.bottom >= -margin && rect.top <= window.innerHeight + margin &&
      rect.right > 0 && rect.left < window.innerWidth;
  }
  function located(record) {
    return near(record.node) || Boolean(record.translation?.isConnected && near(record.translation));
  }
  function forgetRecord(task, node, record) {
    record.translation?.remove();
    restoreNodeStyle(record);
    record.entry?.nodes.delete(node);
    if (record.entry && !record.entry.nodes.size && record.entry.state === "pending") task.entries.delete(record.entry.text);
    task.records.delete(node);
  }
  function paint(task, node, record) {
    if (!active(task) || record.translation?.isConnected || record.entry?.state !== "done") return;
    const translation = element("p", record.entry.output, "translation");
    translation.dir = "auto";
    translation.setAttribute("aria-label", l("译文", "Translation"));
    record.translation = host("article-translation", translation);
    record.translation.style.setProperty("font", "inherit", "important");
    node.after(record.translation);
    applyRecordMode(task, record);
  }
  function collect(task) {
    for (const [node, record] of task.records) {
      if (!node.isConnected || !node.closest(roots) ||
          (located(record) && sample(node, task.maxInput) !== (record.entry?.text ?? null))) forgetRecord(task, node, record);
    }
    if (task.phase !== "running") return;
    for (const node of document.querySelectorAll(blocks)) {
      if (task.records.has(node) || !node.closest(roots) || !near(node)) continue;
      if (task.records.size >= maxRecords) { task.full = true; break; }
      const text = sample(node, task.maxInput);
      if (text === null) { task.records.set(node, {}); continue; }
      if (!text) continue;
      let entry = task.entries.get(text);
      if (!entry) {
        if (task.entries.size >= maxSamples) { task.full = true; break; }
        entry = { id: `p${++task.sequence}`, text, length: [...text].length, nodes: new Set(), state: "pending" };
        task.entries.set(text, entry);
      }
      entry.nodes.add(node);
      const record = { entry, node };
      task.records.set(node, record);
      paint(task, node, record);
    }
  }
  function update(task) {
    const counts = { pending: 0, done: 0, failed: 0 };
    for (const record of task.records.values()) {
      const state = record.entry?.state;
      counts[state === "done" || state === "failed" ? state : state ? "pending" : "failed"]++;
    }
    let message = l(`成功 ${counts.done} · 待译 ${counts.pending} · 失败 ${counts.failed}`,
      `${counts.done} translated · ${counts.pending} pending · ${counts.failed} failed`);
    if (!task.hasRoot) message += l("。没有明确正文，请改用划词翻译。", ". No main article found. Use selection translation.");
    else if (task.full) message += l("。页面会话已达上限。", ". This page session reached its limit.");
    else if (task.phase === "limit") message += l("。本轮达到用量上限，可继续下一轮。", ". This round reached its limit. You can continue.");
    else if (task.phase === "paused") message += l("。已停止。", ". Paused.");
    else if (task.mode === "original") message += l("。仅显示原文，未发送新请求。", ". Showing the original; no new requests are sent.");
    else if (!counts.pending) message += l("。滚动可翻译后续段落。", ". Scroll to translate more paragraphs.");
    if (task.error) message += " " + task.error;
    if ([...task.records.values()].some(record => !record.entry)) {
      message += l(" 超长段落请分段划词。", " Use selection translation for oversized paragraphs.");
    }
    task.status.textContent = message;
    task.stop.hidden = !["running", "retry"].includes(task.phase) || !task.hasRoot;
    task.next.hidden = !["limit", "paused"].includes(task.phase) || !task.hasRoot;
    task.retry.hidden = ![...task.entries.values()].some(entry => entry.state === "failed" && entry.nodes.size);
    task.retry.disabled = Boolean(task.inFlight);
  }
  function schedule(task) {
    if (!active(task)) return;
    clearTimeout(task.timer);
    task.timer = setTimeout(() => { void pump(task); }, 100);
  }
  async function pump(task) {
    if (!active(task)) {
      if (article === task) restore();
      return;
    }
    task.hasRoot = Array.from(document.querySelectorAll(roots)).some(visible);
    collect(task);
    update(task);
    if (task.mode === "original") return;
    if (task.inFlight || !["running", "retry"].includes(task.phase)) return;
    const entries = [...task.entries.values()].filter(entry => entry.state === "pending" &&
      [...entry.nodes].some(node => located(task.records.get(node)) && sample(node, task.maxInput) === entry.text) &&
      (task.phase === "running" || task.retryEntries.has(entry)));
    if (!entries.length) {
      if (task.phase === "retry") { task.phase = "paused"; update(task); }
      return;
    }
    const selected = [];
    for (const entry of entries) {
      if (selected.length === 8) break;
      selected.push(entry);
    }
    if (!selected.length) {
      task.phase = "limit";
      return update(task);
    }
    task.inFlight = selected;
    selected.forEach(entry => { entry.state = "sending"; });
    const sources = new Map(selected.map(entry => [entry, [...entry.nodes]]));
    const marker = task.marker;
    update(task);
    try {
      const items = await rpc(task, "articleBatch", { segments: selected.map(({ id, text }) => ({ id, text })) });
      if (!active(task) || marker !== task.marker) return;
      const results = new Map();
      for (const item of Array.isArray(items) ? items : []) {
        if (!item || typeof item.id !== "string") continue;
        results.set(item.id, !results.has(item.id) && typeof item.text === "string" && item.text.trim() ? item.text : null);
      }
      for (const entry of selected) {
        const unchanged = sources.get(entry).some(node => node.isConnected &&
          task.records.get(node)?.entry === entry && sample(node, task.maxInput) === entry.text);
        entry.output = unchanged ? results.get(entry.id) : undefined;
        entry.state = entry.output ? "done" : "failed";
        for (const node of entry.nodes) {
          const record = task.records.get(node);
          if (node.isConnected && sample(node, task.maxInput) === entry.text) paint(task, node, record);
          else forgetRecord(task, node, record);
        }
      }
    } catch (error) {
      if (!active(task) || marker !== task.marker) return;
      if (["device_unauthorized", "extensions_disabled"].includes(error.message)) return restore();
      if (error.message === "round_limit") {
        selected.forEach(entry => { entry.state = "pending"; });
        task.phase = "limit";
        return;
      }
      selected.forEach(entry => { entry.state = "failed"; });
      task.phase = "paused";
      task.error = l("请求未完成。重试可能再次计费，请确认后操作。", "The request did not finish. Retrying may use quota again.");
    } finally {
      if (active(task)) {
        task.inFlight = undefined;
        update(task);
        schedule(task);
      }
    }
  }
  function stop(task) {
    task.marker++;
    task.phase = "paused";
    for (const entry of task.inFlight ?? []) entry.state = "failed";
    if (task.inFlight) task.error = l("已发送的批次可能已计费。", "The submitted batch might already count toward quota.");
    void rpc(task, "articleStop").catch(() => {});
    update(task);
  }
  async function resume(task, retry) {
    if (!active(task) || task.inFlight || task.resuming) return;
    task.resuming = true;
    try {
      await rpc(task, "articleResume");
      if (!active(task)) return;
      if (retry) {
        task.retryEntries = new Set([...task.entries.values()].filter(entry => entry.state === "failed" &&
          [...entry.nodes].some(near)));
        for (const entry of task.retryEntries) entry.state = "pending";
      }
      task.error = "";
      task.phase = retry ? "retry" : "running";
      schedule(task);
    } catch { if (active(task)) restore(); }
    finally { task.resuming = false; }
  }
  function start(message) {
    restore();
    const tools = element("aside", "", "tools");
    tools.setAttribute("aria-label", l("译桌正文翻译", "TransStack article translation"));
    const status = element("p");
    status.setAttribute("role", "status");
    const actions = element("div", "", "actions");
    const modes = element("div", "", "modes");
    modes.setAttribute("role", "group");
    modes.setAttribute("aria-label", l("译文显示模式", "Translation display mode"));
    const container = host("article-toolbar", tools);
    const task = {
      id: message.id, url: location.href, host: container, status, maxInput: message.maxInput,
      records: new Map(), entries: new Map(), sequence: 0, marker: 0, phase: "running",
      mode: ["original", "bilingual", "translation"].includes(message.mode) ? message.mode : "bilingual",
      modeButtons: new Map(),
    };
    for (const [mode, label] of [
      ["original", l("只看原文", "Original only")],
      ["bilingual", l("双语", "Bilingual")],
      ["translation", l("只看译文", "Translation only")],
    ]) {
      const control = button(label, () => setMode(task, mode));
      control.setAttribute("aria-pressed", String(task.mode === mode));
      task.modeButtons.set(mode, control);
      modes.append(control);
    }
    task.stop = button(l("停止", "Stop"), () => stop(task));
    task.next = button(l("继续", "Continue"), () => resume(task, false));
    task.retry = button(l("重试失败段", "Retry failed paragraphs"), () => resume(task, true));
    actions.append(task.stop, task.next, task.retry, button(l("恢复原文", "Restore original"), restore));
    tools.append(element("strong", l("译桌 · 正文双语", "TransStack · Bilingual article")),
      element("p", [message.origin, message.language, message.model].join(" · "), "meta"), modes, status, actions);
    task.schedule = () => schedule(task);
    task.observer = new MutationObserver(changes => {
      if (changes.some(change => change.type !== "childList" ||
        [...change.addedNodes, ...change.removedNodes].some(node => !owned.has(node)))) task.schedule();
    });
    task.port = browser.runtime.connect({ name: task.id });
    task.port.onDisconnect.addListener(() => { if (article === task) restore(false); });
    article = task;
    document.body.append(container);
    applyMode(task);
    task.observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true,
      attributeFilter: ["hidden", "aria-hidden", "inert", "contenteditable", "style", "class"] });
    window.addEventListener("scroll", task.schedule, { passive: true, capture: true });
    window.addEventListener("resize", task.schedule, { passive: true });
    task.locationTimer = setInterval(() => { if (!active(task)) restore(); }, 200);
    schedule(task);
  }

  document.addEventListener("keydown", event => {
    if (event.isTrusted && event.key === "Escape" && article) restore();
  }, true);
  window.addEventListener("pagehide", () => restore());
  browser.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== browser.runtime.id || message?.from !== "transstack") return false;
    if (message.type === "article") { start(message); reply(true); }
    if (message.type === "close" && article?.id === message.id) { restore(false); reply(true); }
    return false;
  });
})();
