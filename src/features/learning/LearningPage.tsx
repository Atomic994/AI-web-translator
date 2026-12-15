import { lazy, Suspense, useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LANGUAGES } from "@/constants/languages";
import { humanError } from "@/lib/api";
import { personalRequest } from "@/lib/personalRequest";
import { localEdition } from "@/deployment";
import type { PublicModel } from "../../../shared/contracts";
import { builtinActions } from "../../../shared/learning";
const MemoryStory = lazy(() => import("./MemoryStory"));

type Section = "actions" | "vocabulary" | "glossary";
type Row = Record<string, string | number | null>;
type Language = (zh: string, en: string) => string;

function LanguageField({ name, label, value }: { name: string; label: string; value: string }) {
  const { t } = useTranslation();
  return <label>{label}<select name={name} defaultValue={value}>
    {LANGUAGES.map(item => <option key={item.code} value={item.code}>{t(item.i18nKey, { defaultValue: item.nativeName })}</option>)}
  </select></label>;
}
function Editor({ section, row, models, l, onSave, onCancel }: {
  section: Section; row: Row; models: PublicModel[]; l: Language; onSave: (value: unknown) => void; onCancel: () => void;
}) {
  const source = String(row.source_lang ?? "en");
  const target = String(row.target_lang ?? row.meaning_lang ?? "zh-CN");
  const [modelId, setModelId] = useState(String(row.model_id ?? ""));
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(form);
    if (section === "actions") {
      onSave({ ...values, order: Number(values.order), modelId: values.modelId || null, pinned: form.has("pinned") });
    } else if (section === "glossary") onSave({ ...values, caseSensitive: form.has("caseSensitive") });
    else onSave(values);
  }
  return <form className="surface settings-card admin-form" onSubmit={submit}>
    {section === "actions" ? <>
      <h2>{row.id ? l("编辑提示词模板", "Edit prompt template") : l("新建提示词模板", "New prompt template")}</h2>
      <label>{l("名称", "Name")}<input name="name" maxLength={100} required defaultValue={String(row.name ?? "")} /></label>
      <label>{l("输出格式", "Output format")}<select name="format" defaultValue={String(row.format ?? "text")}><option value="text">{l("文本", "Text")}</option><option value="markdown">Markdown</option></select></label>
      <label>{l("专用模型", "Template model")}<select name="modelId" value={modelId} onChange={event => setModelId(event.target.value)}>
        <option value="">{l("使用翻译页模型", "Use translator model")}</option>{models.map(model => <option key={model.id} value={model.id}>{model.displayName}</option>)}</select></label>
      <label>{l("排序", "Order")}<input name="order" type="number" min={-10_000} max={10_000} defaultValue={Number(row.sort_order ?? 0)} /></label>
      <label className="check"><input name="pinned" type="checkbox" defaultChecked={!!row.pinned} />{l("置顶", "Pin template")}</label>
      <label>{l("模板内容", "Template content")}<textarea rows={5} required name="instruction" maxLength={4000} defaultValue={String(row.instruction ?? "")}
        placeholder={l("编写角色设定和任务指令，例如：你是一名专业编辑，请在保留原意的前提下修改 {{text}}。", "Write the role and instructions, for example: You are a professional editor. Revise {{text}} while preserving its meaning.")} /></label>
      <p className="muted">{l("可用变量", "Available variables")} <code>{"{{text}}, {{sourceLanguage}}, {{targetLanguage}}"}</code></p>
    </> : <>
      <LanguageField name="sourceLanguage" label={l("源语言", "Source language")} value={source} />
      <LanguageField name={section === "vocabulary" ? "meaningLanguage" : "targetLanguage"} label={l("目标语言", "Target language")} value={target} />
      {section === "vocabulary" ? <>
        <label>{l("词条", "Word or phrase")}<input name="word" required maxLength={120} defaultValue={String(row.word ?? "")} /></label>
        <label>{l("音标", "Pronunciation")}<input name="phonetic" maxLength={180} defaultValue={String(row.phonetic ?? "")} /></label>
        <label>{l("释义", "Definition")}<textarea name="definition" rows={4} required maxLength={4000} defaultValue={String(row.definition ?? "")} /></label>
        <label>{l("例句", "Examples")}<textarea name="examples" rows={2} maxLength={2000} defaultValue={String(row.examples ?? "")} /></label>
        <label>{l("原句", "Context")}<textarea name="context" rows={2} maxLength={2000} defaultValue={String(row.context ?? "")} /></label>
      </> : <>
        <label>{l("原术语", "Source term")}<input name="sourceTerm" required maxLength={200} defaultValue={String(row.source_term ?? "")} /></label>
        <label>{l("指定译法", "Preferred translation")}<input name="targetTerm" required maxLength={200} defaultValue={String(row.target_term ?? "")} /></label>
        <label className="check"><input name="caseSensitive" type="checkbox" defaultChecked={!!row.case_sensitive} />{l("区分大小写", "Case sensitive")}</label>
      </>}
    </>}
    <button className="primary">{l("保存", "Save")}</button><button type="button" onClick={onCancel}>{l("取消", "Cancel")}</button>
  </form>;
}

export default function LearningPage({ section }: { section: Section }) {
  const { i18n } = useTranslation();
  const chinese = i18n.language?.startsWith("zh") ?? false;
  const l: Language = (zh, en) => chinese ? zh : en;
  const [items, setItems] = useState<Row[]>([]);
  const [models, setModels] = useState<PublicModel[]>([]);
  const [editing, setEditing] = useState<Row>();
  const [review, setReview] = useState<Row>();
  const [revealed, setRevealed] = useState(false);
  const [q, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [storySelection, setStorySelection] = useState<Record<string, { word: string; language: string }>>({});
  const [searchParams, setSearchParams] = useSearchParams();
  const path = "/" + section;
  const title = { actions: l("自定义提示词模板", "Custom prompt templates"), vocabulary: l("生词本", "Vocabulary"), glossary: l("术语表", "Glossary") }[section];
  useEffect(() => {
    if (section !== "actions" || searchParams.get("new") !== "1") return;
    setEditing({});
    const next = new URLSearchParams(searchParams);
    next.delete("new");
    setSearchParams(next, { replace: true });
  }, [searchParams, section, setSearchParams]);
  useEffect(() => {
    const request = new AbortController();
    const params = new URLSearchParams({ q, offset: String(offset) });
    personalRequest<Row[]>(path + "?" + params, { signal: request.signal }).then(data => {
      if (!request.signal.aborted) setItems(data);
    }).catch(error => {
      if (!request.signal.aborted) setNotice(humanError(error, chinese));
    });
    if (section === "actions") personalRequest<{ models: PublicModel[] }>("/models", { signal: request.signal }).then(data => {
      if (!request.signal.aborted) setModels(data.models);
    }).catch(() => {});
    return () => request.abort();
  }, [path, q, offset, section, version, chinese]);
  async function perform(task: () => Promise<unknown>) {
    setBusy(true); setNotice("");
    try { await task(); setVersion(value => value + 1); }
    catch (error) { setNotice(humanError(error, chinese)); }
    finally { setBusy(false); }
  }
  return <section className="page-stack">
    <div className="control-row"><Link to="/actions">{l("提示词模板", "Prompt templates")}</Link><Link to="/vocabulary">{l("生词本", "Vocabulary")}</Link><Link to="/glossary">{l("术语表", "Glossary")}</Link></div>
    <h1>{title}</h1>
    {section === "actions" && <p className="muted">{l("内置提示词模板", "Built-in prompt templates")} · {builtinActions.map(item => l(item.zh, item.name)).join(" · ")}</p>}
    <div className="control-row">
      <button className="primary" disabled={busy} onClick={() => setEditing({})}>{section === "actions" ? l("新建提示词模板", "New prompt template") : l("新建", "New")}</button>
      {section === "vocabulary" && <>
        <input type="search" aria-label={l("搜索生词", "Search vocabulary")} placeholder={l("搜索生词", "Search vocabulary")} value={q}
          onChange={event => { setQuery(event.target.value); setOffset(0); }} />
        <button disabled={busy} onClick={() => void perform(async () => {
          const item = await personalRequest<Row | null>(path + "/random");
          setReview(item ?? undefined); setRevealed(false);
          if (!item) setNotice(l("暂无生词", "No words to review"));
        })}>{l("随机复习", "Random review")}</button>
      </>}
      {section !== "actions" && (localEdition ? <Link className="button-link" to="/settings?section=data">{l("导入或导出 JSON", "Import or export JSON")}</Link>
        : <a className="button-link" href={"/api" + path + "/export"} download>{l("导出 CSV", "Export CSV")}</a>)}
      {!localEdition && section === "glossary" && <label>{l("导入 CSV", "Import CSV")}<input type="file" accept=".csv,text/csv" disabled={busy} onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (!file || !window.confirm(l("导入最多 100 条术语，并覆盖同语言对的匹配项？", "Import up to 100 terms and update matching language pairs?"))) return;
        void perform(async () => {
          if (file.size > 35_000) { setNotice(l("CSV 文件过大", "CSV file is too large")); return; }
          const result = await personalRequest<{ imported: number }>(path + "/import", { method: "POST", body: { csv: await file.text() } });
          setNotice(l("已导入", "Imported") + " " + result.imported);
        });
      }} /></label>}
    </div>
    {notice && <p className="notice" role="status">{notice}</p>}
    {section === "vocabulary" && Object.keys(storySelection).length > 0 && <Suspense>
      <MemoryStory key={Object.keys(storySelection).sort().join(",")} words={Object.values(storySelection)} />
      <button type="button" className="self-start" onClick={() => setStorySelection({})}>{l("清空文章选词", "Clear story selection")}</button>
    </Suspense>}
    {review && <article className="surface settings-card page-stack"><h2>{review.word}</h2>
      {revealed ? <><p>{review.definition}</p><button onClick={() => setReview(undefined)}>{l("结束", "Close")}</button></>
        : <button disabled={busy} onClick={() => void perform(async () => {
          await personalRequest(path + "/" + review.id + "/review", { method: "POST" }); setRevealed(true);
        })}>{l("查看释义", "Reveal definition")}</button>}
    </article>}
    {editing && <Editor key={String(editing.id ?? "new")} section={section} row={editing} models={models} l={l}
      onCancel={() => setEditing(undefined)} onSave={value => void perform(async () => {
        await personalRequest(path + (editing.id ? "/" + editing.id : ""), { method: editing.id ? "PATCH" : "POST", body: value });
        setEditing(undefined);
      })} />}
    {items.map(item => <article className="surface admin-record" key={String(item.id)}>
      <div><strong dir="auto">{item.name ?? item.word ?? item.source_term}</strong>
        <p className="muted" dir="auto">{[item.target_term ?? item.definition ?? item.format, item.phonetic,
          item.source_lang && (item.source_lang + " → " + (item.target_lang ?? item.meaning_lang)),
          section === "vocabulary" ? l("复习次数", "Reviews") + " " + item.review_count : ""].filter(Boolean).join(" · ")}</p></div>
      <div className="control-row">
        {section === "vocabulary" && <label className="check"><input type="checkbox" checked={!!storySelection[String(item.id)]}
          disabled={!storySelection[String(item.id)] && Object.keys(storySelection).length >= 12} onChange={event => {
            const checked = event.currentTarget.checked;
            setStorySelection(selection => {
              const next = { ...selection };
              const id = String(item.id);
              if (checked) next[id] = { word: String(item.word), language: String(item.source_lang) };
              else delete next[id];
              return next;
            });
          }} />{l("用于记忆文章", "Use in story")}</label>}
        <button onClick={() => setEditing(item)}>{l("编辑", "Edit")}</button>
        <button disabled={busy} onClick={() => {
          if (window.confirm(l("删除此条目？", "Delete this entry?"))) void perform(async () => {
            await personalRequest(path + "/" + item.id, { method: "DELETE" });
            setStorySelection(selection => {
              const next = { ...selection };
              delete next[String(item.id)];
              return next;
            });
          });
        }}>{l("删除", "Delete")}</button></div>
    </article>)}
    {section !== "actions" && <div className="control-row">
      <button disabled={!offset} onClick={() => setOffset(value => Math.max(0, value - 30))}>{l("上一页", "Previous")}</button>
      <button disabled={items.length !== 30} onClick={() => setOffset(value => value + 30)}>{l("下一页", "Next")}</button>
    </div>}
  </section>;
}
