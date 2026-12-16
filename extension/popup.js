import { browser, l, userMessage } from "./platform.js";
import { app, rpc } from "./ui.js";
import { LANGUAGES } from "./languages.js";

app.insertAdjacentHTML("beforeend", `
  <header class="popup-head">
    <h1><img src="icon-32.png" alt="">${l("译桌翻译", "TransStack")}</h1>
    <p id="account" class="muted"></p>
  </header>
  <div class="tabs" role="tablist" aria-label="${l("翻译入口", "Translation modes")}">
    <button type="button" role="tab" id="tab-input" aria-controls="panel-input" aria-selected="true">${l("输入翻译", "Input translation")}</button>
    <button type="button" role="tab" id="tab-page" aria-controls="panel-page" aria-selected="false">${l("当前页", "Current page")}</button>
  </div>
  <p id="global-notice" class="notice-line" role="status"></p>

  <section id="panel-input" role="tabpanel" aria-labelledby="tab-input" class="tab-panel">
    <div class="field-grid">
      <label>${l("模型", "Model")}<select id="quick-model"></select></label>
      <label>${l("原语言", "Source language")}<select id="quick-source"></select></label>
      <label>${l("目标语言", "Target language")}<select id="quick-target"></select></label>
    </div>
    <label>${l("要翻译的文字", "Text to translate")}
      <textarea id="quick-text" rows="5" dir="auto" placeholder="${l("输入或粘贴文字。不会自动发送。", "Type or paste text. Nothing is sent automatically.")}"></textarea>
    </label>
    <div class="meta-row"><span id="quick-count" class="muted">0 / 0</span><span id="quick-model-note" class="muted"></span></div>
    <div class="actions">
      <button type="button" class="primary" id="quick-run">${l("翻译", "Translate")}</button>
      <button type="button" id="quick-stop" hidden>${l("停止", "Stop")}</button>
      <button type="button" id="quick-clear">${l("清空", "Clear")}</button>
      <button type="button" id="quick-copy" hidden>${l("复制结果", "Copy result")}</button>
    </div>
    <div id="quick-output-wrap" class="result-card" hidden>
      <span class="field-label">${l("译文", "Translation")}</span>
      <pre id="quick-output" dir="auto"></pre>
    </div>
    <p id="quick-notice" class="notice-line" role="status"></p>
    <p class="muted">${l("Ctrl/⌘ + Enter 可提交。关闭弹窗不会取消正在运行的手动翻译；重新打开可查看状态和停止。任务只保存在扩展后台内存中，浏览器重启即丢失。",
      "Ctrl/⌘ + Enter submits. Closing the popup does not cancel a running manual translation; reopen it to see status and stop. The job stays only in extension background memory and is lost on browser restart.")}</p>
  </section>

  <section id="panel-page" role="tabpanel" aria-labelledby="tab-page" class="tab-panel" hidden>
    <p id="pair-status" class="session-card"></p>
    <div class="page-card">
      <div><span class="field-label">${l("当前页", "Current page")}</span><strong id="page-origin"></strong></div>
      <p id="page-notice" class="notice-line" role="status"></p>
      <div class="actions">
        <button type="button" class="primary" id="page-selection">${l("翻译选区", "Translate selection")}</button>
        <button type="button" id="page-article" disabled>${l("翻译正文", "Translate article")}</button>
        <button type="button" id="page-restore" hidden>${l("恢复原文", "Restore original")}</button>
        <button type="button" id="page-tools" disabled>${l("启用划选按钮", "Enable selection button")}</button>
      </div>
      <p class="muted">${l("划选按钮只在本标签页启用后出现；选择文字时不会发送请求，点击按钮后才发送。切换页面、域名或标签后不会沿用。右键菜单和快捷键仍可使用。",
        "The selection button appears only after you enable it for this tab. Selecting text sends nothing; clicking a button sends it. It does not carry over to another page, domain or tab. The context menu and shortcuts remain available.")}</p>
    </div>
    <div class="result-card">
      <span class="field-label">${l("当前站点偏好（不会自动翻译）", "Preferences for this site (never auto-translate)")}</span>
      <div class="field-grid">
        <label>${l("目标语言", "Target language")}<select id="site-language"></select></label>
        <label>${l("显示模式", "Display mode")}<select id="site-display">
          <option value="original">${l("只看原文", "Original only")}</option>
          <option value="bilingual">${l("双语", "Bilingual")}</option>
          <option value="translation">${l("只看译文", "Translation only")}</option>
        </select></label>
      </div>
      <label class="check"><input id="site-disable-tools" type="checkbox">${l("在此站禁用划选按钮", "Disable selection buttons on this site")}</label>
      <div class="actions">
        <button type="button" id="site-save">${l("保存站点偏好", "Save site preferences")}</button>
        <button type="button" id="site-clear">${l("清除当前站点", "Clear this site")}</button>
        <button type="button" id="site-clear-all">${l("清除全部站点偏好", "Clear all site preferences")}</button>
      </div>
    </div>
    <div class="actions pdf-row">
      <button type="button" id="open-pdf">${l("PDF 翻译…", "PDF translation…")}</button>
      <button type="button" id="open-workspace">${l("打开译桌", "Open TransStack")}</button>
      <button type="button" id="open-settings">${l("扩展设置", "Extension settings")}</button>
    </div>
    <p class="muted">${l("PDF 入口只打开已配对实例的文档页，由你在网站中选择本地 PDF；扩展不读取当前 PDF、链接或内置阅读器。",
      "The PDF entry only opens the document page on your paired instance, where you choose a local PDF. The extension does not read the current PDF, its link or the built-in viewer.")}</p>
    <p class="muted">${l("正文翻译会把当前视口附近的正文分批发到上面的译桌实例及其模型供应商。划词只发送你确认的文字。",
      "Article translation sends nearby text in batches to the TransStack instance above and its model provider. Selection translation sends only the text you confirm.")}</p>
  </section>
`);

const $ = id => document.getElementById(id);
const quickModel = $("quick-model"), quickSource = $("quick-source"), quickTarget = $("quick-target");
const quickText = $("quick-text"), quickCount = $("quick-count"), quickRun = $("quick-run"), quickStop = $("quick-stop");
const quickClear = $("quick-clear"), quickCopy = $("quick-copy"), quickOutputWrap = $("quick-output-wrap"), quickOutput = $("quick-output");
const quickNotice = $("quick-notice"), globalNotice = $("global-notice");
const siteLanguage = $("site-language"), siteDisplay = $("site-display"), siteDisable = $("site-disable-tools");
let state, quick, tab, initialized = false, lastQuickKey = "";

function options(select, values, selected) {
  select.replaceChildren(...values.map(([value, label]) => new Option(label, value)));
  if (values.some(([value]) => value === selected)) select.value = selected;
  else select.value = values[0]?.[0] ?? "";
}
function populateState(force = false) {
  const modelOptions = [["", l("账户或站点默认", "Account or site default")],
    ...state.models.map(item => [item.id, item.displayName])];
  if (state.model && !state.models.some(item => item.id === state.model)) {
    modelOptions.push([state.model, l("已停用的模型", "Unavailable model")]);
  }
  if (force) quickModel.replaceChildren();
  if (force || !quickModel.options.length) options(quickModel, modelOptions, state.model || state.targetModel || "");
  const languageOptions = LANGUAGES.map(item => [item.code, item.nativeName]);
  const target = state.language || state.target || languageOptions[0]?.[0] || "en";
  if (force || !quickSource.options.length) {
    options(quickSource, [["auto", l("自动检测", "Detect automatically")], ...languageOptions], "auto");
    options(quickTarget, languageOptions, target);
    options(siteLanguage, [["", l("使用账户目标语言", "Use account target language")], ...languageOptions], tab?.sitePreference?.targetLanguage ?? "");
  }
  quickModel.disabled = quick?.running || !state.paired;
  quickSource.disabled = quick?.running;
  quickTarget.disabled = quick?.running;
}
function quickMaxInput() {
  const selected = state.models.find(item => item.id === quickModel.value);
  if (!selected) return 0;
  return Math.min(10_000, selected.maxInput, state.maxInput ?? selected.maxInput);
}
function renderQuick() {
  quick = quick ?? { status: "idle", text: "", result: "", error: "", running: false };
  const key = quick.requestKey ?? "";
  if (key && key !== lastQuickKey) {
    lastQuickKey = key;
    if (quick.text) quickText.value = quick.text;
    if (quick.modelId && state.models.some(item => item.id === quick.modelId)) quickModel.value = quick.modelId;
    if (quick.targetLanguage) quickTarget.value = quick.targetLanguage;
    if (quick.sourceLanguage) quickSource.value = quick.sourceLanguage;
  }
  const count = [...quickText.value].length, limit = quickMaxInput();
  quickCount.textContent = `${count} / ${limit || "—"}${count > limit && limit ? l("（超出模型上限）", " (over the model limit)") : ""}`;
  quickCount.classList.toggle("error-text", Boolean(limit && count > limit));
  $("quick-model-note").textContent = state.paired
    ? [state.account?.username, state.capabilities?.glossary && state.glossary ? l("私人术语表已启用", "Private glossary on") : ""].filter(Boolean).join(" · ")
    : l("尚未配对", "Not paired");
  quickRun.disabled = !state.paired || !quickModel.value || !quickText.value.trim() || !limit || count > limit || quick.running;
  quickStop.hidden = !quick.running;
  quickClear.disabled = quick.running;
  quickCopy.hidden = !quick.result || quick.status !== "done";
  quickOutputWrap.hidden = quick.status === "idle" && !quick.result && !quick.error;
  quickOutput.textContent = quick.status === "running" ? l("正在翻译…", "Translating…")
    : quick.error ? userMessage(quick.error) : quick.result;
  quickNotice.textContent = !state.paired
    ? (state.error ? userMessage(state.error) : l("先在扩展设置填写译桌地址并完成设备配对，才能发送手动输入。", "Enter a TransStack origin and pair this device in extension settings before sending manual input."))
    : state.paired && !state.models.length ? l("当前没有可用模型，请联系实例管理员。", "No model is available. Contact the instance administrator.") : "";
}
function renderPage() {
  const paired = state.paired, reachable = Boolean(tab?.reachable);
  const languageOptions = LANGUAGES.map(item => [item.code, item.nativeName]);
  if (siteLanguage.options.length <= 1) {
    options(siteLanguage, [["", l("使用账户目标语言", "Use account target language")], ...languageOptions],
      tab?.sitePreference?.targetLanguage ?? "");
  }
  if (document.activeElement !== siteLanguage) siteLanguage.value = tab?.sitePreference?.targetLanguage ?? "";
  if (document.activeElement !== siteDisplay) siteDisplay.value = tab?.sitePreference?.displayMode ?? "bilingual";
  siteDisable.checked = Boolean(tab?.sitePreference?.disableSelection);
  $("page-origin").textContent = reachable ? tab.pageOrigin : l("不可访问的浏览器页面", "Restricted browser page");
  $("page-selection").disabled = !paired || !reachable;
  $("page-article").disabled = !paired || !reachable || Boolean(tab?.article);
  $("page-restore").hidden = !tab?.article;
  $("page-tools").disabled = !paired || !reachable;
  $("page-tools").textContent = tab?.selectionEnabled ? l("停用划选按钮", "Disable selection button") : l("启用划选按钮", "Enable selection button");
  const code = tab?.notice ?? (!reachable ? "restricted_page" : "");
  $("page-notice").textContent = code ? userMessage(code) : tab?.article
    ? l("正文任务正在此标签页运行。可继续滚动，或关闭弹窗后从本面板恢复/停止。", "The article task is running in this tab. Scroll as needed, or reopen this popup to restore/stop it.")
    : reachable ? l("尚未翻译。使用上方按钮显式开始。", "Not translating yet. Use the buttons above to start explicitly.")
    : l("浏览器内置页或 PDF 阅读器无法注入。请用输入翻译，或打开译桌文档页选择本地 PDF。", "Browser-internal and built-in PDF pages cannot be injected. Use input translation or open the TransStack document page and choose a local PDF.");
  $("page-selection").disabled = !paired || !reachable;
  $("site-save").disabled = !reachable;
  $("site-clear").disabled = !reachable || !tab?.sitePreference || !Object.keys(tab.sitePreference).length;
}
function renderAccount() {
  if (!state.paired) {
    $("account").textContent = state.origin ? `${state.origin} · ${l("设备未配对", "Not paired")}` : l("尚未配置译桌实例", "No TransStack instance configured");
    $("pair-status").textContent = l("尚未配对。请打开扩展设置，连接 Server 实例并完成授权。", "Not paired. Open extension settings, connect a Server instance and approve this device.");
    return;
  }
  const expires = state.deviceExpiresAt ? new Date(state.deviceExpiresAt).toLocaleDateString() : "";
  $("account").textContent = `${state.account?.username ?? ""} · ${state.origin}`;
  $("pair-status").textContent = l(`${state.account?.username ?? ""} · ${state.origin} · 有效至 ${expires}。撤销后请重新配对；可在译桌网页或扩展设置撤销。`,
    `${state.account?.username ?? ""} · ${state.origin} · valid until ${expires}. Pair again after revocation; revoke on the TransStack site or in extension settings.`);
}
function renderGlobal() {
  if (state.error && !state.paired) globalNotice.textContent = userMessage(state.error);
  else if (!state.capabilities?.dictionary && state.paired) globalNotice.textContent = l("此实例为旧版本：基础翻译可用，查词、生词本和私人术语表会自动降级或不可用。",
    "This is an older instance: basic translation works; lookup, vocabulary and private glossary are unavailable or safely degraded.");
  else globalNotice.textContent = "";
}
function render() {
  renderAccount();
  populateState(false);
  renderQuick();
  renderPage();
  renderGlobal();
}
async function refresh(force = false) {
  const results = await Promise.all([rpc("snapshot"), rpc("quickSnapshot"), rpc("tabStatus")]);
  [state, quick, tab] = results;
  if (!initialized || force) {
    populateState(true);
    initialized = true;
  }
  render();
}
async function runQuick() {
  if (quickRun.disabled) return;
  quickNotice.textContent = "";
  quickRun.disabled = true;
  try {
    quick = await rpc("quickStart", { text: quickText.value, sourceLanguage: quickSource.value,
      targetLanguage: quickTarget.value, modelId: quickModel.value });
    lastQuickKey = quick.requestKey ?? lastQuickKey;
    renderQuick();
    void pollQuick();
  } catch (error) {
    quickNotice.textContent = userMessage(error.message);
    renderQuick();
  }
}
async function pollQuick() {
  const key = quick?.requestKey;
  for (;;) {
    quick = await rpc("quickSnapshot");
    renderQuick();
    if (!quick.running || quick.requestKey !== key) break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
}
function activate(name) {
  for (const item of ["input", "page"]) {
    const selected = item === name;
    $(`tab-${item}`).setAttribute("aria-selected", String(selected));
    $(`tab-${item}`).tabIndex = selected ? 0 : -1;
    $(`panel-${item}`).hidden = !selected;
  }
}
$("tab-input").addEventListener("click", () => activate("input"));
$("tab-page").addEventListener("click", () => activate("page"));
for (const tabButton of document.querySelectorAll('[role="tab"]')) {
  tabButton.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? "input" : event.key === "End" ? "page"
      : tabButton.id === "tab-input" ? "page" : "input";
    activate(next);
    $(`tab-${next}`).focus();
  });
}
quickText.addEventListener("input", renderQuick);
quickModel.addEventListener("change", renderQuick);
quickText.addEventListener("keydown", event => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    void runQuick();
  }
});
quickRun.addEventListener("click", () => void runQuick());
quickStop.addEventListener("click", async () => {
  try { quick = await rpc("quickStop"); renderQuick(); } catch (error) { quickNotice.textContent = userMessage(error.message); }
});
quickClear.addEventListener("click", async () => {
  if (quick.running) return;
  try {
    quick = await rpc("quickClear");
    quickText.value = "";
    lastQuickKey = "";
    renderQuick();
    quickText.focus();
  } catch (error) { quickNotice.textContent = userMessage(error.message); }
});
quickCopy.addEventListener("click", async () => {
  if (!quick.result) return;
  try {
    await navigator.clipboard.writeText(quick.result);
    quickCopy.textContent = l("已复制", "Copied");
  } catch { quickNotice.textContent = l("无法访问剪贴板，请手动选择译文复制。", "Clipboard unavailable. Select the result and copy it manually."); }
});
$("page-selection").addEventListener("click", () => {
  void rpc("translateSelection").then(() => window.close()).catch(error => { $("page-notice").textContent = userMessage(error.message); });
});
$("page-article").addEventListener("click", () => {
  $("page-article").disabled = true;
  void rpc("startArticle").then(() => window.close()).catch(error => {
    $("page-notice").textContent = userMessage(error.message);
    $("page-article").disabled = false;
  });
});
$("page-restore").addEventListener("click", () => {
  void rpc("restoreArticle").then(() => window.close()).catch(error => { $("page-notice").textContent = userMessage(error.message); });
});
$("page-tools").addEventListener("click", async () => {
  try {
    await rpc("toggleSelectionTool");
    await refresh();
  } catch (error) { $("page-notice").textContent = userMessage(error.message); }
});
$("site-save").addEventListener("click", async () => {
  try {
    await rpc("saveSitePreference", { origin: tab.pageOrigin, preference: {
      targetLanguage: siteLanguage.value, displayMode: siteDisplay.value, disableSelection: siteDisable.checked,
    } });
    await refresh();
    globalNotice.textContent = l("已保存此站偏好。下一次仍需手动开始翻译。", "Site preferences saved. Translation still starts only when you ask.");
  } catch (error) { globalNotice.textContent = userMessage(error.message); }
});
$("site-clear").addEventListener("click", async () => {
  try { await rpc("clearSitePreference", { origin: tab.pageOrigin }); await refresh(); globalNotice.textContent = l("已清除此站偏好。", "Site preferences cleared."); }
  catch (error) { globalNotice.textContent = userMessage(error.message); }
});
$("site-clear-all").addEventListener("click", async () => {
  try { await rpc("clearSitePreference", {}); await refresh(); globalNotice.textContent = l("已清除全部站点偏好。", "All site preferences cleared."); }
  catch (error) { globalNotice.textContent = userMessage(error.message); }
});
for (const id of ["open-pdf", "open-workspace", "open-settings"]) {
  $(id).addEventListener("click", () => {
    const message = id === "open-pdf" ? "openPdf" : id === "open-workspace" ? "open" : null;
    if (message) void rpc(message).then(() => window.close()).catch(error => { globalNotice.textContent = userMessage(error.message); });
    else void browser.runtime.openOptionsPage();
  });
}
void refresh(true).then(() => { if (quick?.running) void pollQuick(); }).catch(error => {
  globalNotice.textContent = userMessage(error.message);
});
