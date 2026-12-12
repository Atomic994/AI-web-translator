import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Monitor, Puzzle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSession } from "@/features/auth/session";
import { api, humanError } from "@/lib/api";

type Devices = { enabled: boolean; devices: { id: string; createdAt: number; expiresAt: number }[] };
const endpoint = "/extension-devices";

function pairingId(hash: string) {
  return /^#pair=([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})$/i.exec(hash)?.[1];
}

export default function ExtensionPage() {
  const { i18n } = useTranslation();
  const { hash } = useLocation();
  const { user } = useSession();
  const chinese = i18n.language?.startsWith("zh") ?? false;
  const l = (zh: string, en: string) => chinese ? zh : en;
  const pair = pairingId(hash);
  const [devices, setDevices] = useState<Devices>();
  const [approval, setApproval] = useState<{ id: string; expiresAt: number }>();
  const [approved, setApproved] = useState<string>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const fail = (cause: unknown) => { if (!controller.signal.aborted) setError(humanError(cause, chinese)); };
    api<Devices>(endpoint, options).then(data => { if (!controller.signal.aborted) setDevices(data); }).catch(fail);
    if (pair && approved !== pair) {
      api<{ expiresAt: number }>(`${endpoint}/pairings/${pair}`, options)
        .then(data => { if (!controller.signal.aborted) setApproval({ ...data, id: pair }); }).catch(fail);
    }
    return () => controller.abort();
  }, [approved, attempt, chinese, pair]);

  async function change(path: string, method: "POST" | "DELETE") {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(`${endpoint}/${path}`, { method });
      if (method === "POST") setApproved(pair);
      retry(value => value + 1);
    } catch (failure) { setError(humanError(failure, chinese)); }
    finally { setBusy(false); }
  }

  const date = (time: number) => new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" }).format(time);
  return <section className="page-stack narrow">
    <h1>{l("译桌网页翻译", "TransStack Web Translation")}</h1>
    <p className="muted">{l("扩展在当前网页显示所选文字或正文的译文。安装后，在扩展设置中填写本站地址并发起配对。",
      "The extension displays translations of selected text or article paragraphs on the current page. After installing it, enter this site's address in the extension and start pairing.")}</p>
    <p><code>{window.location.origin}</code></p>
    {error && <p className="notice error" role="alert">{error}</p>}
    {!devices && !error && <p role="status">{l("正在读取设备…", "Loading devices…")}</p>}
    {devices && !devices.enabled && <p className="notice" role="status">{l("本站已停用浏览器扩展。", "This site's browser extension is disabled.")}</p>}
    {pair && approved === pair && <p className="notice" role="status">{l("已授权。回到扩展设置，完成配对。", "Approved. Return to the extension settings to finish pairing.")}</p>}
    {pair && approved !== pair && approval?.id === pair && devices?.enabled && <div className="surface settings-card form-stack">
      <h2><Puzzle size={17} aria-hidden="true" /> {l("确认授权", "Approve pairing")}</h2>
      <p>{l("确认这组编号与你刚刚打开的扩展一致。扩展将以当前账号使用站点提供的公共模型。",
        "Check that this code matches the extension you opened. The extension can use the site's public models with your current account.")}</p>
      <p><strong>{pair.slice(0, 8).toUpperCase()}</strong> · {user.username} · {date(approval.expiresAt)}</p>
      <div className="control-row">
        <button type="button" className="primary" disabled={busy} onClick={() => void change(`pairings/${pair}`, "POST")}>
          {l("授权配对", "Approve extension")}
        </button>
        <Link to="/extensions">{l("取消", "Cancel")}</Link>
      </div>
    </div>}
    <div className="surface settings-card form-stack">
      <h2><Monitor size={17} aria-hidden="true" /> {l("已配对设备", "Paired devices")}</h2>
      {devices?.devices.length === 0 && <p className="muted">{l("当前账号还没有配对设备。", "This account has no paired devices.")}</p>}
      {devices?.devices.map(device => <div className="control-row" key={device.id}>
        <strong>{device.id.slice(0, 8).toUpperCase()}</strong>
        <span className="muted">{l("到期", "Expires")} · {date(device.expiresAt)}</span>
        <button type="button" disabled={busy} onClick={() => void change(device.id, "DELETE")}>{l("撤销", "Revoke")}</button>
      </div>)}
      <button type="button" className="self-start" disabled={busy} onClick={() => { setError(""); retry(value => value + 1); }}>{l("刷新设备", "Refresh devices")}</button>
    </div>
    <p className="muted">{l("扩展仅在你主动翻译时把相关文字发送到本站，本站将文字交给所选模型。扩展翻译不会写入云端历史。",
      "The extension sends text to this site only when you request a translation. The site passes the text to the selected model. Extension translations are excluded from cloud history.")}</p>
  </section>;
}
