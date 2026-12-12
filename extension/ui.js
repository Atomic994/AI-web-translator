import { browser, chinese, l } from "./platform.js";

document.documentElement.lang = chinese ? "zh-CN" : "en";
const title = l("译桌网页翻译", "TransStack Web Translation");
document.title = title;
export const app = document.querySelector("#app");
app.insertAdjacentHTML("beforeend", `<h1><img src="icon.svg" alt="">${title}</h1>`);

export async function rpc(type, params) {
  const result = await browser.runtime.sendMessage({ type, ...params });
  if (!result?.ok) throw new Error(result?.code ?? "interrupted");
  return result.value;
}
