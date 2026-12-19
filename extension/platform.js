export const browser = globalThis.browser ?? globalThis.chrome;
export const chinese = /^(?:zh|yue)(?:-|$)/i.test(navigator.language ?? "");
export const l = (zh, en) => chinese ? zh : en;
import { development } from "./build-flags.js";

export function parseOrigin(input) {
  let url;
  try { url = new URL(input.trim()); } catch { throw new Error("invalid_origin"); }
  const loopback = development && url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  if ((!loopback && url.protocol !== "https:") || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash || url.origin === "null") throw new Error("invalid_origin");
  return url.origin;
}

export function hostPermission(origin) {
  const url = new URL(origin);
  // The browser grant covers a host. Requests still use the exact configured origin, including its port.
  return `${url.protocol}//${url.hostname}/*`;
}

export function userMessage(code) {
  const messages = {
    invalid_origin: ["请输入完整的 HTTPS 站点地址。", "Enter a complete HTTPS site origin."],
    host_permission: ["你需要允许扩展访问此译桌实例。", "Allow the extension to access this TransStack instance."],
    wrong_instance: ["此地址未返回匹配的译桌扩展 API。", "This address did not return a matching TransStack extension API."],
    not_configured: ["请先在扩展设置填写译桌地址。", "Enter your TransStack address in extension settings."],
    pairing_pending: ["请先在译桌网页确认授权。", "Approve the pairing on the TransStack website first."],
    pairing_unavailable: ["配对已失效。请重新发起。", "This pairing is unavailable. Start a new one."],
    backend_required: ["未检测到配对接口。请核对地址，确认使用支持扩展配对的 Server 版。", "The pairing API was not found. Check the address and use a Server edition that supports extension pairing."],
    local_edition: ["这是 Local 个人版，无法配对。请在使用指南查看 Server 部署说明。", "This Local edition cannot pair devices. See the Server deployment link in Getting started."],
    pairing_server_update: ["此 Server 缺少扩展配对接口。请升级 Server 后重试。", "This server lacks the pairing API. Upgrade the server and try again."],
    device_unauthorized: ["设备未授权、凭据过期或已撤销，请重新配对。", "This device is unpaired, expired or revoked. Pair again."],
    extensions_disabled: ["管理员已停用此实例的网页扩展。", "Extensions are disabled on this instance."],
    restricted_page: ["浏览器禁止扩展访问此页面。请把文字手动粘贴到译桌。", "Extensions cannot access this page. Paste the text into TransStack manually."],
    empty_input: ["请输入或粘贴要翻译的文字。", "Enter or paste text to translate."],
    quick_running: ["当前手动翻译仍在进行，请先停止或等待完成。", "A manual translation is still running. Stop or finish it first."],
    selection_not_enabled: ["请先在当前页手动启用划选按钮。", "Enable the selection button on this page first."],
    server_update_required: ["此译桌实例版本较旧，尚未开放这项学习功能。请更新服务器，或继续使用基础翻译。", "This TransStack instance is older and does not offer this learning feature. Update the server or continue with basic translation."],
    invalid_language: ["请选择受支持的语言。", "Choose a supported language."],
    no_selection: ["请在正文中选中文字，再发起划词翻译。", "Select text on the page before translating."],
    no_paragraph: ["指针或焦点不在可安全翻译的正文段上；可改用划词、右键或区域选择。",
      "The pointer or focus is not on a safe article paragraph. Use selection, the context menu or region selection."],
    not_paired: ["设备尚未配对，无法打开文档工作台。请先在扩展设置中完成配对。",
      "This device is not paired, so the document workbench cannot open. Pair in extension settings first."],
    article_running: ["请先停止或恢复当前正文任务。", "Stop or restore the current article task first."],
    cancelled: ["已停止。", "Stopped."],
    input_too_large: ["所选文字超出限制。请缩短选区后重试。", "The selected text exceeds the limit. Shorten the selection and try again."],
    quota_exceeded: ["已达到每日额度或同时翻译数量上限。", "The daily quota or concurrency limit has been reached."],
    rate_limited: ["操作过于频繁，请稍后再试。", "Too many attempts. Try again later."],
    no_models: ["管理员尚未开放公共模型。", "The administrator has not enabled any public models."],
    model_unavailable: ["该模型目前不可用。请在扩展设置中换一个模型。", "The model is unavailable. Select a different model in extension settings."],
    duplicate_request: ["该请求已提交。请检查状态后再决定是否重试。", "This request has already been submitted. Check the status before retrying."],
    offline: ["设备离线，请联网后重试。", "You are offline. Reconnect and try again."],
    network_error: ["未连接到译桌，请检查网络或实例地址。", "Could not reach TransStack. Check your connection or instance address."],
    interrupted: ["连接中断，无法确认结果。", "The connection ended before a result was confirmed."],
    upstream_empty: ["模型未返回译文。", "The model returned no translation."],
    first_timeout: ["等待模型响应超时。", "Timed out waiting for the model."],
    total_timeout: ["翻译超时。", "The translation timed out."],
  };
  return l(...(messages[code] ?? ["翻译失败，请检查实例配置或重试。", "Translation failed. Check the instance or try again."]));
}
