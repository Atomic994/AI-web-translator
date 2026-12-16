import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, humanError } from "@/lib/api";
import {
  dedicatedOcrProviders, ocrProviderInfo, ocrStrategies, providerDisplayName,
  type DedicatedOcrProvider, type OcrStrategy,
} from "../../../shared/dedicatedOcr";

interface AdminOcrProvider {
  id: DedicatedOcrProvider;
  enabled: boolean;
  active: boolean;
  hasKey: boolean;
  endpoint: string | null;
  strategy: OcrStrategy;
  userScope: "all" | "admin";
  batchPages: number;
  dailyPages: number;
  lastTestAt: number | null;
  lastTestOk: number | null;
}

interface AdminOcrConfig {
  activeId: DedicatedOcrProvider | null;
  ai: { batchPages: number; dailyPages: number };
  providers: AdminOcrProvider[];
}

interface AdminOcrPayload {
  enabled: boolean;
  userScope: string;
  batchPages: number;
  dailyPages: number;
  strategy: OcrStrategy;
  aiBatchPages: number;
  aiDailyPages: number;
  key?: string;
  clearKey: boolean;
  endpoint?: string;
}

export default function AdminOcrSettings({ showHeading = true }: { showHeading?: boolean }) {
  const { i18n } = useTranslation();
  const zh = i18n.language?.startsWith("zh") ?? false;
  const l = (cn: string, en: string) => zh ? cn : en;
  const [config, setConfig] = useState<AdminOcrConfig>();
  const [provider, setProvider] = useState<DedicatedOcrProvider>("google");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [failed, setFailed] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const loaded = useRef(false);

  useEffect(() => {
    const request = new AbortController();
    api<AdminOcrConfig>("/admin/ocr/config", { signal: request.signal }).then(value => {
      if (request.signal.aborted) return;
      setConfig(value);
      if (!loaded.current) {
        loaded.current = true;
        setProvider(value.activeId ?? "google");
      }
      setRevision(current => current + 1);
    }).catch(error => {
      if (!request.signal.aborted) {
        setFailed(true);
        setNote(humanError(error, zh));
      }
    });
    return () => request.abort();
  }, [zh]);

  const selected = config?.providers.find(item => item.id === provider);
  const info = ocrProviderInfo[provider];

  function selectProvider(next: DedicatedOcrProvider) {
    setProvider(next);
    setRevision(current => current + 1);
    setNote("");
    setFailed(false);
  }

  function payloadFrom(form: HTMLFormElement): AdminOcrPayload | null {
    const data = new FormData(form);
    const key = String(data.get("key") ?? "").trim();
    const clearKey = data.get("clearKey") !== null;
    if (key && clearKey) {
      setFailed(true);
      setNote(l("不能同时更换和清除密钥。", "Do not replace and clear the key at the same time."));
      return null;
    }
    const endpoint = String(data.get("endpoint") ?? "").trim();
    if (info.needsEndpoint && data.get("enabled") !== null && !endpoint) {
      setFailed(true);
      setNote(l("启用 OCR 服务前必须填写服务地址或资源终结点。", "Enter an endpoint before enabling this OCR service."));
      return null;
    }
    return {
      enabled: data.get("enabled") !== null,
      userScope: String(data.get("userScope")),
      batchPages: Number(data.get("batchPages")),
      dailyPages: Number(data.get("dailyPages")),
      strategy: String(data.get("strategy")) as OcrStrategy,
      aiBatchPages: Number(data.get("aiBatchPages")),
      aiDailyPages: Number(data.get("aiDailyPages")),
      ...(key ? { key } : {}),
      clearKey,
      ...(info.needsEndpoint ? { endpoint } : {}),
    };
  }

  async function refreshConfig() {
    const next = await api<AdminOcrConfig>("/admin/ocr/config");
    setConfig(next);
    setRevision(current => current + 1);
    return next;
  }

  async function persistForm(silent: boolean) {
    if (!formRef.current) return false;
    const payload = payloadFrom(formRef.current);
    if (!payload) return false;
    setBusy(true);
    setNote("");
    setFailed(false);
    try {
      await api(`/admin/ocr/${provider}`, { method: "PATCH", body: payload });
      await refreshConfig();
      if (!silent) {
        setNote(payload.enabled
          ? l(`${providerDisplayName(provider, true)} 已启用并设为全站 OCR；密钥不会回显。`,
            `${providerDisplayName(provider, false)} is enabled as the site-wide OCR service; the key is never returned.`)
          : l(`${providerDisplayName(provider, true)} 配置已保存，但未启用。`,
            `${providerDisplayName(provider, false)} was saved but is not enabled.`));
      }
      return true;
    } catch (error) {
      setFailed(true);
      setNote(humanError(error, zh));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void persistForm(false);
  }

  async function testConnection() {
    const name = providerDisplayName(provider, zh);
    if (!window.confirm(l(`测试会先保存当前表单，再向 ${name} 发送内置合成测试图，并可能计入 OCR 用量。继续？`,
      `Testing first saves this form, then sends a built-in synthetic image to ${name} and may consume OCR usage. Continue?`))) return;
    if (!await persistForm(true)) return;
    setBusy(true);
    setNote("");
    setFailed(false);
    try {
      const result = await api<{ ok: boolean; characters: number }>(`/admin/ocr/${provider}/test`, { method: "POST" });
      await refreshConfig();
      setNote(l(`测试成功，识别到 ${result.characters} 个字符。`, `Test passed with ${result.characters} recognized characters.`));
    } catch (error) {
      setFailed(true);
      setNote(humanError(error, zh));
      await refreshConfig().catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  if (!config) return <section className="surface settings-card form-stack pdf-ocr-admin">
    {showHeading && <h2>{l("OCR 服务", "OCR services")}</h2>}
    {note ? <p role="alert" className="notice error">{note}</p> : <p role="status">{l("正在读取 OCR 设置…", "Loading OCR settings…")}</p>}
  </section>;

  const activeName = config.activeId ? providerDisplayName(config.activeId, zh) : null;

  return <section className="surface settings-card form-stack pdf-ocr-admin">
    {showHeading ? <h2>{l("OCR 服务", "OCR services")}</h2> : <h3>{l("全站 OCR 服务", "Site-wide OCR service")}</h3>}
    <p className="muted">{l(
      "这里只选择一个全站 OCR 服务商。启用后，图片识别、PDF 扫描页以及未来的 OCR 功能都会统一调用它；未启用时用户可改用可用的视觉模型进行 AI OCR。切换服务商会保留旧配置，但同一时间只有一个服务商处于全站启用状态。",
      "Choose one site-wide OCR provider here. When enabled, image OCR, scanned PDF pages and future OCR features all use it; when none is enabled, users can use an available vision model for AI OCR. Switching providers keeps saved configurations, but only one provider is active site-wide at a time.",
    )}</p>
    <p className="muted">{l(`当前全站 OCR：${activeName ?? "未启用"}。密钥加密保存，不回显到浏览器、导出或日志。`,
      `Current site-wide OCR: ${activeName ?? "not enabled"}. Keys are encrypted and never returned to the browser, exports or logs.`)}</p>
    <label>{l("OCR 服务商", "OCR provider")}<select value={provider} disabled={busy}
      onChange={event => selectProvider(event.target.value as DedicatedOcrProvider)}>
      {dedicatedOcrProviders.map(id => {
        const item = config.providers.find(entry => entry.id === id);
        return <option key={id} value={id}>{providerDisplayName(id, zh)}{item?.active ? l("（当前全站）", " (site-wide)") : item?.hasKey || item?.endpoint ? l("（已保存）", " (saved)") : ""}</option>;
      })}
    </select></label>
    <p className="muted">{zh ? info.zhDescription : info.enDescription}</p>
    {selected && <p className="muted">{selected.lastTestAt
      ? l(`最近测试：${new Date(selected.lastTestAt).toLocaleString()} · ${selected.lastTestOk ? "成功" : "失败"}`,
        `Last test: ${new Date(selected.lastTestAt).toLocaleString()} · ${selected.lastTestOk ? "passed" : "failed"}`)
      : l("尚未测试连接。", "Connection not tested yet.")}</p>}
    <form ref={formRef} key={`${provider}-${revision}`} className="form-stack" aria-label={providerDisplayName(provider, zh)} onSubmit={save} autoComplete="off">
      <label className="check"><input name="enabled" type="checkbox" defaultChecked={selected?.active ?? false} />
        {l("启用并设为全站当前 OCR", "Enable and use as site-wide OCR")}</label>
      {info.needsEndpoint && <label>{zh ? info.endpointLabelZh : info.endpointLabelEn}
        <input name="endpoint" type="url" maxLength={1000} defaultValue={selected?.endpoint ?? ""}
          placeholder={info.endpointPlaceholder} /></label>}
      {(info.needsKey || info.optionalKey) && <label>{selected?.hasKey
        ? l("更换密钥（留空保持）", "Replace key (leave blank to keep)")
        : zh ? info.keyLabelZh : info.keyLabelEn}
        <input name="key" type="password" maxLength={4096} autoComplete="new-password" /></label>}
      {selected?.hasKey && <label className="check"><input name="clearKey" type="checkbox" />{l("清除已保存密钥", "Clear the stored key")}</label>}
      <label>{l("识别策略", "OCR strategy")}<select name="strategy" defaultValue={selected?.strategy ?? "fallback"}>
        {ocrStrategies.map(value => <option key={value} value={value}>
          {value === "api_only" ? l("仅 OCR API", "OCR API only")
            : value === "fallback" ? l("OCR API 优先，AI 失败兜底", "OCR API first, AI fallback")
              : l("OCR API + AI 双识别复核", "OCR API + AI two-pass check")}
        </option>)}
      </select></label>
      <label>{l("用户可用范围", "Available to")}<select name="userScope" defaultValue={selected?.userScope ?? "all"}>
        <option value="all">{l("所有登录用户", "All signed-in users")}</option>
        <option value="admin">{l("仅管理员", "Administrators only")}</option>
      </select></label>
      <div className="pdf-admin-limits">
        <label>{l("OCR 每批页数", "OCR pages per batch")}<input name="batchPages" type="number" min={1} max={4} required defaultValue={selected?.batchPages ?? 2} /></label>
        <label>{l("OCR 每日页数 / 用户", "OCR daily pages / user")}<input name="dailyPages" type="number" min={1} max={1000} required defaultValue={selected?.dailyPages ?? 20} /></label>
        <label>{l("AI OCR 每批页数", "AI OCR pages per batch")}<input name="aiBatchPages" type="number" min={1} max={4} required defaultValue={config.ai.batchPages} /></label>
        <label>{l("AI OCR 每日页数 / 用户", "AI OCR daily pages / user")}<input name="aiDailyPages" type="number" min={1} max={1000} required defaultValue={config.ai.dailyPages} /></label>
      </div>
      <p className="muted">{l(
        "AI 兜底和复核只使用已启用、公开且声明支持图像的模型；没有可用视觉模型时自动只调用 OCR API。OCR API 失败且策略未启用 AI 兜底时会直接报错，不会悄悄改用本机离线 OCR。Azure 自定义资源域名需在 Server 部署的 UPSTREAM_ORIGINS 中放行。",
        "AI fallback and cross-check use enabled public models that declare vision support; without one, only the OCR API runs. When the OCR API fails without AI fallback enabled, TransStack reports the error instead of silently switching to local offline OCR. Azure custom resource hosts must be allowed in UPSTREAM_ORIGINS on Server deployments.",
      )}</p>
      {note && <p role={failed ? "alert" : "status"} className={failed ? "notice error" : "notice"}>{note}</p>}
      <div className="control-row">
        <button className="primary" type="submit" disabled={busy}>{l("保存 OCR 设置", "Save OCR settings")}</button>
        <button type="button" disabled={busy} onClick={() => void testConnection()}>{l("测试连接", "Test connection")}</button>
      </div>
      <p className="muted">{l("测试会先保存当前表单，再使用内置合成图，不含用户文件，但可能消耗第三方 OCR 次数。",
        "Testing first saves this form, then sends a built-in synthetic image containing no user file, but it may consume third-party OCR usage.")}</p>
    </form>
  </section>;
}
