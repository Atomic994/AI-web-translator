import { browser, l, userMessage } from "./platform.js";
import { app, rpc } from "./ui.js";

app.insertAdjacentHTML("beforeend", `
  <section>
    <p id="account" class="muted"></p>
    <p id="notice" role="status"></p>
    <p id="article-disclosure" class="muted">${l("正文翻译会把当前页附近的正文分批交给上面的译桌实例，由该实例配置的模型翻译。",
      "Article translation sends nearby article text, in batches, to the TransStack instance above and its configured model.")}</p>
    <div class="actions">
      <button type="button" class="primary" id="translate">${l("翻译选区", "Translate selection")}</button>
      <button type="button" id="article" disabled>${l("翻译正文", "Translate article")}</button>
      <button type="button" id="restore" hidden>${l("恢复原文", "Restore original")}</button>
      <button type="button" id="open">${l("打开译桌", "Open TransStack")}</button>
      <button type="button" id="settings">${l("扩展设置", "Extension settings")}</button>
    </div>
  </section>
`);
const account = document.getElementById("account"), notice = document.getElementById("notice");
async function refresh() {
  const [state, tab] = await Promise.all([rpc("snapshot"), rpc("tabStatus")]);
  account.textContent = state.account ? `${state.account.username} · ${state.origin}` : l("尚未配对", "Not paired");
  document.getElementById("article").disabled = !state.paired || !tab.reachable || tab.article;
  document.getElementById("restore").hidden = !tab.article;
  const code = tab.notice ?? (!tab.reachable ? "restricted_page" : state.error);
  notice.textContent = code ? userMessage(code) : l("也可以选中文字后使用右键菜单。", "You can also translate a selection using the context menu.");
}
document.getElementById("settings").addEventListener("click", () => void browser.runtime.openOptionsPage());
document.getElementById("open").addEventListener("click", () => void rpc("open"));
document.getElementById("translate").addEventListener("click", () => {
  void rpc("translateSelection").then(() => window.close()).catch(error => { notice.textContent = userMessage(error.message); });
});
document.getElementById("article").addEventListener("click", () => {
  const article = document.getElementById("article");
  article.disabled = true;
  void rpc("startArticle").then(() => window.close()).catch(error => {
    notice.textContent = userMessage(error.message);
    article.disabled = false;
  });
});
document.getElementById("restore").addEventListener("click", () => {
  void rpc("restoreArticle").then(() => window.close()).catch(error => { notice.textContent = userMessage(error.message); });
});
void refresh().catch(error => { notice.textContent = userMessage(error.message); });
