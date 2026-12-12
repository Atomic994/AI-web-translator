export class ApiError extends Error {
  readonly status: number; readonly code: string;
  constructor(status: number, code: string) { super(code); this.status = status; this.code = code; }
}
export async function responseError(response: Response) {
  const data = await response.json().catch(() => null);
  return new ApiError(response.status, data?.error?.code ?? "network_error");
}
export async function api<T>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal; headers?: HeadersInit } = {}) {
  const headers = new Headers(options.headers);
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  const response = await fetch("/api" + path, { method: options.method, signal: options.signal, credentials: "same-origin", headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body) });
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/auth/")) window.dispatchEvent(new Event("translator-session-ended"));
    throw await responseError(response);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

const messages: Record<string, [string, string]> = {
  invalid_credentials: ["用户名或密码错误", "Incorrect username or password"],
  invite_unavailable: ["邀请码无效、已用完、过期或撤销", "The invitation is unavailable"],
  username_unavailable: ["此用户名已被使用", "This username is taken"],
  password_mismatch: ["两次输入的密码不一致", "Passwords do not match"],
  new_password_required: ["请设置一个新密码", "Set a new password"],
  password_unchanged: ["新密码必须与当前密码不同", "Choose a password different from the current one"],
  admin_setup_unavailable: ["管理员初始化已完成，请重新登录", "Administrator setup is complete. Sign in again."],
  invalid_input: ["请检查字段格式和长度", "Check the format and length of the fields"],
  quota_exceeded: ["已达每日或同时翻译上限", "Daily or concurrent translation limit reached"],
  rate_limited: ["操作过于频繁，请稍后再试", "Too many attempts. Try again later"],
  model_unavailable: ["模型已停用，请刷新模型列表", "This model is unavailable. Refresh the model list"],
  no_models: ["暂无可用模型，请联系管理员", "No models available. Contact your administrator"],
  input_too_large: ["原文超过长度上限", "Source text exceeds the input limit"],
  upstream_rejected: ["模型服务拒绝请求，请重试或联系管理员", "The model service rejected the request"],
  upstream_error: ["模型服务暂不可用", "The model service is unavailable"],
  upstream_disconnected: ["模型连接中断", "The model connection closed unexpectedly"],
  output_truncated: ["输出达到上限，当前结果不完整", "The output reached its limit and is incomplete"],
  first_timeout: ["等待模型响应超时", "Timed out waiting for the model"],
  total_timeout: ["翻译请求超时", "The translation timed out"],
  provider_key_missing: ["供应商未配置密钥", "The provider key is missing"],
  provider_key_unavailable: ["无法读取供应商密钥", "The provider key could not be read"],
  provider_missing_or_key_required: ["更改地址或协议时请重新输入或清除密钥", "Replace or clear the key when changing protocol or address"],
  upstream_origin_denied: ["部署环境未批准此上游地址", "This upstream origin is not approved"],
  upstream_address_denied: ["部署环境拒绝此上游地址", "The upstream address was denied"],
  reset_unavailable: ["重置令牌已失效", "The reset token is unavailable"],
  registration_paused: ["管理员已暂停注册", "Registration is paused"],
  last_admin: ["必须保留一名启用的管理员", "At least one active administrator is required"],
  constraint_conflict: ["保存失败，记录冲突或依赖已失效", "The record conflicts with another entry or has a missing dependency"],
  network_error: ["请求失败，请检查连接并重试", "Request failed. Check your connection and try again"],
  extensions_disabled: ["管理员已停用浏览器扩展", "The administrator has disabled browser extensions"],
  pairing_unavailable: ["配对已失效、已使用或达到设备上限。请在扩展中重新发起。", "The pairing has expired, was used, or reached the device limit. Start again in the extension."],
};
export function humanError(error: unknown, chinese: boolean) {
  const key = error instanceof ApiError ? error.code : "network_error";
  const message = messages[key];
  if (message) return message[chinese ? 0 : 1];
  return (chinese ? "操作失败" : "Request failed") + " (" + key + ")";
}
