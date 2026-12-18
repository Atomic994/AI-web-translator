import { Fragment, useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Pencil, Plus } from "lucide-react";
import { HelpHint } from "@/components/common/HelpHint";
import SettingsEditor from "@/components/common/SettingsEditor";
import { isChineseUi, label } from "@/i18n/ui";
import { api, humanError } from "@/lib/api";

type BuiltinOrigin = { id: string; origin: string; label: string; enabled: boolean; builtin: true };
type CustomOrigin = {
  id: string;
  origin: string;
  enabled: boolean;
  builtin: false;
  created_at: number;
  updated_at: number;
};
type Payload = { builtins: BuiltinOrigin[]; custom: CustomOrigin[] };
type Draft = { id?: string; origin: string; enabled: boolean };
type Translate = (zh: string, en: string) => string;

function builtinLabel(item: BuiltinOrigin, l: Translate) {
  switch (item.origin) {
    case "https://aip.baidubce.com": return l("百度 OCR", "Baidu OCR");
    case "https://ocr.tencentcloudapi.com": return l("腾讯云 OCR", "Tencent Cloud OCR");
    case "https://ocr-api.cn-hangzhou.aliyuncs.com": return l("阿里云 OCR", "Alibaba Cloud OCR");
    default: return item.label;
  }
}

function OriginEditor({ row, l, busy, onSave, onCancel }: {
  row: Draft;
  l: Translate;
  busy: boolean;
  onSave: (value: { origin: string; enabled: boolean }) => void;
  onCancel: () => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    onSave({ origin: String(values.get("origin") ?? ""), enabled: values.get("enabled") !== null });
  }
  const editing = Boolean(row.id);
  return <SettingsEditor
    embedded
    titleId="trusted-origin-editor-title"
    title={editing ? l("编辑可信域名", "Edit trusted origin") : l("新增可信域名", "Add trusted origin")}
    icon={editing ? Pencil : Plus}
    busy={busy}
    saveLabel={l("保存", "Save")}
    savingLabel={l("保存中…", "Saving…")}
    cancelLabel={l("取消", "Cancel")}
    onCancel={onCancel}
    onSubmit={submit}
  >
    <div className="settings-editor-grid">
      <label className="settings-editor-wide">{l("可信域名（HTTPS Origin）", "Trusted origin (HTTPS)")}
        <input name="origin" type="text" inputMode="url" dir="ltr" autoCapitalize="none" spellCheck={false}
          placeholder="https://gateway.example.com" maxLength={400} required defaultValue={row.origin} />
      </label>
    </div>
    <div className="settings-editor-check-grid">
      <label className="check"><input name="enabled" type="checkbox" defaultChecked={row.enabled} />{l("启用", "Enabled")}</label>
    </div>
  </SettingsEditor>;
}

export default function TrustedOriginsPanel() {
  const { i18n } = useTranslation();
  const chinese = isChineseUi(i18n.language);
  const l: Translate = label;
  const [data, setData] = useState<Payload>({ builtins: [], custom: [] });
  const [editing, setEditing] = useState<Draft>();
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    api<Payload>("/admin/trusted-origins", { signal: request.signal }).then(payload => {
      if (!request.signal.aborted) {
        setData(payload);
        setFailed(false);
      }
    }).catch(error => {
      if (!request.signal.aborted) {
        setFailed(true);
        setNotice(humanError(error, chinese));
      }
    });
    return () => request.abort();
  }, [version, chinese]);

  async function perform(task: () => Promise<unknown>, success?: string) {
    setBusy(true);
    setNotice("");
    setFailed(false);
    try {
      await task();
      setVersion(value => value + 1);
      setNotice(success ?? l("操作完成", "Done"));
    } catch (error) {
      setFailed(true);
      setNotice(humanError(error, chinese));
    } finally {
      setBusy(false);
    }
  }

  const editingId = editing?.id;
  const newOpen = Boolean(editing) && !editingId;

  return <section className="surface settings-card form-stack" aria-labelledby="trusted-origins-heading">
    <div className="heading-with-help">
      <h2 id="trusted-origins-heading">{l("可信域名", "Trusted origins")}</h2>
      <HelpHint
        label={l("查看可信域名说明", "About trusted origins")}
        summary={l("管理 Worker 可访问的自定义 HTTPS 域名。", "Manage custom HTTPS origins the Worker can reach.")}>
        <p>{l("新增、修改或停用后，下一次请求立即生效，无需重新部署 Worker 或重启服务。内置 AI/OCR 官方域名始终可用，不能编辑或删除。",
          "Changes apply on the next request without redeploying the Worker or restarting the service. Built-in AI/OCR official origins are always available and cannot be edited or deleted.")}</p>
        <p>{l("只接受公网 HTTPS origin（协议 + 域名），不支持 IP、端口、通配符、查询参数或本地地址。环境变量 UPSTREAM_ORIGINS 仍可作为部署级补充。",
          "Only public HTTPS origins (scheme and host) are accepted; IP addresses, ports, wildcards, query parameters and local hosts are rejected. UPSTREAM_ORIGINS remains available as a deployment-level fallback.")}</p>
        <p>{l("此列表用于 Cloudflare Workers 出站校验。Node 版默认允许公网 HTTPS，私网或 HTTP 地址仍由 ALLOWED_PRIVATE_UPSTREAMS 控制。",
          "This list controls Cloudflare Worker egress. Node allows public HTTPS by default; private or HTTP addresses still require ALLOWED_PRIVATE_UPSTREAMS.")}</p>
      </HelpHint>
    </div>
    {notice && <p className={failed ? "notice error" : "notice"} role={failed ? "alert" : "status"}>{notice}</p>}
    {!newOpen && <div className="control-row">
      <button className="primary" disabled={busy} onClick={() => setEditing({ origin: "", enabled: true })}>
        {l("新增可信域名", "Add trusted origin")}
      </button>
    </div>}
    {newOpen && editing && <OriginEditor key="new" row={editing} l={l} busy={busy}
      onCancel={() => setEditing(undefined)}
      onSave={value => void perform(async () => {
        await api("/admin/trusted-origins", { method: "POST", body: value });
        setEditing(undefined);
      })} />}
    <div className="trusted-origin-section">
      <div className="trusted-origin-section-head">
        <h3>{l("自定义域名", "Custom origins")}</h3>
        <span className="muted">{data.custom.length}</span>
      </div>
      {data.custom.length === 0 ? <p className="muted">{l("暂无自定义可信域名。", "No custom trusted origins yet.")}</p>
        : data.custom.map(item => {
          const selected = editingId === item.id;
          return <Fragment key={item.id}>
            <article className={selected ? "surface admin-record is-editing" : "surface admin-record"}>
              <div>
                <strong dir="ltr"><code>{item.origin}</code></strong>
                <p className="muted">{item.enabled ? l("已启用", "Enabled") : l("已停用", "Disabled")}</p>
              </div>
              <div className="control-row record-actions">
                <button disabled={busy} aria-expanded={selected} onClick={() => setEditing(selected ? undefined
                  : { id: item.id, origin: item.origin, enabled: item.enabled })}>{l("编辑", "Edit")}</button>
                <button disabled={busy} onClick={() => void perform(() => api("/admin/trusted-origins/" + item.id, {
                  method: "PATCH", body: { enabled: !item.enabled },
                }))}>{item.enabled ? l("停用", "Disable") : l("启用", "Enable")}</button>
                <button className="danger" disabled={busy} onClick={() => {
                  if (window.confirm(l("删除此可信域名？删除后，后续请求将不再允许访问该域名。",
                    "Delete this trusted origin? Future requests to this domain will be denied."))) {
                    void perform(async () => {
                      await api("/admin/trusted-origins/" + item.id, { method: "DELETE" });
                      if (selected) setEditing(undefined);
                    });
                  }
                }}>{l("删除", "Delete")}</button>
              </div>
            </article>
            {selected && editing && <OriginEditor key={item.id} row={editing} l={l} busy={busy}
              onCancel={() => setEditing(undefined)}
              onSave={value => void perform(async () => {
                await api("/admin/trusted-origins/" + item.id, { method: "PATCH", body: value });
                setEditing(undefined);
              })} />}
          </Fragment>;
        })}
    </div>
    <div className="trusted-origin-section">
      <div className="trusted-origin-section-head">
        <h3>{l("内置域名", "Built-in origins")}</h3>
        <span className="status-chip">{l("只读", "Read-only")}</span>
      </div>
      <div className="trusted-origin-grid">
        {data.builtins.map(item => <div className="trusted-origin-item" key={item.origin}>
          <div><strong>{builtinLabel(item, l)}</strong><code dir="ltr">{item.origin}</code></div>
          <span className="status-chip">{l("内置", "Built-in")}</span>
        </div>)}
      </div>
    </div>
  </section>;
}
