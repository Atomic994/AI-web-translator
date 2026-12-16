import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { ApiError, humanError } from "@/lib/api";
import { personalDb, type LocalOcrService } from "@/lib/localData";
import { localEndpointForProvider, testLocalDedicated } from "@/features/advanced/ocrClient";
import {
  dedicatedOcrProviders, ocrProviderInfo, providerDisplayName,
  type DedicatedOcrProvider, type OcrStrategy,
} from "../../../shared/dedicatedOcr";

type Status =
  | { kind: "saved"; enabled: boolean }
  | { kind: "test-ok"; characters: number }
  | { kind: "removed" }
  | { kind: "key-cleared" };

function testImage() {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 240;
  const context = canvas.getContext("2d");
  if (!context) throw new ApiError(500, "photo_prepare_failed");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#111";
  context.font = "bold 64px Arial, sans-serif";
  context.textBaseline = "middle";
  context.fillText("OCR TEST 2026", 48, 120);
  return canvas.toDataURL("image/png");
}

export default function LocalOcrSettings() {
  const { i18n } = useTranslation();
  const zh = i18n.language?.startsWith("zh") ?? false;
  const l = (cn: string, en: string) => zh ? cn : en;
  const [rows, setRows] = useState<LocalOcrService[]>([]);
  const [provider, setProvider] = useState<DedicatedOcrProvider>("google");
  const [enabled, setEnabled] = useState(true);
  const [endpoint, setEndpoint] = useState("");
  const [key, setKey] = useState("");
  const [strategy, setStrategy] = useState<OcrStrategy>("fallback");
  const [error, setError] = useState<unknown>(null);
  const [status, setStatus] = useState<Status>();
  const [busy, setBusy] = useState<"save" | "test" | "delete" | "clear" | null>(null);
  const info = ocrProviderInfo[provider];
  const existing = rows.find(row => row.id === provider);

  useEffect(() => {
    let active = true;
    void personalDb.ocr.toArray().then(value => {
      if (!active) return;
      setRows(value);
      const initial = value.find(row => row.enabled);
      if (!initial) return;
      setProvider(initial.id);
      setEnabled(true);
      setEndpoint(initial.endpoint ?? "");
      setStrategy(initial.strategy ?? "fallback");
    }).catch(() => {
      if (active) setError(new ApiError(503, "local_storage_failed"));
    });
    return () => { active = false; };
  }, []);

  function selectProvider(next: DedicatedOcrProvider) {
    const row = rows.find(item => item.id === next);
    setProvider(next);
    setEnabled(row ? row.enabled : true);
    setEndpoint(row?.endpoint ?? "");
    setStrategy(row?.strategy ?? "fallback");
    setKey("");
    setError(null);
    setStatus(undefined);
  }

  async function refreshRows() {
    const next = await personalDb.ocr.toArray();
    setRows(next);
    return next;
  }

  async function persistCurrent(activate: boolean): Promise<LocalOcrService> {
    const rawEndpoint = endpoint.trim();
    let savedEndpoint: string | undefined;
    if (info.needsEndpoint) {
      if (rawEndpoint) {
        try { savedEndpoint = localEndpointForProvider(provider, rawEndpoint); }
        catch { throw new ApiError(400, "ocr_endpoint_invalid"); }
      }
      if (activate && !savedEndpoint) throw new ApiError(400, "ocr_endpoint_missing");
    }
    const enteredKey = key.trim();
    const effectiveKey = enteredKey || existing?.key?.trim() || "";
    if (info.needsKey && activate && !effectiveKey) throw new ApiError(400, "ocr_key_missing");
    const unchanged = Boolean(existing)
      && existing?.enabled === activate
      && (existing?.endpoint ?? "") === (savedEndpoint ?? "")
      && (existing?.strategy ?? "fallback") === strategy
      && (!enteredKey || enteredKey === existing?.key);
    const record: LocalOcrService = {
      id: provider,
      enabled: activate,
      strategy,
      ...(savedEndpoint ? { endpoint: savedEndpoint } : {}),
      ...(effectiveKey ? { key: effectiveKey } : {}),
      ...(unchanged && existing?.lastTestAt !== undefined ? { lastTestAt: existing.lastTestAt } : {}),
      ...(unchanged && existing?.lastTestOk !== undefined ? { lastTestOk: existing.lastTestOk } : {}),
    };
    await personalDb.transaction("rw", personalDb.ocr, async () => {
      if (activate) {
        const all = await personalDb.ocr.toArray();
        for (const row of all) {
          if (row.id !== provider && row.enabled) await personalDb.ocr.put({ ...row, enabled: false });
        }
      }
      await personalDb.ocr.put(record);
    });
    await refreshRows();
    setKey("");
    return record;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("save");
    setError(null);
    setStatus(undefined);
    try {
      await persistCurrent(enabled);
      setStatus({ kind: "saved", enabled });
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(null);
    }
  }

  async function testConnection() {
    setBusy("test");
    setError(null);
    setStatus(undefined);
    let saved: LocalOcrService | undefined;
    try {
      saved = await persistCurrent(enabled);
      const paragraphs = await testLocalDedicated(provider, { pageNumber: 1, dataUrl: testImage() }, AbortSignal.timeout(20_000));
      const characters = paragraphs.reduce((total, item) => total + [...item.text].length, 0);
      await personalDb.ocr.put({ ...saved, lastTestAt: Date.now(), lastTestOk: true });
      await refreshRows();
      setStatus({ kind: "test-ok", characters });
    } catch (failure) {
      if (saved) {
        await personalDb.ocr.put({ ...saved, lastTestAt: Date.now(), lastTestOk: false }).catch(() => {});
        await refreshRows().catch(() => {});
      }
      setError(failure);
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: DedicatedOcrProvider) {
    if (!window.confirm(l("删除此浏览器中保存的 OCR 服务配置？", "Delete this saved OCR service configuration from this browser?"))) return;
    setBusy("delete");
    setError(null);
    setStatus(undefined);
    try {
      await personalDb.ocr.delete(id);
      await refreshRows();
      if (provider === id) {
        setEnabled(true);
        setEndpoint("");
        setKey("");
        setStrategy("fallback");
      }
      setStatus({ kind: "removed" });
    } catch (failure) {
      setError(failure instanceof ApiError ? failure : new ApiError(503, "local_storage_failed"));
    } finally {
      setBusy(null);
    }
  }

  async function clearKey() {
    const row = rows.find(item => item.id === provider);
    if (!row?.key) return;
    if (!window.confirm(l("清除保存在此浏览器的 API Key？", "Clear the API key saved in this browser?"))) return;
    setBusy("clear");
    setError(null);
    setStatus(undefined);
    try {
      const next = { ...row };
      delete next.key;
      await personalDb.ocr.put(next);
      await refreshRows();
      setKey("");
      setStatus({ kind: "key-cleared" });
    } catch (failure) {
      setError(failure instanceof ApiError ? failure : new ApiError(503, "local_storage_failed"));
    } finally {
      setBusy(null);
    }
  }

  const configuredRows = dedicatedOcrProviders.flatMap(id => {
    const row = rows.find(item => item.id === id);
    return row ? [{ row, info: ocrProviderInfo[id] }] : [];
  });

  return <section className="surface settings-card form-stack">
    <div>
      <h3>{l("全站 OCR 服务", "Site-wide OCR service")}</h3>
      <p className="muted">{l(
        "这里只配置一个第三方 OCR 服务。保存并启用后，图片识别、PDF 扫描页以及其他需要 OCR 的功能都会统一调用它；未配置时改用带视觉能力的 AI 模型。",
        "Configure one third-party OCR service here. Once saved and enabled, image OCR, scanned PDF pages and any other OCR feature use it everywhere; when none is configured, TransStack uses an available vision-capable AI model instead.",
      )}</p>
      <p className="muted">{l(
        "Local 版由当前浏览器直连服务商，配置和 API Key 只保存在本浏览器的本地数据库，不上传译桌服务器，也不进入个人资料导出。服务商必须允许当前页面跨域访问（CORS）；PaddleOCR 可自行部署并配置 CORS。",
        "In Local edition your browser connects directly to the provider. Configuration and API keys stay in this browser's local database, are never uploaded to TransStack or included in personal data exports. The provider must allow CORS from this page; a self-hosted PaddleOCR service can enable CORS itself.",
      )}</p>
    </div>
    {configuredRows.length > 0 && <div className="form-stack">
      {configuredRows.map(({ row }) => <div className="control-row" key={row.id}>
        <strong>{providerDisplayName(row.id, zh)}</strong>
        <span className="muted">{row.enabled ? l("当前全站 OCR", "Current site-wide OCR") : l("已保存 · 未启用", "Saved · not active")} · {row.key
          ? l("已保存 API Key", "API key saved") : l("未保存 API Key", "No API key saved")}
          {row.lastTestAt ? ` · ${l("最近测试", "Last test")} ${new Date(row.lastTestAt).toLocaleString()} · ${row.lastTestOk ? l("成功", "passed") : l("失败", "failed")}` : ""}</span>
        <button type="button" disabled={busy !== null} onClick={() => selectProvider(row.id)}>{l("编辑", "Edit")}</button>
        <button type="button" disabled={busy !== null} onClick={() => void remove(row.id)}>{l("删除", "Delete")}</button>
      </div>)}
    </div>}
    <form className="form-stack" onSubmit={save} autoComplete="off">
      <label>{l("OCR 服务商", "OCR provider")}<select value={provider} disabled={busy !== null}
        onChange={event => selectProvider(event.target.value as DedicatedOcrProvider)}>
        {dedicatedOcrProviders.map(id => {
          const row = rows.find(item => item.id === id);
          return <option key={id} value={id}>{providerDisplayName(id, zh)}{row?.enabled ? l("（当前）", " (current)") : row ? l("（已保存）", " (saved)") : ""}</option>;
        })}
      </select></label>
      <p className="muted">{zh ? info.zhDescription : info.enDescription}</p>
      <label className="check"><input type="checkbox" checked={enabled} disabled={busy !== null}
        onChange={event => setEnabled(event.target.checked)} />{l("启用并设为全站当前 OCR", "Enable and use as site-wide OCR")}</label>
      {info.needsEndpoint && <label>{zh ? info.endpointLabelZh : info.endpointLabelEn}
        <input type="url" maxLength={1000} value={endpoint} disabled={busy !== null}
          onChange={event => setEndpoint(event.target.value)} placeholder={info.endpointPlaceholder} /></label>}
      {(info.needsKey || info.optionalKey) && <label>{zh ? info.keyLabelZh : info.keyLabelEn}{info.needsKey ? "" : l("（可选）", " (optional)")}
        <input type="password" maxLength={4096} autoComplete="off" value={key} disabled={busy !== null}
          onChange={event => setKey(event.target.value)}
          placeholder={existing?.key ? l("已保存，留空保持不变", "Saved — leave blank to keep")
            : info.needsKey ? l("填写 API Key", "Enter API key") : l("可选", "Optional")} /></label>}
      <label>{l("识别策略", "OCR strategy")}<select value={strategy} disabled={busy !== null}
        onChange={event => setStrategy(event.target.value as OcrStrategy)}>
        <option value="api_only">{l("仅 OCR API", "OCR API only")}</option>
        <option value="fallback">{l("OCR API 优先，AI 失败兜底", "OCR API first, AI fallback")}</option>
        <option value="collab">{l("OCR API + AI 双识别复核", "OCR API + AI two-pass check")}</option>
      </select></label>
      <p className="muted">{l(
        "AI 兜底和复核使用「设置 → 翻译偏好」中带视觉能力的直连模型。没有可用的视觉模型时，策略会自动只调用 OCR API；OCR API 失败且未启用 AI 兜底时会直接报错，不会悄悄改用本机离线 OCR。",
        "AI fallback and cross-check use a vision-capable direct model from Settings → Translation preferences. Without an available vision model, only the OCR API runs; if it fails without AI fallback enabled, TransStack reports the error instead of silently switching to local offline OCR.",
      )}</p>
      {error != null && <p role="alert" className="notice error">{humanError(error, zh)}</p>}
      {status?.kind === "saved" && <p role="status" className="notice">{status.enabled
        ? l("配置已保存到当前浏览器，并设为全站 OCR。", "Saved in this browser and enabled for all OCR features.")
        : l("配置已保存到当前浏览器，但未启用。", "Saved in this browser, but not enabled.")}</p>}
      {status?.kind === "test-ok" && <p role="status" className="notice">{l(`连接成功，识别到 ${status.characters} 个字符；结果已保存在此浏览器。`,
        `Connection succeeded with ${status.characters} recognized characters; the result is saved in this browser.`)}</p>}
      {status?.kind === "removed" && <p role="status" className="notice">{l("配置已删除。", "Configuration deleted.")}</p>}
      {status?.kind === "key-cleared" && <p role="status" className="notice">{l("已清除保存的 API Key。", "Saved API key cleared.")}</p>}
      <p className="muted">{l("“测试连接”会先保存当前表单，再发送一张内置合成测试图，可能消耗一次服务商调用额度。",
        "Testing connection first saves the current form, then sends a built-in synthetic image and may consume one provider call.")}</p>
      <div className="control-row">
        <button className="primary" type="submit" disabled={busy !== null}>{l(busy === "save" ? "保存中…" : "保存配置", busy === "save" ? "Saving…" : "Save configuration")}</button>
        <button type="button" disabled={busy !== null} onClick={() => void testConnection()}>{l(busy === "test" ? "测试中…" : "测试连接", busy === "test" ? "Testing…" : "Test connection")}</button>
        {existing?.key && <button type="button" disabled={busy !== null} onClick={() => void clearKey()}>{l("清除已保存密钥", "Clear saved key")}</button>}
      </div>
    </form>
  </section>;
}
