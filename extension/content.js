(() => {
  if (globalThis.__transstackPageV1) return;
  globalThis.__transstackPageV1 = true;
  const browser = globalThis.browser ?? globalThis.chrome;
  const l = (zh, en) => navigator.language.toLowerCase().startsWith("zh") ? zh : en;
  const send = (message) => browser.runtime.sendMessage(message).catch(() => {});
  const blocked = "input,textarea,select,button,form,[contenteditable]:not([contenteditable=false]),[role=textbox]";
  const styles = new CSSStyleSheet();
  styles.replaceSync(`
    :host { all: initial; color-scheme: light; }
    .box {
      position:fixed; inset:auto 16px 16px auto; z-index:2147483647;
      width:min(360px,calc(100vw - 32px)); max-height:min(53vh,520px); overflow:auto;
      overscroll-behavior:contain; box-sizing:border-box; padding:14px; border:1px solid #c8d4e8;
      border-radius:12px; background:#fff; color:#243049; box-shadow:0 6px 24px #15284724;
      font:14px/1.5 system-ui,sans-serif; text-align:start; unicode-bidi:isolate;
    }
    header, footer { display:flex; align-items:center; flex-wrap:wrap; gap:6px; }
    header { justify-content:space-between; }
    strong { font-size:15px; }
    p { margin:8px 0; white-space:pre-wrap; overflow-wrap:anywhere; }
    .meta { color:#50617e; font-size:12px; }
    .translation { border-block-start:1px solid #dce4f0; padding-block-start:8px; }
    button { font:inherit; cursor:pointer; color:#2a4f91; background:#f0f4fb; border:1px solid #cfdbf0; border-radius:7px; min-height:34px; padding:3px 9px; }
    button:focus-visible { outline:2px solid #284fa2; outline-offset:2px; }
    button[hidden], p[hidden] { display:none; }
  `);

  let panel;
  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function button(text, handler) {
    const node = el("button", text);
    node.type = "button";
    node.addEventListener("click", event => { if (event.isTrusted) handler(); });
    return node;
  }

  function close(notify = true) {
    if (!panel) return;
    const { id, host, timer, previousFocus, shadow, port } = panel;
    const inside = shadow.activeElement;
    panel = undefined;
    clearInterval(timer);
    port.disconnect();
    host.remove();
    if (inside && previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    if (notify) void send({ type: "close", id });
  }

  function selectedText() {
    const selection = getSelection();
    if (!selection || selection.isCollapsed) return "";
    for (let index = 0; index < selection.rangeCount; index++) {
      const range = selection.getRangeAt(index);
      const ancestor = range.commonAncestorContainer;
      const entry = ancestor instanceof Element ? ancestor : ancestor.parentElement;
      if (!entry || entry.closest(blocked) ||
          Array.from(entry.querySelectorAll(blocked)).some(node => range.intersectsNode(node))) return "";
    }
    return selection.toString().trim();
  }

  function box(message) {
    const text = message.retry ? panel?.sample ?? "" : selectedText();
    close();
    const sample = text.length <= 20_000 && [...text].length <= 10_000 ? text : "";
    const origin = message.origin ?? "";
    const previousFocus = document.activeElement;
    const host = el("div");
    host.dataset.transstackOverlay = "selection";
    const shadow = host.attachShadow({ mode: "closed" });
    shadow.adoptedStyleSheets = [styles];
    const content = el("aside", "", "box");
    content.setAttribute("aria-label", l("译桌划词翻译", "TransStack selection translation"));
    const heading = el("header");
    heading.append(el("strong", l("译桌 · 网页翻译", "TransStack · Web translation")), button(l("关闭", "Close"), close));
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
      void send({ type: "stop", id: message.id });
    });
    const retry = button(l("重试", "Retry"), () => void send({ type: "retry", id: message.id }));
    const copy = button(l("复制译文", "Copy translation"), async () => {
      const value = panel?.id === message.id ? panel.output : "";
      if (!value) return;
      try {
        await navigator.clipboard.writeText(value);
        copy.textContent = l("已复制", "Copied");
      } catch {
        const selection = shadow.getSelection?.() ?? getSelection();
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
    content.append(heading, meta, input, result, tools);
    shadow.append(content);
    const url = location.href;
    const port = browser.runtime.connect({ name: message.id });
    port.onDisconnect.addListener(() => { if (panel?.id === message.id) close(false); });
    panel = { id: message.id, host, shadow, previousFocus, sample, meta, input, result, copy, stop, retry, origin, url, port,
      timer: setInterval(() => { if (panel?.url !== location.href || !host.isConnected) close(); }, 250) };
    document.body.append(host);
    return sample ? { text: sample } : { error: text ? "input_too_large" : "no_selection" };
  }

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && event.isTrusted && panel) close();
  }, true);
  window.addEventListener("pagehide", () => close());
  browser.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== browser.runtime.id || message?.from !== "transstack") return false;
    if (message.type === "selection") respond(box(message));
    else if (panel?.id === message.id && panel.url === location.href) {
      if (message.type === "close") close(false);
      if (message.type === "selectionMeta") {
        panel.meta.textContent = [panel.origin, message.language, message.model].filter(Boolean).join(" · ");
        panel.result.textContent = l("正在等待译文…", "Waiting for the translation…");
      }
      if (message.type === "selectionResult") {
        panel.output = message.text;
        panel.result.textContent = message.text;
        panel.stop.hidden = true;
        panel.copy.hidden = false;
      }
      if (message.type === "selectionError") {
        panel.result.textContent = message.text;
        panel.stop.hidden = true;
        panel.retry.hidden = !message.retry;
        if (message.discard) {
          panel.sample = "";
          panel.input.textContent = "";
        }
      }
      respond(true);
    }
    return false;
  });
})();
