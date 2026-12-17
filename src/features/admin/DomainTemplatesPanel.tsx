import { Fragment, useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { isChineseUi, label } from "@/i18n/ui";
import { ChevronRight, Pencil, Plus } from "lucide-react";
import { HelpHint } from "@/components/common/HelpHint";
import SettingsEditor from "@/components/common/SettingsEditor";
import { api, humanError } from "@/lib/api";
import { domainName } from "@/lib/domainName";

type Row = { id: string; name: string; instruction: string };
type Draft = Partial<Row>;
type Translate = (zh: string, en: string) => string;

function DomainEditor({ row, l, busy, onSave, onCancel }: {
  row: Draft;
  l: Translate;
  busy: boolean;
  onSave: (value: { name: string; instruction: string }) => void;
  onCancel: () => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    onSave({ name: String(values.name ?? ""), instruction: String(values.instruction ?? "") });
  }
  const editing = Boolean(row.id);
  return <SettingsEditor
    embedded
    titleId="domain-template-editor-title"
    title={editing ? l("编辑领域模板", "Edit domain template") : l("新建领域模板", "New domain template")}
    description={editing
      ? l("更新领域名称与发送给模型的专业指令。", "Update the domain name and specialist instructions sent to the model.")
      : l("为翻译工作台添加一套可复用的专业语境。", "Add reusable specialist context to the translation workspace.")}
    icon={editing ? Pencil : Plus}
    busy={busy}
    saveLabel={l("保存", "Save")}
    savingLabel={l("保存中…", "Saving…")}
    cancelLabel={l("取消", "Cancel")}
    onCancel={onCancel}
    onSubmit={submit}
  >
    <div className="settings-editor-grid">
      <label className="settings-editor-wide">{l("名称", "Name")}<input name="name" maxLength={100} required defaultValue={row.name ?? ""} /></label>
      <label className="settings-editor-wide">{l("专业指令", "Domain instructions")}<textarea name="instruction" rows={5} maxLength={2000} required
        defaultValue={row.instruction ?? ""} /></label>
    </div>
  </SettingsEditor>;
}

export default function DomainTemplatesPanel() {
  const { i18n, t } = useTranslation();
  const chinese = isChineseUi(i18n.language);
  const l: Translate = label;
  const [items, setItems] = useState<Row[]>([]);
  const [editing, setEditing] = useState<Draft>();
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    api<Row[]>("/admin/domains", { signal: request.signal }).then(data => {
      if (!request.signal.aborted) setItems(data);
    }).catch(error => {
      if (!request.signal.aborted) setNotice(humanError(error, chinese));
    });
    return () => request.abort();
  }, [version, chinese]);

  async function perform(task: () => Promise<unknown>) {
    setBusy(true);
    setNotice("");
    try {
      await task();
      setVersion(value => value + 1);
    } catch (error) {
      setNotice(humanError(error, chinese));
    } finally {
      setBusy(false);
    }
  }

  const editingId = editing?.id;
  const newOpen = Boolean(editing) && !editingId;

  return <section className="surface settings-card form-stack" aria-labelledby="domain-templates-heading">
    <div className="heading-with-help">
      <h2 id="domain-templates-heading">{l("领域模板", "Domain templates")}</h2>
      <HelpHint
        label={l("查看领域模板说明", "About domain templates")}
        summary={l("管理员维护翻译页的领域选项。", "Administrators manage the domain options shown on the translation page.")}>
        <p>{l("领域模板为模型补充专业语境。在此保存后，翻译工作台的「领域」列表会读取同一份记录。",
          "Domain templates add specialist context to model prompts. Saving here updates the Domain list in the translation workspace.")}</p>
      </HelpHint>
    </div>
    <button type="button" className="disclosure-button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
      <ChevronRight className="directional" size={16} aria-hidden="true" />
      {expanded ? l("收起领域模板列表", "Hide domain templates") : l("展开领域模板列表", "Show domain templates")}
      <span className="muted">· {items.length}</span>
    </button>
    {!newOpen && <div className="control-row">
      <button className="primary" disabled={busy} onClick={() => setEditing({})}>{l("新建领域模板", "New domain template")}</button>
    </div>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {newOpen && editing && <DomainEditor key="new" row={editing} l={l} busy={busy}
      onCancel={() => setEditing(undefined)}
      onSave={value => void perform(async () => {
        await api("/admin/domains" + (editing.id ? "/" + editing.id : ""), {
          method: editing.id ? "PATCH" : "POST", body: value,
        });
        setEditing(undefined);
        setExpanded(true);
      })} />}
    {expanded && (items.length ? items.map(item => {
      const selected = editingId === item.id;
      return <Fragment key={item.id}>
        <article className={selected ? "surface admin-record is-editing" : "surface admin-record"}>
          <div><strong dir="auto">{domainName(item, t)}</strong><p className="muted">{item.instruction}</p></div>
          <div className="control-row record-actions">
            <button disabled={busy} aria-expanded={selected} onClick={() => setEditing(selected ? undefined : item)}>{l("编辑", "Edit")}</button>
            {item.id !== "general" && <button className="danger" disabled={busy} onClick={() => {
              if (window.confirm(l("删除此领域模板？", "Delete this domain template?"))) {
                void perform(async () => {
                  await api("/admin/domains/" + item.id, { method: "DELETE" });
                  if (selected) setEditing(undefined);
                });
              }
            }}>{l("删除", "Delete")}</button>}
          </div>
        </article>
        {selected && editing && <DomainEditor key={item.id} row={editing} l={l} busy={busy}
          onCancel={() => setEditing(undefined)}
          onSave={value => void perform(async () => {
            await api("/admin/domains/" + item.id, { method: "PATCH", body: value });
            setEditing(undefined);
          })} />}
      </Fragment>;
    }) : <p className="muted">{l("暂无领域模板。", "No domain templates yet.")}</p>)}
  </section>;
}
