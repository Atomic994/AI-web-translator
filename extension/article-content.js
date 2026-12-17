(() => {
  if (globalThis.__transstackArticleV2) return;
  globalThis.__transstackArticleV2 = true;
  const browser = globalThis.browser ?? globalThis.chrome;
  const l = (zh, en) => /^(?:zh|yue)(?:-|$)/i.test(navigator.language ?? "") ? zh : en;
  const rootsSelector = "main,article,[role=main]";
  const semanticBlocks = "h1,h2,h3,h4,h5,h6,p,li,blockquote";
  const interactiveSelector = [
    "a[href]", "button", "input", "select", "textarea", "summary", "label", "[tabindex]",
    "[contenteditable]:not([contenteditable=false])", "[role=button]", "[role=link]", "[role=checkbox]",
    "[role=radio]", "[role=switch]",
  ].join(",");
  const excludedSelector = [
    "nav", "aside", "header", "footer", "form", "input", "textarea", "select", "button", "label",
    "pre", "script", "style", "noscript", "template", "iframe", "svg", "canvas",
    "[contenteditable]:not([contenteditable=false])", "[role=textbox]", "[role=navigation]", "[role=complementary]",
    "[role=banner]", "[role=contentinfo]", "[role=search]", "[role=dialog]", "[hidden]", "[inert]",
    "[aria-hidden=true]", "[data-ad]", "[data-ad-slot]", "[data-captcha]",
  ].join(",");
  const unsafeTableControls = [
    "form", "input", "textarea", "select", "button", "[contenteditable]:not([contenteditable=false])",
    "[role=button]", "[role=textbox]", "[role=combobox]", "[role=grid]", "[role=treegrid]",
  ].join(",");
  const maxRecords = 240;
  const maxSamples = 160;
  const maxEntryChars = 20_000;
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
    if (!reply?.ok) {
      const error = new Error(reply?.code ?? "interrupted");
      if (reply?.terminal) error.terminal = true;
      if (reply?.httpStatus) error.httpStatus = reply.httpStatus;
      throw error;
    }
    return reply.value;
  }
  function active(task) {
    return article === task && task.url === location.href && task.host.isConnected;
  }
  function safeRegionKey(value) {
    return typeof value === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(value) ? value : "";
  }
  function selectRegion(task) {
    return task.regionKey ? document.querySelector(`[data-transstack-region="${task.regionKey}"]`) : null;
  }

  function stillOwned(record, property) {
    const ownedStyle = record.styles?.get(property);
    if (!ownedStyle) return false;
    const current = record.node.style.getPropertyValue(property);
    const priority = record.node.style.getPropertyPriority(property);
    if (current === ownedStyle.applied && priority === ownedStyle.priority) return true;
    record.styles.delete(property);
    record.relinquished?.add(property);
    return false;
  }
  function acquireStyle(task, record, property, value) {
    if (record.relinquished?.has(property)) return;
    const existing = record.styles.get(property);
    if (existing) {
      if (!stillOwned(record, property)) return;
      return;
    }
    const saved = {
      value: record.node.style.getPropertyValue(property),
      originalPriority: record.node.style.getPropertyPriority(property),
      applied: value, priority: "important",
    };
    record.styles.set(property, saved);
    record.node.style.setProperty(property, value, "important");
    task.selfStyle.set(record.node, record.node.getAttribute("style"));
    task.epoch++;
  }
  function releaseStyle(task, record, property) {
    const saved = record.styles.get(property);
    if (!saved) return;
    if (stillOwned(record, property)) {
      if (saved.value) record.node.style.setProperty(property, saved.value, saved.originalPriority);
      else record.node.style.removeProperty(property);
      task.selfStyle.set(record.node, record.node.getAttribute("style"));
      task.epoch++;
    }
    record.styles.delete(property);
  }
  function releaseStyles(task, record) {
    if (!record.styles?.size) return;
    for (const property of [...record.styles.keys()]) releaseStyle(task, record, property);
  }
  function safeTable(table) {
    if (!table || table.closest(excludedSelector)) return false;
    return !table.matches("[role=grid],[role=treegrid]") && !table.querySelector(unsafeTableControls);
  }
  function unsafeBlock(task, node) {
    const candidate = task.region && node.matches?.("div") ? node : node.matches?.(semanticBlocks) ? node : null;
    if (!candidate || !candidate.isConnected) return true;
    if (candidate.closest(excludedSelector)) return true;
    const table = candidate.closest("table");
    if (table && !safeTable(table)) return true;
    if (!task.region && !candidate.matches(semanticBlocks)) return true;
    if (task.region && candidate.matches("div")) {
      if (candidate.querySelector(`${semanticBlocks},div`)) return true;
    }
    return false;
  }
  function inScope(task, node) {
    if (!node?.isConnected) return false;
    if (task.region) return task.region.isConnected && (node === task.region || task.region.contains(node));
    return Boolean(node.closest(rootsSelector));
  }
  function needsBilingual(node) {
    return node.matches(interactiveSelector) || Boolean(node.querySelector(interactiveSelector)) ||
      Boolean(node.querySelector("code,kbd,samp,pre,table")) || Boolean(node.querySelector(semanticBlocks));
  }
  function applyRecordMode(task, record) {
    if (!record.translation) return;
    record.translation.dataset.mode = task.mode;
    if (record.mode === task.mode) return;
    record.mode = task.mode;
    releaseStyles(task, record);
    if (task.mode !== "translation" || !record.entry || needsBilingual(record.node)) return;
    acquireStyle(task, record, "display", "none");
  }
  function applyMode(task) {
    for (const record of task.records.values()) applyRecordMode(task, record);
    for (const [mode, control] of task.modeButtons) control.setAttribute("aria-pressed", String(task.mode === mode));
  }
  function setMode(task, mode, notify = true) {
    if (!active(task) || !["original", "bilingual", "translation"].includes(mode)) return;
    task.deferNew = true;
    task.mode = mode;
    applyMode(task);
    update(task);
    if (mode !== "original") schedule(task, 20);
    if (notify) void rpc(task, "articleMode", { mode }).catch(() => {});
  }
  function restore(notify = true) {
    const task = article;
    if (!task) return;
    article = undefined;
    task.observer.disconnect();
    task.intersection.disconnect();
    clearTimeout(task.timer);
    clearTimeout(task.dirtyTimer);
    clearInterval(task.locationTimer);
    window.removeEventListener("scroll", task.onScroll);
    for (const record of task.records.values()) {
      record.translation?.remove();
      releaseStyles(task, record);
    }
    task.records.clear();
    task.entries.clear();
    task.candidates.clear();
    task.nearNodes.clear();
    task.pendingNear.clear();
    task.dirty.clear();
    const selected = selectRegion(task);
    if (selected) selected.removeAttribute("data-transstack-region");
    task.host.remove();
    task.port.disconnect();
    if (notify) void rpc(task, "close").catch(() => {});
  }

  function hiddenStyle(style) {
    return style.display === "none" || style.visibility !== "visible" ||
      Number(style.opacity) === 0 || style.contentVisibility === "hidden";
  }
  function computedHidden(task, node) {
    if (task.styleEpoch !== task.epoch) {
      task.styleEpoch = task.epoch;
      task.styleCache = new WeakMap();
    }
    if (task.styleCache.has(node)) return task.styleCache.get(node);
    const record = task.records.get(node);
    let hidden;
    if (record?.styles?.has("display") && stillOwned(record, "display")) {
      const saved = record.styles.get("display");
      node.style.removeProperty("display");
      const style = getComputedStyle(node);
      hidden = hiddenStyle(style);
      node.style.setProperty("display", saved.applied, saved.priority);
      task.selfStyle.set(node, node.getAttribute("style"));
    } else hidden = hiddenStyle(getComputedStyle(node));
    task.styleCache.set(node, hidden);
    return hidden;
  }
  function visible(task, node) {
    for (let current = node; current; current = current.parentElement) {
      if (computedHidden(task, current)) return false;
    }
    return true;
  }
  function sample(task, node) {
    if (unsafeBlock(task, node) || !visible(task, node)) return undefined;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const ownerSelector = task.region ? `${semanticBlocks},div` : semanticBlocks;
    const parts = [];
    let length = 0;
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const parent = text.parentElement;
      if (!parent || parent.closest(ownerSelector) !== node) continue;
      if (parent.closest(excludedSelector) || parent.closest("code,kbd,samp") || !visible(task, parent)) continue;
      const value = text.data.replace(/\s+/gu, " ");
      length += [...value].length;
      if (length > maxEntryChars) return null;
      parts.push(value);
    }
    if (length > maxEntryChars) return null;
    return parts.join("").trim();
  }
  function nearMargin() {
    return Math.min(window.innerHeight, 600);
  }
  function near(task, node) {
    if (task.nearNodes.has(node)) return true;
    const rect = node.getBoundingClientRect();
    const margin = nearMargin();
    return rect.width > 0 && rect.height > 0 && rect.bottom >= -margin && rect.top <= window.innerHeight + margin &&
      rect.right > 0 && rect.left < window.innerWidth;
  }
  function geometryNear(node) {
    const rect = node.getBoundingClientRect();
    const margin = nearMargin();
    return rect.width > 0 && rect.height > 0 && rect.bottom >= -margin && rect.top <= window.innerHeight + margin &&
      rect.right > 0 && rect.left < window.innerWidth;
  }
  function distance(node) {
    const rect = node.getBoundingClientRect();
    if (rect.bottom < 0) return -rect.bottom;
    if (rect.top > window.innerHeight) return rect.top - window.innerHeight;
    return 0;
  }
  function recordLocated(task, record) {
    return near(task, record.node) || Boolean(record.translation?.isConnected && geometryNear(record.translation));
  }
  function entryHasNearNode(task, entry) {
    return [...entry.nodes].some(node => node.isConnected && near(task, node));
  }
  function forgetRecord(task, node, record) {
    record.translation?.remove();
    releaseStyles(task, record);
    if (record.entry) {
      record.entry.nodes.delete(node);
    }
    task.records.delete(node);
  }
  function pruneEntries(task) {
    for (const [text, entry] of task.entries) {
      if (!entry.nodes.size && !["sending", "failed", "unknown"].includes(entry.state)) task.entries.delete(text);
    }
  }
  function paint(task, node, record) {
    if (!active(task) || record.translation?.isConnected || record.entry?.state !== "done" || !record.entry.output) return;
    const translation = element("p", record.entry.output, "translation");
    translation.dir = "auto";
    translation.setAttribute("aria-label", l("译文", "Translation"));
    record.translation = host("article-translation", translation);
    record.translation.style.setProperty("font", "inherit", "important");
    node.after(record.translation);
    applyRecordMode(task, record);
  }

  function candidateSelector(task) {
    return task.region ? `${semanticBlocks},div` : semanticBlocks;
  }
  function candidateAllowed(task, node) {
    return node instanceof Element && inScope(task, node) && !unsafeBlock(task, node);
  }
  function refreshRoots(task) {
    task.stats.rootQueries++;
    if (task.regionKey) {
      task.region = task.region?.isConnected ? task.region : selectRegion(task);
      task.rootNodes = task.region ? [task.region] : [];
    } else task.rootNodes = Array.from(document.querySelectorAll(rootsSelector));
    task.hasRoot = task.rootNodes.some(node => !node.closest(excludedSelector) && visible(task, node));
  }
  function observeCandidate(task, node) {
    if (!candidateAllowed(task, node) || task.candidates.has(node)) return false;
    task.candidates.add(node);
    task.intersection.observe(node);
    if (geometryNear(node)) {
      task.nearNodes.add(node);
      task.pendingNear.add(node);
      return true;
    }
    return false;
  }
  function unobservingCandidate(task, node) {
    task.candidates.delete(node);
    task.nearNodes.delete(node);
    task.pendingNear.delete(node);
    task.intersection.unobserve(node);
    const record = task.records.get(node);
    if (record) forgetRecord(task, node, record);
  }
  function markDirty(task, node) {
    if (!node?.isConnected || !task.candidates.has(node) && !candidateAllowed(task, node)) return;
    task.dirty.add(node);
    if (!task.dirtyTimer) {
      task.dirtyTimer = setTimeout(() => {
        task.dirtyTimer = undefined;
        if (!active(task)) return;
        task.epoch++;
        const changed = flushDirty(task);
        if (changed) schedule(task, 25);
      }, 100);
    }
  }
  function flushDirty(task) {
    task.stats.flushes++;
    let changed = false;
    if (task.rootsDirty) {
      refreshRoots(task);
      task.rootsDirty = false;
      changed = true;
    }
    for (const node of [...task.dirty]) {
      if (!node.isConnected || !candidateAllowed(task, node)) {
        if (task.candidates.has(node)) unobservingCandidate(task, node);
        else if (task.records.has(node)) forgetRecord(task, node, task.records.get(node));
        continue;
      }
      if (!task.candidates.has(node) && observeCandidate(task, node)) changed = true;
      const record = task.records.get(node);
      if (record?.oversized) {
        const text = sample(task, node);
        if (text === undefined) {
          forgetRecord(task, node, record);
          changed = true;
        } else if (text !== null) {
          forgetRecord(task, node, record);
          task.pendingNear.add(node);
          changed = true;
        }
        continue;
      }
      if (record?.entry) {
        const text = sample(task, node);
        if (text === undefined || text === null || text !== record.entry.text) {
          forgetRecord(task, node, record);
          if (text === null) task.records.set(node, { node, oversized: true, styles: new Map(), relinquished: new Set() });
          changed = true;
        }
      }
      if (!task.records.has(node) && geometryNear(node)) {
        task.nearNodes.add(node);
        task.pendingNear.add(node);
      }
    }
    task.dirty.clear();
    return changed;
  }
  function indexAdded(task, node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const parent = node.parentElement;
      const block = parent?.closest(candidateSelector(task));
      if (block) markDirty(task, block);
      return;
    }
    if (!(node instanceof Element)) return;
    if (node.matches(rootsSelector) || node.querySelector(rootsSelector)) task.rootsDirty = true;
    const hostBlock = node.closest(candidateSelector(task));
    if (hostBlock && hostBlock !== node) markDirty(task, hostBlock);
    if (node.matches(candidateSelector(task))) {
      if (observeCandidate(task, node)) markDirty(task, node);
    }
    task.stats.subtreeQueries++;
    for (const block of node.querySelectorAll(candidateSelector(task))) {
      if (observeCandidate(task, block)) markDirty(task, block);
    }
  }
  function indexRemoved(task, node) {
    if (!(node instanceof Element)) return;
    if (node.matches(rootsSelector) || node.querySelector(rootsSelector)) task.rootsDirty = true;
    if (node.matches(candidateSelector(task)) && task.candidates.has(node)) unobservingCandidate(task, node);
    task.stats.subtreeQueries++;
    for (const block of node.querySelectorAll(candidateSelector(task))) {
      if (task.candidates.has(block)) unobservingCandidate(task, block);
    }
  }
  function mutationChanged(task, changes) {
    task.stats.mutations += changes.length;
    let external = false;
    let styleChanged = false;
    for (const change of changes) {
      if (change.type === "attributes") {
        const target = change.target;
        if (!(target instanceof Element)) continue;
        if (change.attributeName === "style" && task.selfStyle.has(target) &&
            task.selfStyle.get(target) === target.getAttribute("style")) {
          task.selfStyle.delete(target);
          continue;
        }
        external = true;
        styleChanged = true;
        if (target.matches(rootsSelector) || target.querySelector(rootsSelector)) task.rootsDirty = true;
        if (target.matches(candidateSelector(task))) markDirty(task, target);
        if (target.matches("body,html") || target.matches(rootsSelector) || (task.region && (target === task.region || target.contains(task.region)))) {
          for (const candidate of task.candidates) {
            if (target === candidate || target.contains(candidate)) markDirty(task, candidate);
          }
        } else {
          for (const candidate of target.querySelectorAll(candidateSelector(task))) markDirty(task, candidate);
          const parentBlock = target.parentElement?.closest(candidateSelector(task));
          if (parentBlock) markDirty(task, parentBlock);
        }
        continue;
      }
      if (change.type === "characterData") {
        external = true;
        const parent = change.target.parentElement;
        const block = parent?.closest(candidateSelector(task));
        if (block) markDirty(task, block);
        continue;
      }
      if (change.type === "childList") {
        const target = change.target;
        if (target instanceof Element) {
          const block = target.closest(candidateSelector(task));
          if (block) markDirty(task, block);
        }
        let relevant = false;
        for (const added of change.addedNodes) {
          if (owned.has(added)) continue;
          relevant = true;
          indexAdded(task, added);
        }
        for (const removed of change.removedNodes) {
          if (owned.has(removed)) continue;
          relevant = true;
          indexRemoved(task, removed);
        }
        if (relevant) external = true;
      }
    }
    if (styleChanged) task.epoch++;
    if (external && !task.dirtyTimer && !task.rootsDirty) {
      task.dirtyTimer = setTimeout(() => {
        task.dirtyTimer = undefined;
        if (!active(task)) return;
        task.epoch++;
        const changed = flushDirty(task);
        if (changed) schedule(task, 25);
      }, 100);
    } else if (external && task.rootsDirty) {
      schedule(task, 25);
    }
  }

  function collectNew(task, allowNew = true) {
    for (const [node, record] of task.records) {
      if (!node.isConnected || !inScope(task, node)) {
        forgetRecord(task, node, record);
        continue;
      }
      if (!recordLocated(task, record)) continue;
      if (record.oversized) {
        const text = sample(task, node);
        if (text !== null) {
          forgetRecord(task, node, record);
          if (text !== undefined && text) task.pendingNear.add(node);
        }
        continue;
      }
      const text = sample(task, node);
      if (text === undefined || text === null || text !== record.entry.text) {
        forgetRecord(task, node, record);
        if (text === null) task.records.set(node, { node, oversized: true, styles: new Map(), relinquished: new Set() });
      }
    }
    if (!allowNew || task.deferNew || task.phase === "original") {
      task.pendingNear.clear();
      pruneEntries(task);
      return;
    }
    const nodes = [...task.pendingNear].filter(node => node.isConnected && candidateAllowed(task, node) && near(task, node));
    nodes.sort((left, right) => distance(left) - distance(right));
    for (const node of nodes) {
      task.pendingNear.delete(node);
      if (task.records.has(node)) continue;
      if (task.records.size >= maxRecords) {
        task.full = "nodes";
        break;
      }
      const text = sample(task, node);
      if (text === undefined || text === "") continue;
      if (text === null) {
        task.records.set(node, { node, oversized: true, styles: new Map(), relinquished: new Set() });
        continue;
      }
      let entry = task.entries.get(text);
      if (!entry) {
        if (task.entries.size >= maxSamples) {
          task.full = "samples";
          break;
        }
        entry = { id: `p${++task.sequence}`, text, length: [...text].length, nodes: new Set(), state: "pending" };
        task.entries.set(text, entry);
      }
      entry.nodes.add(node);
      const record = { entry, node, styles: new Map(), relinquished: new Set() };
      task.records.set(node, record);
      paint(task, node, record);
    }
    pruneEntries(task);
  }
  function update(task) {
    const counts = { pending: 0, done: 0, failed: 0, unknown: 0, oversized: 0 };
    for (const record of task.records.values()) {
      if (record.oversized) counts.oversized++;
      else {
        const state = record.entry?.state;
        if (state === "done" || state === "failed" || state === "unknown") counts[state]++;
        else counts.pending++;
      }
    }
    let message = l(`成功 ${counts.done} · 待译 ${counts.pending} · 失败 ${counts.failed}`,
      `${counts.done} translated · ${counts.pending} pending · ${counts.failed} failed`);
    if (counts.unknown) message += l(` · 结果未知 ${counts.unknown}`, ` · unknown ${counts.unknown}`);
    if (counts.oversized) message += l(` · 超长未处理 ${counts.oversized}`, ` · oversized ${counts.oversized}`);
    if (!task.hasRoot) message += l(
      "。未找到可翻译正文或所选区域已失效；可重新选择区域或使用划词翻译。",
      ". No eligible article or selected region was found. Pick a region again or use selection translation.");
    else {
      if (task.full) message += l(
        `。页面会话已达上限（节点 ${maxRecords} / 采样 ${maxSamples}），本轮不会自动提高配额。`,
        `. This page session reached its limit (${maxRecords} nodes / ${maxSamples} samples); the quota is not raised automatically.`);
      if (task.phase === "limit") message += l("。本轮达到用量上限，可继续下一轮。", ". This round reached its limit. You can continue.");
      else if (task.phase === "paused") message += l("。已停止，结果未知的批次不会自动重发。", ". Paused; unknown batches are not resubmitted automatically.");
      else if (task.mode === "original") message += l("。仅显示原文，未发送新请求。", ". Showing the original; no new requests are sent.");
      else if (!counts.pending && !task.full) message += l("。滚动可翻译后续段落。", ". Scroll to translate more paragraphs.");
    }
    if (counts.oversized) message += l("。超长段落请分段划词。", ". Use selection translation for oversized paragraphs.");
    if (task.error) message += " " + task.error;
    task.status.textContent = message;
    task.stop.hidden = !["running", "retry"].includes(task.phase) || !task.hasRoot;
    task.next.hidden = !["limit", "paused"].includes(task.phase) || !task.hasRoot;
    task.next.disabled = Boolean(task.resuming);
    task.retry.hidden = ![...task.entries.values()].some(entry =>
      entry.nodes.size && (entry.state === "failed" || entry.state === "unknown"));
    task.retry.disabled = Boolean(task.inFlight || task.resuming);
    task.host.dataset.controls = JSON.stringify([
      ["original", task.modeButtons.get("original")],
      ["bilingual", task.modeButtons.get("bilingual")],
      ["translation", task.modeButtons.get("translation")],
      ["stop", task.stop],
      ["continue", task.next],
      ["retry", task.retry],
      ["restore", task.restore],
    ].map(([key, node]) => {
      const rect = node.getBoundingClientRect();
      return {
        key, hidden: node.hidden || rect.width === 0 || rect.height === 0, disabled: node.disabled,
        x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2),
      };
    }));
    task.host.dataset.phase = task.phase;
    task.host.dataset.mode = task.mode;
    task.host.dataset.stats = JSON.stringify(task.stats);
    task.host.dataset.counts = JSON.stringify(counts);
    task.host.dataset.runtime = JSON.stringify({
      deferNew: task.deferNew, inFlight: task.inFlight?.length ?? 0,
      resuming: Boolean(task.resuming), pendingNear: task.pendingNear.size,
      entries: [...task.entries.values()].map(entry => ({
        state: entry.state, nodes: entry.nodes.size, near: entryHasNearNode(task, entry),
      })),
    });
  }
  function schedule(task, delay = 60) {
    if (!active(task) || task.timer) return;
    task.timer = setTimeout(() => {
      task.timer = undefined;
      void pump(task).catch(() => {
        if (active(task)) {
          task.error = l("页面结构变化导致处理中断，请重新开始正文翻译。",
            "A page change interrupted article processing. Start article translation again.");
          update(task);
        }
      });
    }, delay);
  }
  function unchanged(task, entry, sources) {
    return sources.get(entry).some(node => node.isConnected && task.records.get(node)?.entry === entry &&
      sample(task, node) === entry.text);
  }
  function maybeContinue(task) {
    if (!active(task) || task.timer || task.inFlight || task.deferNew || task.mode === "original" ||
        !["running", "retry"].includes(task.phase)) return;
    const waiting = [...task.entries.values()].some(entry => entry.state === "pending" &&
      (task.phase === "running" || task.retryEntries?.has(entry)) && entryHasNearNode(task, entry));
    if (waiting) schedule(task, 20);
  }
  async function pump(task) {
    if (!active(task)) {
      if (article === task) restore();
      return;
    }
    if (task.rootsDirty) {
      refreshRoots(task);
      task.rootsDirty = false;
    }
    if (task.dirty.size) flushDirty(task);
    collectNew(task, task.mode !== "original");
    update(task);
    if (task.mode === "original" || task.deferNew) return;
    if (task.inFlight || !["running", "retry"].includes(task.phase)) return;
    const entries = [...task.entries.values()].filter(entry => entry.state === "pending" &&
      (task.phase === "running" || task.retryEntries?.has(entry)) && entryHasNearNode(task, entry));
    entries.sort((left, right) => {
      const leftDistance = Math.min(...[...left.nodes].map(node => distance(node)));
      const rightDistance = Math.min(...[...right.nodes].map(node => distance(node)));
      return leftDistance - rightDistance;
    });
    if (!entries.length) {
      if (task.phase === "retry") {
        task.phase = "running";
        update(task);
      }
      return;
    }
    const selected = entries.slice(0, 8).filter(entry => [...entry.nodes].some(node =>
      node.isConnected && task.candidates.has(node) && near(task, node) && sample(task, node) === entry.text));
    if (!selected.length) return;
    task.inFlight = selected;
    selected.forEach(entry => { entry.state = "sending"; });
    const sources = new Map(selected.map(entry => [entry, [...entry.nodes]]));
    const marker = task.marker;
    update(task);
    let limitReached = false;
    let unknown = false;
    let failed = false;
    try {
      const items = await rpc(task, "articleBatch", { segments: selected.map(({ id, text }) => ({ id, text })) });
      if (!active(task) || marker !== task.marker) return;
      const results = new Map();
      for (const item of Array.isArray(items) ? items : []) {
        if (item && typeof item.id === "string" && !results.has(item.id)) results.set(item.id, item);
      }
      for (const entry of selected) {
        const result = results.get(entry.id);
        const state = ["done", "failed", "unknown", "unsent"].includes(result?.state) ? result.state : "unknown";
        const text = state === "done" && typeof result?.text === "string" && result.text.trim() ? result.text : "";
        const kept = unchanged(task, entry, sources);
        if (kept) {
          if (state === "done" && text) {
            entry.output = text;
            entry.state = "done";
          } else if (state === "unsent") {
            entry.state = "pending";
            limitReached = true;
          } else if (state === "failed") {
            entry.state = "failed";
            failed = true;
          } else {
            entry.state = "unknown";
            unknown = true;
          }
        } else {
          entry.state = state === "unsent" ? "pending" : state === "failed" ? "failed" : "unknown";
          if (entry.state === "pending") limitReached = true;
          if (entry.state === "failed") failed = true;
          if (entry.state === "unknown") unknown = true;
        }
        for (const node of sources.get(entry)) {
          if (!node.isConnected) continue;
          const record = task.records.get(node);
          if (!record || record.entry !== entry) continue;
          if (sample(task, node) === entry.text) {
            if (entry.state === "done" && entry.output) paint(task, node, record);
          } else forgetRecord(task, node, record);
        }
      }
      if (unknown) {
        task.phase = "paused";
        task.error = l("部分请求状态未知，不会自动重发；重试前请确认可能再次计费。",
          "Some requests have an unknown outcome and are not retried automatically. Retrying may use quota again.");
      } else if (failed) {
        task.phase = "paused";
        task.error = l("部分段落未能翻译，可显式重试。", "Some paragraphs failed; you can explicitly retry them.");
      } else if (limitReached) {
        task.phase = "limit";
      }
    } catch (error) {
      if (!active(task) || marker !== task.marker) return;
      if (["device_unauthorized", "extensions_disabled"].includes(error.message)) return restore();
      if (error.message === "round_limit") {
        selected.forEach(entry => { entry.state = "pending"; });
        task.phase = "limit";
        return;
      }
      const code = error.message;
      const knownFailure = ["input_too_large", "quota_exceeded", "rate_limited", "model_unavailable",
        "server_update_required", "no_models", "invalid_input", "invalid_language"].includes(code) ||
        (error.httpStatus >= 400 && error.httpStatus < 500 && code !== "duplicate_request");
      selected.forEach(entry => { entry.state = knownFailure ? "failed" : "unknown"; });
      task.phase = "paused";
      task.error = knownFailure
        ? l("请求未发送或在服务端被拒绝，请确认后重试。", "The request was not accepted by the server. Check before retrying.")
        : l("请求状态未知，不会自动重发；重试前请确认可能再次计费。",
          "The request outcome is unknown and will not be retried automatically. Retrying may use quota again.");
    } finally {
      pruneEntries(task);
      if (active(task)) {
        task.inFlight = undefined;
        if (task.marker === marker && !unknown && !failed && !limitReached && task.phase === "paused") {
          task.phase = "running";
        }
        update(task);
        maybeContinue(task);
      }
    }
  }
  function stop(task) {
    task.marker++;
    task.phase = "paused";
    const interrupted = Boolean(task.inFlight?.length);
    for (const entry of task.inFlight ?? []) {
      if (entry.state === "sending") entry.state = "unknown";
    }
    task.inFlight = undefined;
    if (interrupted) {
      task.error = l("已发送的批次可能已计费且结果未知，不会自动重发。",
        "The submitted batch might already count toward quota and its outcome is unknown; it is not retried automatically.");
    }
    void rpc(task, "articleStop").catch(() => {});
    update(task);
  }
  async function resume(task, retry) {
    if (!active(task) || task.resuming || (task.inFlight && task.phase !== "paused")) return;
    task.resuming = true;
    try {
      await rpc(task, "articleResume", { nextRound: !retry && task.phase === "limit" });
      if (!active(task)) return;
      if (retry) {
        task.retryEntries = new Set([...task.entries.values()].filter(entry =>
          (entry.state === "failed" || entry.state === "unknown") && entryHasNearNode(task, entry)));
        for (const entry of task.retryEntries) entry.state = "pending";
      }
      task.error = "";
      task.phase = retry ? "retry" : "running";
      update(task);
      schedule(task, 20);
    } catch (error) {
      if (active(task) && error.message !== "cancelled") restore();
    } finally {
      task.resuming = false;
    }
  }

  function start(message) {
    restore(false);
    const regionKey = safeRegionKey(message.regionKey);
    const region = regionKey ? document.querySelector(`[data-transstack-region="${regionKey}"]`) : null;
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
      id: message.id, url: location.href, host: container, status, maxInput: Number(message.maxInput) || 2000,
      regionKey, region, rootNodes: [], rootsDirty: true, hasRoot: false,
      candidates: new Set(), nearNodes: new Set(), pendingNear: new Set(), dirty: new Set(),
      records: new Map(), entries: new Map(), sequence: 0, marker: 0, epoch: 0, styleEpoch: -1,
      phase: "running", mode: ["original", "bilingual", "translation"].includes(message.mode) ? message.mode : "bilingual",
      modeButtons: new Map(), styles: new WeakMap(), selfStyle: new WeakMap(), full: "", deferNew: false,
      stats: { rootQueries: 0, subtreeQueries: 0, flushes: 0, mutations: 0 },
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
    task.restore = button(l("恢复原文", "Restore original"), () => restore());
    actions.append(task.stop, task.next, task.retry, task.restore);
    tools.append(element("strong", l("译桌 · 正文双语", "TransStack · Bilingual article")),
      element("p", [message.origin, message.language, message.model].join(" · "), "meta"), modes, status, actions);
    task.intersection = new IntersectionObserver(entries => {
      if (!active(task)) return;
      let changed = false;
      for (const entry of entries) {
        const node = entry.target;
        if (entry.isIntersecting) {
          if (!task.nearNodes.has(node)) changed = true;
          task.nearNodes.add(node);
          if (!task.records.has(node) && !task.deferNew) task.pendingNear.add(node);
        } else {
          if (task.nearNodes.delete(node)) changed = true;
          task.pendingNear.delete(node);
        }
      }
      if (changed) schedule(task, 35);
    }, { rootMargin: "600px 0px 600px 0px", threshold: 0 });
    task.observer = new MutationObserver(changes => mutationChanged(task, changes));
    task.port = browser.runtime.connect({ name: task.id });
    task.port.onDisconnect.addListener(() => { if (article === task) restore(false); });
    task.onScroll = () => {
      if (!active(task)) return;
      if (task.deferNew) {
        task.deferNew = false;
        for (const node of task.nearNodes) {
          if (!task.records.has(node) && candidateAllowed(task, node)) task.pendingNear.add(node);
        }
      }
      schedule(task, 35);
    };
    window.addEventListener("scroll", task.onScroll, { passive: true });
    article = task;
    document.body.append(container);
    applyMode(task);
    refreshRoots(task);
    for (const root of task.rootNodes) {
      if (!root) continue;
      if (root.matches(candidateSelector(task))) observeCandidate(task, root);
      for (const node of root.querySelectorAll(candidateSelector(task))) observeCandidate(task, node);
    }
    task.observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true,
      attributeFilter: ["hidden", "aria-hidden", "inert", "contenteditable", "style", "class"] });
    task.locationTimer = setInterval(() => {
      if (!active(task) || task.url !== location.href || (task.regionKey && !task.region?.isConnected)) restore();
    }, 250);
    schedule(task, 20);
  }

  document.addEventListener("keydown", event => {
    if (!event.isTrusted || event.key !== "Escape" || !article) return;
    if (document.querySelector('[data-transstack-overlay="selection"], [data-transstack-overlay="selection-tools"]')) return;
    restore();
  }, true);
  window.addEventListener("pagehide", () => restore(false));
  browser.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== browser.runtime.id || message?.from !== "transstack") return false;
    if (message.type === "article") { start(message); reply(true); }
    if (message.type === "close" && article?.id === message.id) { restore(false); reply(true); }
    if (message.type === "articleOutput") {
      let output = "";
      try {
        const node = typeof message.selector === "string" ? document.querySelector(message.selector) : null;
        const record = node ? article?.records.get(node) : null;
        if (record?.translation?.isConnected && record.entry?.state === "done") output = record.entry.output ?? "";
      } catch { output = ""; }
      reply(output);
    }
    return false;
  });
})();
