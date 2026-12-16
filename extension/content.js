(() => {
  if (globalThis.__transstackPageV2) return;
  globalThis.__transstackPageV2 = true;
  const browser = globalThis.browser ?? globalThis.chrome;
  const l = (zh, en) => navigator.language.toLowerCase().startsWith("zh") ? zh : en;
  const send = (message) => browser.runtime.sendMessage(message).catch(() => {});
  const rpc = async message => {
    const reply = await browser.runtime.sendMessage(message);
    if (!reply?.ok) throw new Error(reply?.code ?? "interrupted");
    return reply.value;
  };
  const blocked = "input,textarea,select,button,form,[contenteditable]:not([contenteditable=false]),[role=textbox]";
  const roots = "main,article,[role=main]";
  const blocks = "h1,h2,h3,h4,h5,h6,p,li,blockquote";
  const excluded = [
    "nav", "aside", "header", "footer", "form", "pre", "code", "table", "script", "style", "noscript", "template",
    "iframe", "svg", "canvas", "[hidden]", "[inert]", "[aria-hidden=true]", "[data-ad]", "[data-ad-slot]", "[data-captcha]",
  ].join(",");
  const styles = new CSSStyleSheet();
  styles.replaceSync(`
    :host { all: initial; color-scheme: light dark; }
    .box {
      position:fixed; inset:auto 16px 16px auto; z-index:2147483647;
      width:min(380px,calc(100vw - 32px)); max-height:min(62vh,620px); overflow:auto;
      overscroll-behavior:contain; box-sizing:border-box; padding:14px; border:1px solid #c8d4e8;
      border-radius:12px; background:#fff; color:#243049; box-shadow:0 6px 24px #1528472e;
      font:14px/1.5 system-ui,sans-serif; text-align:start; unicode-bidi:isolate;
    }
    header, footer, .row, .context-tools, .save-tools { display:flex; align-items:center; flex-wrap:wrap; gap:6px; }
    header { justify-content:space-between; }
    strong { font-size:15px; }
    p { margin:8px 0; white-space:pre-wrap; overflow-wrap:anywhere; }
    .meta, .disclosure, .context-preview { color:#50617e; font-size:12px; }
    .disclosure { margin-top:10px; }
    .context-tools, .save-tools { border-top:1px solid #dce4f0; margin-top:8px; padding-top:8px; }
    .context-preview { display:block; box-sizing:border-box; width:100%; margin:4px 0; padding:6px 8px; border-radius:6px; background:#f3f6fb; }
    .checks { display:grid; gap:4px; width:100%; }
    .checks label { display:flex; gap:6px; align-items:flex-start; }
    .checks input { margin-top:4px; }
    label[hidden], .context-preview[hidden], .context-tools[hidden], .save-tools[hidden] { display:none !important; }
    .translation { border-block-start:1px solid #dce4f0; padding-block-start:8px; }
    button { font:inherit; cursor:pointer; color:#2a4f91; background:#f0f4fb; border:1px solid #cfdbf0; border-radius:7px; min-height:34px; padding:3px 9px; }
    button:focus-visible, input:focus-visible { outline:2px solid #284fa2; outline-offset:2px; }
    button[hidden], p[hidden] { display:none; }
    .toolbar { position:fixed; z-index:2147483647; display:flex; gap:4px; box-sizing:border-box; max-width:calc(100vw - 16px);
      padding:4px; border:1px solid #c7d6eb; border-radius:9px; background:#fff; color:#243049;
      box-shadow:0 4px 18px #15284733; font:13px/1.2 system-ui,sans-serif; }
    .toolbar button { min-height:32px; padding:4px 9px; white-space:nowrap; }
    @media (max-width:480px) {
      .box { inset:auto 8px 8px 8px; width:auto; max-height:min(68vh,560px); }
    }
    @media (prefers-color-scheme:dark) {
      .box, .toolbar { background:#172033; color:#e8eefb; border-color:#40516d; box-shadow:0 6px 24px #0008; }
      button { color:#d6e4ff; background:#243552; border-color:#405a80; }
      .translation, .context-tools, .save-tools { border-color:#35445e; }
      .meta, .disclosure, .context-preview { color:#aebed6; }
      .context-preview { background:#202e46; }
      button:focus-visible, input:focus-visible { outline-color:#8fb6ff; }
    }
  `);

  let panel;
  let toolsEnabled = false;
  let toolsUrl = "";
  let mini;
  let selectionTimer;

  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function button(text, handler) {
    const node = el("button", text);
    node.type = "button";
    node.addEventListener("click", event => { if (event.isTrusted) handler(event); });
    return node;
  }
  function hiddenByStyle(node) {
    for (let current = node; current; current = current.parentElement) {
      const style = getComputedStyle(current);
      if (style.display === "none" || style.visibility !== "visible" || style.opacity === "0" ||
          style.contentVisibility === "hidden") return true;
    }
    return false;
  }
  function blockText(node, limit = 10_000) {
    if (!node || node.closest(excluded) || hiddenByStyle(node)) return "";
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const parts = [];
    let length = 0;
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const parent = text.parentElement;
      if (!parent || parent.closest(blocks) !== node || parent.closest(excluded) || hiddenByStyle(parent)) continue;
      const value = text.data.replace(/\s+/gu, " ");
      length += value.length;
      if (length > limit * 2 + 100) return "";
      parts.push(value);
    }
    const value = parts.join("").trim();
    return [...value].length <= limit ? value : "";
  }
  function sentenceContext(range, selected, paragraph) {
    const block = paragraph ? blockText(paragraph, 20_000) : selected;
    if (!block) return "";
    let start = block.indexOf(selected);
    if (start < 0) start = block.toLocaleLowerCase().indexOf(selected.toLocaleLowerCase());
    if (start < 0) return "";
    let left = start, right = start + selected.length;
    while (left > 0 && right - left < 2000 && !/[.!?。！？\n]/u.test(block[left - 1])) left--;
    while (right < block.length && right - left < 2000 && !/[.!?。！？\n]/u.test(block[right])) right++;
    if (right < block.length && /[.!?。！？]/u.test(block[right])) right++;
    return block.slice(left, right).trim().slice(0, 2000);
  }
  function selectionInfo() {
    const selection = getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
    const first = selection.getRangeAt(0);
    const ancestor = first.commonAncestorContainer;
    const entry = ancestor instanceof Element ? ancestor : ancestor.parentElement;
    if (!entry || entry.closest(blocked) || hiddenByStyle(entry)) return null;
    for (let index = 0; index < selection.rangeCount; index++) {
      const range = selection.getRangeAt(index);
      const common = range.commonAncestorContainer;
      const element = common instanceof Element ? common : common.parentElement;
      if (!element || element.closest(blocked) || hiddenByStyle(element) ||
          Array.from(element.querySelectorAll(blocked)).some(node => range.intersectsNode(node))) return null;
    }
    const raw = selection.toString().trim();
    if (!raw) return null;
    const text = raw.length <= 20_000 && [...raw].length <= 10_000 ? raw : raw.slice(0, 20_000);
    const candidate = entry.closest(blocks);
    const paragraph = candidate && candidate.closest(roots) && !candidate.closest(excluded) &&
      selection.rangeCount === 1 && first.startContainer !== first.endContainer
      ? (candidate.contains(first.startContainer) && candidate.contains(first.endContainer) ? candidate : null)
      : candidate && candidate.closest(roots) && !candidate.closest(excluded) &&
        candidate.contains(first.startContainer) && candidate.contains(first.endContainer) ? candidate : null;
    const paragraphValue = paragraph ? blockText(paragraph) : "";
    return { text, context: sentenceContext(first, raw, paragraph), paragraph: paragraphValue, rect: first.getBoundingClientRect() };
  }
  function shortWord(value) {
    const length = [...value.trim()].length;
    return length > 0 && length <= 120 && /^[\p{L}\p{M}][\p{L}\p{M}'’ -]*$/u.test(value.trim()) &&
      value.trim().split(/\s+/u).length <= 5;
  }
  function hideMini() {
    clearTimeout(selectionTimer);
    mini?.host.remove();
    mini = undefined;
  }
  function triggerSelection(mode, info) {
    hideMini();
    void send({ type: "selectionButton", mode, text: mode === "paragraph" ? info.paragraph : info.text,
      context: mode === "dictionary" ? info.context : "" });
  }
  function showMini() {
    if (!toolsEnabled || panel) return;
    if (toolsUrl !== location.href) {
      toolsEnabled = false;
      toolsUrl = "";
      return hideMini();
    }
    const info = selectionInfo();
    if (!info || !info.rect || (!info.rect.width && !info.rect.height)) return hideMini();
    hideMini();
    const host = el("div");
    host.dataset.transstackOverlay = "selection-tools";
    const shadow = host.attachShadow({ mode: "closed" });
    shadow.adoptedStyleSheets = [styles];
    const toolbar = el("div", "", "toolbar");
    toolbar.setAttribute("role", "toolbar");
    toolbar.setAttribute("aria-label", l("译桌本地选区按钮，点击后才发送", "TransStack local selection tools; nothing is sent until clicked"));
    const translate = button(l("翻译选区", "Translate selection"), () => triggerSelection("translate", info));
    toolbar.append(translate);
    if (info.paragraph && info.paragraph !== info.text) {
      toolbar.append(button(l("翻译此段", "Translate paragraph"), () => triggerSelection("paragraph", info)));
    }
    if (shortWord(info.text)) toolbar.append(button(l("查词", "Look up"), () => triggerSelection("dictionary", info)));
    for (const control of toolbar.querySelectorAll("button")) {
      control.addEventListener("pointerdown", event => event.preventDefault());
      control.addEventListener("click", () => {
        for (const item of toolbar.querySelectorAll("button")) item.disabled = true;
      }, { once: true });
    }
    shadow.append(toolbar);
    document.body.append(host);
    const rect = toolbar.getBoundingClientRect();
    const left = Math.max(8, Math.min(info.rect.left, innerWidth - rect.width - 8));
    const below = info.rect.bottom + 8;
    const top = below + rect.height <= innerHeight - 8 ? below : Math.max(8, info.rect.top - rect.height - 8);
    toolbar.style.left = `${Math.round(left)}px`;
    toolbar.style.top = `${Math.round(top)}px`;
    mini = { host, toolbar };
  }
  function scheduleMini() {
    if (!toolsEnabled) return;
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(showMini, 120);
  }

  function close(notify = true) {
    if (!panel) return;
    const { id, host, timer, previousFocus, port, savedRanges } = panel;
    panel = undefined;
    clearInterval(timer);
    port.disconnect();
    host.remove();
    const selection = getSelection();
    if (selection && savedRanges?.length && savedRanges.every(range => range.startContainer.isConnected && range.endContainer.isConnected)) {
      selection.removeAllRanges();
      for (const range of savedRanges) selection.addRange(range);
    }
    if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    if (notify) void send({ type: "close", id });
  }

  function box(message) {
    const info = selectionInfo();
    const text = message.retry ? panel?.sample ?? "" : (message.presetText || info?.text || "");
    const context = typeof message.presetContext === "string" && message.presetContext
      ? message.presetContext.slice(0, 2000) : info?.context?.slice(0, 2000) ?? "";
    const dictionary = message.actionId === "builtin-dictionary";
    close();
    hideMini();
    const sample = text.length <= 20_000 && [...text].length <= 10_000 ? text : "";
    const origin = message.origin ?? "";
    const previousFocus = document.activeElement;
    const savedRanges = Array.from({ length: getSelection()?.rangeCount ?? 0 }, (_, index) => getSelection().getRangeAt(index).cloneRange());
    const host = el("div");
    host.dataset.transstackOverlay = "selection";
    const shadow = host.attachShadow({ mode: "closed" });
    shadow.adoptedStyleSheets = [styles];
    const content = el("aside", "", "box");
    content.setAttribute("aria-label", l("译桌划词面板", "TransStack selection panel"));
    const heading = el("header");
    const title = el("strong", l(dictionary ? "译桌 · 查词" : "译桌 · 网页翻译", dictionary ? "TransStack · Lookup" : "TransStack · Web translation"));
    const closeButton = button(l("关闭", "Close"), close);
    heading.append(title, closeButton);
    const meta = el("p", origin, "meta");
    const input = el("p", sample);
    input.dir = "auto";
    const result = el("p", l("正在准备翻译…", "Preparing translation…"), "translation");
    result.dir = "auto";
    result.setAttribute("role", "status");
    const tools = el("footer");
    const stop = button(l("停止", "Stop"), () => {
      if (panel?.id !== message.id) return;
      stop.hidden = true;
      result.textContent = l("已停止。", "Stopped.");
      retry.hidden = !sample;
      if (dictionary) panel.saveTools.hidden = true;
      void send({ type: "stop", id: message.id });
    });
    const retry = button(l("重试", "Retry"), () => {
      if (panel?.id !== message.id) return;
      retry.hidden = true;
      copy.hidden = true;
      stop.hidden = false;
      result.textContent = l("正在重新请求…", "Retrying…");
      void send({ type: "retry", id: message.id });
    });
    const copy = button(l("复制结果", "Copy result"), async () => {
      const value = panel?.id === message.id ? panel.output : "";
      if (!value) return;
      try {
        await navigator.clipboard.writeText(value);
        copy.textContent = l("已复制", "Copied");
      } catch {
        const selection = getSelection();
        const original = Array.from({ length: selection?.rangeCount ?? 0 }, (_, index) => selection.getRangeAt(index).cloneRange());
        if (!selection) return;
        const range = document.createRange();
        range.selectNodeContents(result);
        selection.removeAllRanges();
        selection.addRange(range);
        const copied = document.execCommand("copy");
        selection.removeAllRanges();
        for (const saved of original) selection.addRange(saved);
        copy.textContent = copied ? l("已复制", "Copied") : l("请手动复制", "Copy manually");
      }
    });
    retry.hidden = copy.hidden = true;
    tools.append(stop, retry, copy, button(l("打开译桌", "Open TransStack"), () => void send({ type: "open", id: message.id })));

    const contextTools = el("div", "", "context-tools");
    contextTools.hidden = true;
    const contextChecks = el("div", "", "checks");
    const contextLabel = el("label");
    const contextCheck = el("input");
    contextCheck.type = "checkbox";
    contextCheck.checked = false;
    contextLabel.append(contextCheck, el("span", l("附带所在原句（默认不发送）", "Include the surrounding sentence (off by default)")));
    const contextPreview = el("span", context, "context-preview");
    contextPreview.dir = "auto";
    contextPreview.hidden = true;
    const contextButton = button(l("结合原句重查", "Look up with sentence"), () => {
      if (panel?.id !== message.id || !panel.contextChecked()) return;
      contextButton.disabled = true;
      saveTools.hidden = true;
      copy.hidden = true;
      retry.hidden = true;
      stop.hidden = false;
      result.textContent = l("正在结合原句查询…", "Looking up with the sentence…");
      void send({ type: "dictionaryContext", id: message.id });
    });
    contextButton.disabled = true;
    contextCheck.addEventListener("change", () => {
      contextPreview.hidden = !contextCheck.checked;
      contextButton.disabled = !contextCheck.checked;
    });
    contextChecks.append(contextLabel, contextPreview);
    contextTools.append(el("span", l("只发送被选中的词，或另行确认后附带原句。", "Only the selected term is sent unless you also confirm its sentence."), "meta"),
      contextChecks, contextButton);

    const saveTools = el("div", "", "save-tools");
    saveTools.hidden = true;
    const saveChecks = el("div", "", "checks");
    const definitionLabel = el("label");
    const definitionCheck = el("input");
    definitionCheck.type = "checkbox";
    definitionCheck.checked = true;
    definitionLabel.append(definitionCheck, el("span", l("保存释义", "Save definition")));
    const saveContextLabel = el("label");
    const saveContextCheck = el("input");
    saveContextCheck.type = "checkbox";
    saveContextCheck.checked = false;
    saveContextLabel.append(saveContextCheck, el("span", l("附加上下文原句到生词本", "Also save the source sentence")));
    saveChecks.append(definitionLabel, saveContextLabel);
    const saveButton = button(l("保存到生词本", "Save to vocabulary"), async () => {
      if (panel?.id !== message.id) return;
      const value = panel.output;
      if (!value && !saveContextCheck.checked) return;
      saveButton.disabled = true;
      saveButton.textContent = l("正在保存…", "Saving…");
      try {
        await rpc({ type: "saveVocabulary", id: message.id, word: panel.sample,
          definition: definitionCheck.checked ? value : "",
          context: saveContextCheck.checked ? panel.context : "" });
        if (panel?.id === message.id) {
          saveButton.textContent = l("已保存到生词本", "Saved to vocabulary");
          definitionCheck.disabled = saveContextCheck.disabled = true;
        }
      } catch {
        if (panel?.id === message.id) {
          saveButton.disabled = false;
          saveButton.textContent = l("保存失败，重试", "Save failed; retry");
          saveTools.querySelector(".meta").textContent = l("请检查账号状态后再试。", "Check your account status and try again.");
        }
      }
    });
    saveButton.disabled = true;
    saveTools.append(saveChecks, saveButton, el("p", "", "meta"));
    const disclosure = el("p", l("所选文字会发送到译桌实例及管理员配置的模型供应商。只有你点击相应按钮才会发送。",
      "Selected text goes to the TransStack instance and its administrator-configured model provider only when you click the relevant button."), "disclosure");
    content.append(heading, meta, input, result, tools);
    if (dictionary) content.append(disclosure, contextTools, saveTools);
    else content.append(disclosure);
    shadow.append(content);
    const url = location.href;
    const port = browser.runtime.connect({ name: message.id });
    port.onDisconnect.addListener(() => { if (panel?.id === message.id) close(false); });
    panel = {
      id: message.id, host, shadow, previousFocus, savedRanges, sample, context, meta, input, result, copy, stop, retry,
      origin, url, port, dictionary, contextTools, contextCheck, contextButton, contextPreview, saveTools,
      definitionCheck, contextChecked: () => contextCheck.checked && Boolean(context),
      timer: setInterval(() => { if (panel?.url !== location.href || !host.isConnected) close(); }, 250),
    };
    document.body.append(host);
    closeButton.focus({ preventScroll: true });
    return sample ? { text: sample, context } : { error: text ? "input_too_large" : "no_selection" };
  }

  window.addEventListener("selectionchange", scheduleMini, true);
  window.addEventListener("mouseup", scheduleMini, { passive: true, capture: true });
  window.addEventListener("keyup", event => {
    if (!["Shift", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    scheduleMini();
  }, true);
  window.addEventListener("scroll", hideMini, { passive: true, capture: true });
  window.addEventListener("resize", hideMini, { passive: true });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !event.isTrusted) return;
    if (panel) close();
    else if (mini) hideMini();
  }, true);
  window.addEventListener("pagehide", () => close());
  browser.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== browser.runtime.id || message?.from !== "transstack") return false;
    if (message.type === "selectionTools") {
      toolsEnabled = Boolean(message.enabled);
      toolsUrl = toolsEnabled ? location.href : "";
      if (!toolsEnabled) hideMini();
      respond(true);
      return false;
    }
    if (message.type === "selection") {
      respond(box(message));
      return false;
    }
    if (panel?.id === message.id && panel.url === location.href) {
      if (message.type === "close") {
        close(false);
        respond(true);
        return false;
      }
      if (message.type === "selectionMeta") {
        panel.meta.textContent = [panel.origin, message.language, message.model,
          panel.dictionary ? l("查词", "Lookup") : ""].filter(Boolean).join(" · ");
        panel.result.textContent = panel.dictionary ? l("正在查词…", "Looking up the term…") : l("正在等待译文…", "Waiting for the translation…");
        panel.stop.hidden = false;
        panel.saveTools.hidden = true;
        if (panel.dictionary) {
          panel.contextTools.hidden = !message.allowContext || !panel.context;
          panel.contextButton.disabled = !panel.contextCheck.checked;
          panel.contextButton.hidden = false;
        }
      }
      if (message.type === "selectionResult") {
        panel.output = typeof message.text === "string" ? message.text : "";
        panel.result.textContent = panel.output;
        panel.stop.hidden = true;
        panel.copy.hidden = !panel.output;
        panel.retry.hidden = true;
        panel.contextButton.disabled = !panel.contextCheck.checked;
        if (message.context) {
          panel.contextButton.hidden = true;
          panel.contextCheck.disabled = true;
        }
        if (panel.dictionary) {
          panel.saveTools.hidden = !panel.output;
          panel.saveTools.querySelector("button").disabled = false;
          panel.saveTools.querySelector("button").textContent = l("保存到生词本", "Save to vocabulary");
          panel.saveTools.querySelector(".meta").textContent = l("只保存你勾选的词条字段。", "Only the fields you check are saved.");
        }
      }
      if (message.type === "selectionError") {
        panel.result.textContent = message.text;
        panel.stop.hidden = true;
        panel.retry.hidden = !message.retry;
        panel.contextButton.disabled = !panel.contextCheck.checked;
        panel.contextButton.hidden = false;
        panel.saveTools.hidden = true;
        if (message.discard) {
          panel.sample = "";
          panel.input.textContent = "";
          panel.contextTools.hidden = true;
        }
      }
      respond(true);
      return false;
    }
    return false;
  });
})();
