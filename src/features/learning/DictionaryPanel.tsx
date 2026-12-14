import { lazy, Suspense, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { humanError } from "@/lib/api";
import { personalRequest } from "@/lib/personalRequest";
import { createRequestId } from "@/lib/requestId";
import { translationLanguages } from "@/constants/languages";
import useTranslate from "@/features/translate/hooks/useTranslate";

const SafeMarkdown = lazy(() => import("./SafeMarkdown"));
export default function DictionaryPanel({ selected, context, source, target, modelId, onDone, speak }: {
  selected: string; context: string; source: string; target: string; modelId: string;
  onDone: () => Promise<void>; speak: (value: string, language: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const zh = i18n.language?.startsWith("zh") ?? false;
  const l = (cn: string, en: string) => zh ? cn : en;
  const [word, setWord] = useState(selected);
  const [sourceLanguage, setSourceLanguage] = useState(translationLanguages.some(language => language.code === source) ? source : "auto");
  const [withContext, setContext] = useState(false);
  const [message, setMessage] = useState("");
  const { result, start, stop } = useTranslate();
  const languages = useMemo(() => translationLanguages.map(item => ({
    code: item.code, label: t(item.i18nKey, { defaultValue: item.nativeName }),
  })).sort((a, b) => a.label.localeCompare(b.label, i18n.language)), [t, i18n.language]);
  const queryWord = word.trim();
  const contextText = withContext ? context.slice(0, 2000) : undefined;
  const stale = result && (result.input.text !== queryWord || result.input.sourceLanguage !== sourceLanguage ||
    result.input.targetLanguage !== target || result.input.contextText !== contextText || result.input.modelId !== modelId);
  const resultLanguage = result?.input.sourceLanguage === "auto" ? result.detected : result?.input.sourceLanguage;
  const speechLanguage = sourceLanguage === "auto" ? (stale ? null : resultLanguage) : sourceLanguage;
  const valid = queryWord.length > 0 && [...queryWord].length <= 120;
  async function save() {
    if (!result || stale || !resultLanguage || result.status !== "done") return;
    try {
      await personalRequest("/vocabulary", { method: "POST", body: {
        word: result.input.text, sourceLanguage: resultLanguage, meaningLanguage: result.input.targetLanguage,
        definition: result.output.slice(0, 4000), context: result.input.contextText ?? "",
      } });
      setMessage(l("已加入生词本", "Saved to vocabulary"));
    } catch (error) { setMessage(humanError(error, zh)); }
  }
  return <section className="surface settings-card page-stack dictionary-panel" aria-label={l("词典", "Dictionary")}>
    <h2>{l("AI 词典", "AI dictionary")}</h2>
    <form className="control-row" onKeyDown={event => { if (event.key === "Enter") event.stopPropagation(); }} onSubmit={event => {
      event.preventDefault();
      if (!valid || !modelId || result?.status === "running") return;
      setMessage("");
      void start({ requestId: createRequestId(), actionId: "builtin-dictionary", domainId: "general",
        text: queryWord, sourceLanguage, targetLanguage: target, modelId, saveHistory: false, contextText }).then(onDone).catch(() => {});
    }}>
      <input aria-label={l("单词或短语", "Word or phrase")} maxLength={120} value={word} onChange={event => setWord(event.target.value)} />
      <label>{l("词条语言", "Word language")}<select value={sourceLanguage} onChange={event => setSourceLanguage(event.target.value)}>
        <option value="auto">{l("自动检测", "Detect language")}</option>
        {languages.map(item => <option key={item.code} value={item.code}>{item.label}</option>)}
      </select></label>
      {context && <label className="check"><input type="checkbox" checked={withContext} onChange={event => setContext(event.target.checked)} />
        {l("将上下文发送给模型", "Send context to the model")}</label>}
      <button className="primary" disabled={!valid || !modelId || result?.status === "running"}>{l("查询", "Look up")}</button>
      {result?.status === "running" && <button type="button" onClick={stop}>{l("停止", "Stop")}</button>}
      <button type="button" disabled={!queryWord || !speechLanguage} onClick={() => { if (speechLanguage) speak(queryWord, speechLanguage); }}>{l("发音", "Speak")}</button>
    </form>
    {result?.failure && result.status !== "cancelled" && <p role="status" className="notice error">{humanError(result.failure, zh)}</p>}
    {result?.output && <Suspense fallback={<p>{result.output}</p>}><SafeMarkdown>{result.output}</SafeMarkdown></Suspense>}
    {result?.status === "done" && stale && <p role="status">{l("查词条件已更改，请重新查询后再收藏。", "Lookup settings changed. Look up the word again before saving.")}</p>}
    {result?.status === "done" && !stale && (resultLanguage
      ? <button type="button" onClick={() => void save()}>{l("加入生词本", "Save to vocabulary")}</button>
      : <p>{l("未识别出词条语言。请选择语言并重新查询。", "The word language is unknown. Select it and look up the word again.")}</p>)}
    {message && !stale && <p role="status">{message}</p>}
  </section>;
}
