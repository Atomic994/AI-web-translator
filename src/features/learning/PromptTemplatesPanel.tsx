import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { humanError } from "@/lib/api";
import { personalRequest } from "@/lib/personalRequest";
import type { PublicModel } from "../../../shared/contracts";
import { builtinActions } from "../../../shared/learning";

type Row = Record<string, string | number | null>;
type Translate = (zh: string, en: string) => string;

function PromptTemplateEditor({ row, models, l, onSave, onCancel }: {
  row: Row;
  models: PublicModel[];
  l: Translate;
  onSave: (value: unknown) => void;
  onCancel: () => void;
}) {
  const [modelId, setModelId] = useState(String(row.model_id ?? ""));
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(form);
    onSave({
      ...values,
      order: Number(values.order),
      modelId: values.modelId || null,
      pinned: form.has("pinned"),
    });
  }
  return <form className="surface settings-card admin-form" onSubmit={submit}>
    <h3>{row.id ? l("编辑提示词模板", "Edit prompt template") : l("新建提示词模板", "New prompt template")}</h3>
    <label>{l("名称", "Name")}<input name="name" maxLength={100} required defaultValue={String(row.name ?? "")} /></label>
    <label>{l("输出格式", "Output format")}<select name="format" defaultValue={String(row.format ?? "text")}>
      <option value="text">{l("文本", "Text")}</option>
      <option value="markdown">Markdown</option>
    </select></label>
    <label>{l("模板模型（可选）", "Template model (optional)")}<select name="modelId" value={modelId} onChange={event => setModelId(event.target.value)}>
      <option value="">{l("不固定（跟随翻译页当前模型）", "Not fixed (use current translation page model)")}</option>
      {models.map(model => <option key={model.id} value={model.id}>{model.displayName}</option>)}
    </select></label>
    <p className="muted">{l("选择“不固定”时，翻译会使用翻译页当前选中的模型；选择具体模型后，使用此模板时会固定到该模型。",
      "When set to Not fixed, translation uses whichever model is selected on the translation page. Choosing a specific model locks this template to that model.")}</p>
    <label>{l("排序", "Order")}<input name="order" type="number" min={-10_000} max={10_000} defaultValue={Number(row.sort_order ?? 0)} /></label>
    <label className="check"><input name="pinned" type="checkbox" defaultChecked={!!row.pinned} />{l("置顶", "Pin template")}</label>
    <label>{l("模板内容", "Template content")}<textarea rows={5} required name="instruction" maxLength={4000}
      defaultValue={String(row.instruction ?? "")}
      placeholder={l("编写角色设定和任务指令，例如：你是一名专业编辑，请在保留原意的前提下修改 {{text}}。",
        "Write the role and instructions, for example: You are a professional editor. Revise {{text}} while preserving its meaning.")} /></label>
    <p className="muted">{l("可用变量", "Available variables")} <code>{"{{text}}, {{sourceLanguage}}, {{targetLanguage}}"}</code></p>
    <div className="control-row">
      <button className="primary">{l("保存", "Save")}</button>
      <button type="button" onClick={onCancel}>{l("取消", "Cancel")}</button>
    </div>
  </form>;
}

export default function PromptTemplatesPanel() {
  const { i18n } = useTranslation();
  const chinese = i18n.language?.startsWith("zh") ?? false;
  const l: Translate = (zh, en) => chinese ? zh : en;
  const [items, setItems] = useState<Row[]>([]);
  const [models, setModels] = useState<PublicModel[]>([]);
  const [editing, setEditing] = useState<Row>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (searchParams.get("newAction") !== "1") return;
    setEditing({});
    const next = new URLSearchParams(searchParams);
    next.delete("newAction");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const request = new AbortController();
    personalRequest<Row[]>("/actions?q=&offset=0", { signal: request.signal }).then(data => {
      if (!request.signal.aborted) setItems(data);
    }).catch(error => {
      if (!request.signal.aborted) setNotice(humanError(error, chinese));
    });
    personalRequest<{ models: PublicModel[] }>("/models", { signal: request.signal }).then(data => {
      if (!request.signal.aborted) setModels(data.models);
    }).catch(() => {});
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

  return <section className="surface settings-card form-stack" aria-labelledby="prompt-templates-heading">
    <div>
      <h2 id="prompt-templates-heading">{l("自定义提示词模板", "Custom prompt templates")}</h2>
      <p className="muted">{l("模板只影响文本翻译时使用的提示词，不属于生词本或术语表。翻译页仍可选择这些模板。",
        "Templates customize the prompt used for text translation. They are separate from vocabulary and glossary, and remain selectable on the translation page.")}</p>
    </div>
    <p className="muted">{l("内置提示词模板", "Built-in prompt templates")} · {builtinActions.map(item => l(item.zh, item.name)).join(" · ")}</p>
    <div className="control-row">
      <button className="primary" disabled={busy} onClick={() => setEditing({})}>{l("新建提示词模板", "New prompt template")}</button>
    </div>
    {notice && <p className="notice" role="status">{notice}</p>}
    {editing && <PromptTemplateEditor key={String(editing.id ?? "new")} row={editing} models={models} l={l}
      onCancel={() => setEditing(undefined)}
      onSave={value => void perform(async () => {
        await personalRequest("/actions" + (editing.id ? "/" + editing.id : ""), {
          method: editing.id ? "PATCH" : "POST", body: value,
        });
        setEditing(undefined);
      })} />}
    {items.map(item => <article className="surface admin-record" key={String(item.id)}>
      <div><strong dir="auto">{item.name}</strong>
        <p className="muted">{String(item.format ?? "text")}{item.pinned ? " · " + l("置顶", "Pinned") : ""}</p></div>
      <div className="control-row">
        <button onClick={() => setEditing(item)}>{l("编辑", "Edit")}</button>
        <button disabled={busy} onClick={() => {
          if (window.confirm(l("删除此提示词模板？", "Delete this prompt template?"))) {
            void perform(async () => {
              await personalRequest("/actions/" + item.id, { method: "DELETE" });
            });
          }
        }}>{l("删除", "Delete")}</button>
      </div>
    </article>)}
  </section>;
}
