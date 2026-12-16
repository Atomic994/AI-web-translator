import { useEffect, useRef, useState, type FormEvent } from "react";
import { Activity, BookOpen, ChevronRight, Cpu, KeyRound, Package, ScrollText, Settings, Shield, Users } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import SettingsLayout from "@/components/common/SettingsLayout";
import LoginBackgroundSettingsPanel from "./LoginBackgroundSettings";
import AdminOcrSettings from "./AdminOcrSettings";
import { useSession } from "@/features/auth/session";
import { api, humanError } from "@/lib/api";
import { domainName } from "@/lib/domainName";
import { LANGUAGES } from "@/constants/languages";
import { protocols } from "../../../shared/contracts";
import { brand } from "../../../shared/brand";

type Row = Record<string, string | number | boolean | null>;
type Label = (zh: string, en: string) => string;
type Field = { key: string; label: string; kind: "text" | "number" | "check" | "password" | "area" | "select"; value?: Row[string]; options?: [string, string][] };
const tabs = ["usage", "users", "invites", "providers", "models", "domains", "settings", "audit"] as const;
type Tab = typeof tabs[number];
const tabIcons = [Activity, Users, KeyRound, Package, Cpu, BookOpen, Settings, ScrollText];
const siteGroups = {
  site: ["name", "registration", "history", "autoTranslate", "extensionEnabled"],
  defaults: ["defaultModel", "sourceLanguage", "targetLanguage"],
  usage: ["requestLimit", "charLimit", "concurrentLimit", "maxInput", "globalRequests", "globalChars", "globalConcurrent"],
  retention: ["retentionDays", "firstTimeout"],
  session: ["absoluteHours", "idleHours"],
  background: [],
  ocr: [],
};
type SiteGroup = keyof typeof siteGroups;
const records = ["users", "invites", "providers", "models", "domains", "audit"];
const canCreate = ["invites", "providers", "models", "domains"];
const editable = ["users", "providers", "models", "domains"];
const time = (value: Row[string]) => typeof value === "number" ? new Date(value).toLocaleString() : "—";
const options = (rows: Row[], key: string): [string, string][] => rows.map(row => [String(row.id), String(row[key])]);

function fields(tab: Tab, row: Row, l: Label, providers: Row[], models: Row[]): Field[] {
  const f = (key: string, label: string, value?: Row[string], kind: Field["kind"] = "text", options?: Field["options"]): Field =>
    ({ key, label, value: value ?? row[key], kind, options });
  const n = (key: string, label: string, value?: Row[string]) => f(key, label, value, "number");
  const b = (key: string, label: string, value?: Row[string]) => f(key, label, value, "check");
  const s = (key: string, label: string, value: Row[string], items: [string, string][]) => f(key, label, value, "select", items);
  switch (tab) {
    case "users": return [
      s("role", l("角色", "Role"), row.role, [["user", l("普通用户", "User")], ["admin", l("管理员", "Administrator")]]),
      b("confirmRole", l("确认变更角色", "Confirm role change")), b("enabled", l("启用", "Enabled")),
      n("requestLimit", l("日次数（空白继承）", "Daily requests (blank inherits)"), row.request_limit),
      n("charLimit", l("日字符（空白继承）", "Daily characters (blank inherits)"), row.char_limit),
      n("concurrentLimit", l("并发（空白继承）", "Concurrency (blank inherits)"), row.concurrent_limit),
    ];
    case "invites": return [n("maxUses", l("每码次数", "Uses per code"), 1), n("days", l("有效天数", "Valid days"), 7),
      n("count", l("生成数量", "Quantity"), 1), f("note", l("备注", "Note"))];
    case "providers": return [
      f("name", l("名称", "Name")), s("protocol", l("协议", "Protocol"), row.protocol ?? protocols[0], protocols.map(item => [item, item])),
      f("baseUrl", l("API 基址", "API base URL"), row.base_url),
      f("key", row.has_key ? l("新密钥（留空保持）", "New key (blank keeps existing)") : l("密钥", "API key"), "", "password"),
      ...(row.id ? [b("clearKey", l("清除密钥", "Clear stored key"))] : []),
      n("timeoutMs", l("超时（毫秒）", "Timeout (ms)"), row.timeout_ms ?? 180_000), b("enabled", l("启用", "Enabled"), row.enabled ?? true),
    ];
    case "models": {
      const caps = JSON.parse(String(row.capabilities ?? "{}"));
      return [
        s("providerId", l("供应商", "Provider"), row.provider_id ?? providers[0]?.id, options(providers, "name")),
        f("upstreamModel", l("上游模型 ID", "Upstream model ID"), row.upstream_model),
        f("displayName", l("显示名称", "Display name"), row.display_name),
        n("order", l("排序", "Order"), row.sort_order ?? 0), n("maxInput", l("输入字符上限", "Max input characters"), row.max_input ?? 10_000),
        n("maxOutput", l("输出 token 上限", "Max output tokens"), row.max_output ?? 4096),
        b("enabled", l("启用", "Enabled"), row.enabled ?? true), b("public", l("向登录用户开放", "Public to signed-in users"), row.is_public ?? true),
        b("streaming", l("流式", "Streaming"), caps.streaming ?? true), b("systemInstruction", l("系统指令", "System instruction"), caps.systemInstruction ?? true),
        b("supportsUsage", l("返回用量", "Usage reporting"), caps.supportsUsage ?? true),
        b("vision", l("视觉能力", "Vision"), caps.vision ?? false), b("reasoningControl", l("推理控制", "Reasoning control"), caps.reasoningControl ?? false),
        s("completionTokenField", l("Chat Completions 输出上限字段", "Chat Completions output limit field"),
          caps.completionTokenField ?? "auto", [["auto", l("按网关默认", "Gateway default")], ["max_tokens", "max_tokens"], ["max_completion_tokens", "max_completion_tokens"]]),
      ];
    }
    case "domains": return [f("name", l("名称", "Name")), f("instruction", l("专业指令", "Domain instructions"), row.instruction, "area")];
    case "settings": {
      const langs: [string, string][] = LANGUAGES.map(item => [item.code, item.nativeName]);
      return [
        f("name", l("站点名称", "Site name")), b("registration", l("允许邀请码注册", "Allow invited registration")),
        b("history", l("允许历史", "Allow history")), b("autoTranslate", l("允许自动翻译", "Allow automatic translation")),
        b("extensionEnabled", l("允许浏览器扩展连接和翻译", "Allow browser extension pairing and translation")),
        s("defaultModel", l("默认模型", "Default model"), row.defaultModel, [["", l("第一个可用模型", "First available model")], ...options(models, "display_name")]),
        s("sourceLanguage", l("默认源语言", "Default source"), row.sourceLanguage, [["auto", l("自动检测", "Detect language")], ...langs]),
        s("targetLanguage", l("默认目标语言", "Default target"), row.targetLanguage, langs),
        n("requestLimit", l("每人日次数", "Daily requests per user")), n("charLimit", l("每人日字符", "Daily characters per user")),
        n("concurrentLimit", l("每人并发", "Concurrency per user")), n("maxInput", l("单次输入字符", "Max input characters")),
        n("globalRequests", l("全站日次数", "Site daily requests")), n("globalChars", l("全站日字符", "Site daily characters")),
        n("globalConcurrent", l("全站并发", "Site concurrency")), n("retentionDays", l("历史保留天数", "History retention days")),
        n("firstTimeout", l("首字符超时（毫秒）", "First output timeout (ms)")),
        n("absoluteHours", l("会话绝对时长（小时）", "Session lifetime (hours)")), n("idleHours", l("会话空闲时长（小时）", "Session idle (hours)")),
      ];
    }
    default: return [];
  }
}

function inputValue(kind: Field["kind"], value: FormDataEntryValue | null) {
  if (kind === "check") return value !== null;
  if (kind === "number") return value ? Number(value) : null;
  return String(value ?? "");
}
function readFields(config: Field[], form: HTMLFormElement) {
  const values = new FormData(form);
  return Object.fromEntries(config.map(({ key, kind }) => [key, inputValue(kind, values.get(key))]));
}
function SelectInput({ field }: { field: Field }) {
  const [value, setValue] = useState(String(field.value ?? ""));
  return <select name={field.key} value={value} onChange={event => setValue(event.target.value)}>
    {value && !field.options?.some(([id]) => id === value) && <option value={value}>{value}</option>}
    {field.options?.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select>;
}
function Inputs({ config }: { config: Field[] }) {
  return <>{config.map(field => {
    const { key, label, kind, value } = field;
    if (kind === "check") return <label className="check" key={key}><input name={key} type="checkbox" defaultChecked={!!value} />{label}</label>;
    return <label key={key}>{label}{kind === "select" ? <SelectInput field={field} />
      : kind === "area" ? <textarea name={key} rows={3} defaultValue={String(value ?? "")} />
      : <input name={key} type={kind} defaultValue={String(value ?? "")} autoComplete={kind === "password" ? "new-password" : undefined} />}</label>;
  })}</>;
}
function Editor({ config, save, cancel, busy, l }: { config: Field[]; save: (values: Row) => void; cancel?: () => void; busy: boolean; l: Label }) {
  return <form className="surface settings-card admin-form" onSubmit={event => { event.preventDefault(); save(readFields(config, event.currentTarget)); }}>
    <Inputs config={config} />
    {cancel && <button type="button" onClick={cancel}>{l("取消", "Cancel")}</button>}
    <button className="primary" disabled={busy}>{l("保存", "Save")}</button>
  </form>;
}

function SiteSettings({ config, section, onSelect, save, busy }: { config: Field[]; section?: SiteGroup; onSelect: (section: SiteGroup) => void;
  save: (values: Row) => Promise<boolean>; busy: boolean }) {
  const { i18n, t } = useTranslation();
  const zh = i18n.language?.startsWith("zh") ?? false;
  const [dirty, setDirty] = useState(false);
  const [revision, setRevision] = useState(0);
  const current = section ?? "site";
  const previousSection = useRef(section);
  const categories = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = previousSection.current;
    previousSection.current = section;
    if (!section && previous && window.matchMedia("(max-width: 767px)").matches) {
      const frame = requestAnimationFrame(() => categories.current?.querySelector<HTMLButtonElement>(`[value="${previous}"]`)?.focus());
      return () => cancelAnimationFrame(frame);
    }
  }, [section]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await save(readFields(config, event.currentTarget))) { setDirty(false); setRevision(value => value + 1); }
  }
  return <div className="site-settings" data-site-detail={!!section}>
    <nav className="site-settings-nav" aria-label={t("v3.admin.groups.settings")} ref={categories}>
      {(Object.keys(siteGroups) as SiteGroup[]).map(id => <button type="button" key={id} value={id} aria-current={current === id ? "page" : undefined}
        disabled={busy} onClick={() => onSelect(id)}>{id === "ocr" ? (zh ? "OCR 服务" : "OCR services") : t(`v3.admin.site.${id}`)}<ChevronRight className="category-arrow directional" size={16} /></button>)}
    </nav>
    <div className="site-settings-content">
      <form key={revision} hidden={current === "background" || current === "ocr"} className="form-stack" onChange={() => setDirty(true)} onSubmit={submit}>
        {(Object.keys(siteGroups) as SiteGroup[]).filter(id => !["background", "ocr"].includes(id)).map(id => <fieldset key={id} hidden={id !== current}
          className="surface settings-card admin-form" disabled={busy}>
          <legend>{t(`v3.admin.site.${id}`)}</legend>
          <Inputs config={config.filter(field => (siteGroups[id] as readonly string[]).includes(field.key))} />
          {id === "site" && <button type="button" onClick={event => {
            const name = event.currentTarget.form?.elements.namedItem("name");
            if (name instanceof HTMLInputElement) { name.value = brand.chinese; setDirty(true); }
          }}>{t("v3.workbench.restoreSiteName")}</button>}
        </fieldset>)}
        <div className="control-row settings-save-line">
          <button className="primary" type="submit" disabled={busy || !dirty}>{t(busy ? "v3.settings.saving" : "v3.admin.save")}</button>
          {dirty && <p className="muted" role="status">{t("v3.admin.unsaved")}</p>}
        </div>
      </form>
      {current === "background" && <LoginBackgroundSettingsPanel />}
      {current === "ocr" && <AdminOcrSettings showHeading={false} />}
    </div>
  </div>;
}

export default function AdminPage() {
  const { i18n, t } = useTranslation();
  const { reloadSite } = useSession();
  const chinese = i18n.language?.startsWith("zh") ?? false;
  const l: Label = (zh, en) => chinese ? zh : en;
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab") as Tab | null;
  const detail = requested !== null && tabs.includes(requested);
  const tab = detail ? requested : "usage";
  const sectionParam = params.get("section");
  const section = sectionParam && Object.hasOwn(siteGroups, sectionParam) ? sectionParam as SiteGroup : undefined;
  const navigation = tabs.map((id, index) => ({ id, name: t(`v3.admin.groups.${id}`), icon: tabIcons[index] }));
  const [rows, setRows] = useState<Row[]>([]);
  const [summary, setSummary] = useState<Record<string, Row>>({});
  const [settings, setSettings] = useState<Row>();
  const [vendors, setVendors] = useState<Row[]>([]);
  const [models, setModels] = useState<Row[]>([]);
  const [editing, setEditing] = useState<{ tab: Tab; row: Row }>();
  const edit = editing?.tab === tab ? editing.row : undefined;
  function setEdit(row?: Row, target = tab) { setEditing(row ? { tab: target, row } : undefined); }
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [note, setNote] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[]>([]);
  const [discovery, setDiscovery] = useState<{ provider: string; models: string[] }>();
  const [redeemed, setRedeemed] = useState<Row[]>([]);
  useEffect(() => {
    const request = new AbortController();
    const opts = { signal: request.signal };
    const fail = (error: unknown) => { if (!request.signal.aborted) { setFailed(true); setNote(humanError(error, chinese)); } };
    const path = "/admin/" + tab + "?" + new URLSearchParams({ q: query, status: query, offset: String(offset) });
    if (tab === "usage") api<Record<string, Row>>(path, opts).then(setSummary).catch(fail);
    else if (tab === "settings") api<Row>(path, opts).then(setSettings).catch(fail);
    else api<Row[]>(path, opts).then(setRows).catch(fail);
    if (tab === "settings") api<Row[]>("/admin/models", opts).then(setModels).catch(fail);
    if (tab === "models") api<Row[]>("/admin/providers", opts).then(setVendors).catch(fail);
    return () => request.abort();
  }, [tab, offset, query, revision, chinese]);

  function select(value?: Tab, group?: SiteGroup) {
    setParams(value ? { tab: value, ...(group ? { section: group } : {}) } : {});
    setEdit(undefined); setRows([]); setOffset(0); setQuery(""); setCodes([]); setDiscovery(undefined); setRedeemed([]); setNote("");
  }
  async function saveSite(values: Row) {
    setBusy(true); setNote(""); setFailed(false);
    try {
      const saved = await api<Row>("/admin/settings", { method: "PATCH", body: values });
      setSettings(saved); setNote(t("v3.settings.saved"));
      reloadSite();
      return true;
    } catch (error) { setFailed(true); setNote(humanError(error, chinese)); return false; }
    finally { setBusy(false); }
  }
  async function work(action: () => Promise<unknown>, reload = true) {
    setBusy(true); setNote(""); setFailed(false);
    try { await action(); setNote(l("操作完成", "Done")); if (reload) setRevision(value => value + 1); }
    catch (error) { setFailed(true); setNote(humanError(error, chinese)); }
    finally { setBusy(false); }
  }
  function save(values: Row) {
    const id = edit?.id;
    const path = "/admin/" + tab + (id ? "/" + id : "");
    let body: unknown = values;
    if (tab === "models") {
      const { streaming, systemInstruction, supportsUsage, vision, reasoningControl, completionTokenField, ...model } = values;
      body = { ...model, capabilities: { streaming, systemInstruction, supportsUsage, vision, reasoningControl, completionTokenField } };
    }
    void work(async () => {
      if (tab === "invites") setCodes((await api<{ code: string }[]>(path, { method: "POST", body })).map(item => item.code));
      else await api(path, { method: id || tab === "settings" ? "PATCH" : "POST", body });
      setEdit(undefined);
    });
  }
  function confirmed(question: string, action: () => Promise<unknown>) {
    if (window.confirm(question)) void work(action);
  }
  function rowDetails(row: Row) {
    switch (tab) {
      case "users": return [row.role, row.enabled ? l("启用", "Enabled") : l("停用", "Disabled"),
        l("创建", "Created") + " " + time(row.created_at), l("最近登录", "Last sign-in") + " " + time(row.last_login_at),
        l("今日用量", "Today") + " " + row.today_requests + " / " + row.today_chars];
      case "invites": return [row.status, row.used_count + "/" + row.max_uses, row.creator, time(row.created_at), time(row.expires_at), row.note];
      case "providers": return [row.protocol, row.base_url, row.has_key ? l("密钥已配置", "Key configured") : l("无密钥", "No key"),
        row.last_test_at ? time(row.last_test_at) + (row.last_test_ok ? " ✓" : " ✕") : ""];
      case "models": return [row.upstream_model, row.enabled && row.is_public ? l("公共", "Public") : l("不可用", "Unavailable")];
      case "audit": return [row.username, row.target, time(row.created_at)];
      default: return [];
    }
  }
  const metric: Record<string, string> = {
    users:l("总用户","Users"), enabled:l("启用","Enabled"), active:l("近 30 日活跃","Active in 30 days"),
    requests:l("请求","Requests"), characters:l("输入字符","Input characters"), inputTokens:l("输入 token","Input tokens"),
    outputTokens:l("输出 token","Output tokens"), knownInputRequests:l("已知输入用量","Reported input usage"),
    knownOutputRequests:l("已知输出用量","Reported output usage"), failureRate:l("失败率","Failure rate"), meanTtftMs:l("首字符平均毫秒","Mean TTFT (ms)"),
  };
  return <SettingsLayout title={t("v3.admin.title")} area="admin" icon={Shield} items={navigation} current={tab} detail={detail} busy={busy}
    heading={tab === "settings" && section ? section === "ocr" ? (chinese ? "OCR 服务" : "OCR services") : t(`v3.admin.site.${section}`) : undefined}
    onSelect={value => select(value)} onBack={() => select(tab === "settings" && section ? "settings" : undefined)}>
    <section className="page-stack admin-page">
    {note && <p role={failed ? "alert" : "status"} className={failed ? "notice error" : "notice"}>{note}</p>}
    {codes.length > 0 && <div className="surface settings-card page-stack"><h2>{l("仅此处显示，复制后妥善保管", "Shown once. Copy and keep securely.")}</h2>
      {codes.map(code => <div key={code} className="secret"><code>{code}</code> <button onClick={() => void navigator.clipboard.writeText(code).catch(() => {})}>{l("复制", "Copy")}</button></div>)}
      <button onClick={() => setCodes([])}>{l("关闭", "Dismiss")}</button></div>}
    {tab === "usage" && <div className="overview-grid">{Object.entries(summary).map(([scope, data]) => <div className="surface settings-card" key={scope}>
      <h2>{scope === "counts" ? l("账号", "Accounts") : scope === "today" ? l("今日 UTC", "Today UTC") : l("本月 UTC", "This month UTC")}</h2>
      <dl>{Object.entries(data).map(([key, value]) => <div key={key}><dt>{metric[key]}</dt><dd>{typeof value === "number" ?
        key === "failureRate" ? (value * 100).toFixed(1) + "%" : Math.round(value).toLocaleString() : l("未知", "Unknown")}</dd></div>)}</dl>
    </div>)}</div>}
    {tab === "settings" && (settings ? <SiteSettings config={fields(tab, settings, l, vendors, models)} section={section}
      onSelect={value => setParams({ tab: "settings", section: value })} save={saveSite} busy={busy} />
      : !failed && <p role="status">{t("v3.navigation.loading")}</p>)}
    {tab === "users" && <input type="search" aria-label={l("搜索用户名", "Search username")} placeholder={l("搜索用户名", "Search username")} value={query}
      onChange={event => { setQuery(event.target.value); setOffset(0); }} />}
    {tab === "invites" && <select aria-label={l("邀请码状态", "Invitation status")} value={query} onChange={event => { setQuery(event.target.value); setOffset(0); }}>
      <option value="">{l("所有状态", "All statuses")}</option>{["active", "exhausted", "expired", "revoked"].map(value => <option key={value}>{value}</option>)}</select>}
    {canCreate.includes(tab) && <button className="primary self-start" disabled={busy} onClick={() => { setEdit({}); setCodes([]); }}>{l("新建", "New")}</button>}
    {edit && <Editor key={tab + String(edit.id ?? edit.upstream_model ?? "new") + vendors.length} config={fields(tab, edit, l, vendors, models)}
      save={save} cancel={() => setEdit(undefined)} busy={busy} l={l} />}
    {discovery && <div className="surface settings-card page-stack"><h2>{l("上游模型", "Upstream models")}</h2>
      <div className="control-row">{discovery.models.map(model => <button key={model} onClick={() => {
        select("models"); setEdit({ provider_id: discovery.provider, upstream_model: model, display_name: model }, "models");
      }}>{model}</button>)}</div></div>}
    {redeemed.length > 0 && <div className="surface settings-card"><h2>{l("兑换记录", "Redemptions")}</h2>
      {redeemed.map(item => <p key={String(item.username)}>{item.username} · {time(item.redeemed_at)}</p>)}</div>}
    {records.includes(tab) && rows.map(row => {
      const id = String(row.id);
      const path = "/admin/" + tab + "/" + id;
      return <article className="surface admin-record" key={id}>
        <div><strong>{tab === "domains" && typeof row.name === "string" ? domainName({ id, name: row.name }, t)
          : row.username ?? row.name ?? row.display_name ?? row.prefix ?? row.event}</strong><p className="muted">{rowDetails(row).filter(Boolean).join(" · ")}</p></div>
        <div className="control-row">
          {editable.includes(tab) && <button disabled={busy} onClick={() => setEdit(row)}>{l("编辑", "Edit")}</button>}
          {tab === "users" && <button disabled={busy} onClick={() => confirmed(l("签发重置令牌并撤销当前会话？", "Issue a reset token and revoke sessions?"), async () => {
            setCodes([(await api<{ token: string }>(path + "/reset-password", { method: "POST" })).token]);
          })}>{l("重置密码", "Reset password")}</button>}
          {tab === "providers" && <>
            <button disabled={busy} onClick={() => void work(() => api(path + "/test", { method: "POST" }))}>{l("测试连接", "Test connection")}</button>
            <button disabled={busy} onClick={() => void work(async () => setDiscovery({ provider: id, models:
              (await api<{ models: string[] }>(path + "/refresh-models", { method: "POST" })).models }))}>{l("拉取模型", "Discover models")}</button>
          </>}
          {tab === "invites" && <>
            <button disabled={busy || !!row.revoked_at} onClick={() => confirmed(l("撤销此码？", "Revoke this invitation?"), () => api(path + "/revoke", { method: "POST" }))}>{l("撤销", "Revoke")}</button>
            <button disabled={busy || !row.used_count} onClick={() => void work(async () => setRedeemed(await api<Row[]>(path + "/redemptions")), false)}>{l("兑换记录", "Redemptions")}</button>
          </>}
          {["providers", "models", "domains"].includes(tab) && id !== "general" && <button disabled={busy} onClick={() => confirmed(
            l("删除记录？删除供应商会移除其模型。", "Delete this record? Removing a provider also removes its models."), () => api(path, { method: "DELETE" }))}>{l("删除", "Delete")}</button>}
        </div>
      </article>;
    })}
    {["users", "invites", "audit"].includes(tab) && <div className="control-row">
      <button disabled={!offset} onClick={() => setOffset(value => Math.max(0, value - 30))}>{l("上一页", "Previous")}</button>
      <button disabled={rows.length !== 30} onClick={() => setOffset(value => value + 30)}>{l("下一页", "Next")}</button>
    </div>}
    </section>
  </SettingsLayout>;
}
