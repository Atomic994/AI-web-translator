import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { localEdition } from "@/deployment";
import { useSession } from "@/features/auth/session";
import { humanError } from "@/lib/api";
import { createRequestId } from "@/lib/requestId";
import useTranslate from "@/features/translate/hooks/useTranslate";
import { LanguageField } from "@/features/advanced/components";
import { useCatalog } from "@/features/advanced/catalog";

const SafeMarkdown = lazy(() => import("./SafeMarkdown"));

export default function MemoryStory({ words }: { words: { word: string; language: string }[] }) {
  const { i18n } = useTranslation();
  const zh = i18n.language?.startsWith("zh") ?? false;
  const l = (cn: string, en: string) => zh ? cn : en;
  const { prefs } = useSession();
  const { catalog, failure, refresh } = useCatalog(zh);
  const [target, setTarget] = useState(words[0]?.language || prefs.targetLanguage);
  const [selected, setSelected] = useState(prefs.modelId);
  const { result, start, stop, clear } = useTranslate();
  const model = catalog?.models.find(item => item.id === selected) ?? catalog?.models.find(item => item.id === catalog.defaultId);
  const text = words.map(item => item.word.replace(/\s+/g, " ")).join("\n");
  const languages = new Set(words.map(item => item.language));
  const source = languages.size === 1 ? words[0].language : "auto";
  const busy = result?.status === "running";
  const exceedsLimit = [...text].length > Math.min(model?.maxInput ?? 1500, catalog?.site.maxInput ?? 1500, 1500);

  return <article className="surface settings-card page-stack">
    <h2>{l("生词记忆文章", "Vocabulary story")}</h2>
    <p className="muted">{localEdition
      ? l("将选中的词发送给你配置的模型，生成一篇记忆短文。", "Send the selected words to your configured model to write a practice story.")
      : l("将选中的词发送给所选模型，生成一篇 AI 记忆短文。每次生成计入一次请求。", "Send the selected words to an AI model to write a short practice story. Each generation uses one request.")}</p>
    <p dir="auto">{words.map(item => item.word).join(" · ")}</p>
    <fieldset className="control-row" disabled={busy}>
      <LanguageField label={l("文章语言", "Story language")} value={target} onChange={value => { setTarget(value); clear(); }} />
      <label>{l("文章模型", "Story model")}<select aria-label={l("文章模型", "Story model")} value={model?.id ?? ""}
        onChange={event => { setSelected(event.target.value); clear(); }}>
        {!model && <option value="">{localEdition ? l("暂无直连模型", "No browser-connected models") : l("暂无公共模型", "No public models")}</option>}
        {catalog?.models.map(item => <option value={item.id} key={item.id}>{item.displayName}</option>)}
      </select></label>
    </fieldset>
    {failure && <p className="notice error" role="alert">{failure} <button onClick={() => void refresh()}>{l("重试", "Retry")}</button></p>}
    {exceedsLimit && <p className="notice" role="status">{l("所选词超过模型输入上限。", "The selection exceeds the model input limit.")}</p>}
    <div className="control-row">
      {busy ? <button type="button" onClick={stop}>{l("停止", "Stop")}</button>
        : <button type="button" className="primary" disabled={!model || !words.length || exceedsLimit} onClick={() => void start({
          requestId: createRequestId(), text, sourceLanguage: source, targetLanguage: target, modelId: model?.id,
          actionId: "builtin-memory-story", saveHistory: false,
        })}>{l("生成记忆文章", "Generate story")}</button>}
      {result && <span className="muted" role="status">{busy ? l("正在生成…", "Generating…") :
        result.status === "cancelled" ? l("已停止", "Stopped") : l("AI 生成", "AI-generated")}</span>}
    </div>
    {result?.failure && result.status !== "cancelled" && <p className="notice error" role="alert">{humanError(result.failure, zh)}</p>}
    {result?.output && <Suspense fallback={<p dir="auto">{result.output}</p>}><SafeMarkdown>{result.output}</SafeMarkdown></Suspense>}
  </article>;
}
