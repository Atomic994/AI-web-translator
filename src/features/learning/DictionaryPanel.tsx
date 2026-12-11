import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, humanError } from "@/lib/api";
import { LANGUAGES } from "@/constants/languages";
import useTranslate from "@/features/translate/hooks/useTranslate";

const SafeMarkdown = lazy(() => import("./SafeMarkdown"));
export default function DictionaryPanel({ selected, context, source, target, modelId, onDone, speak }: {
  selected: string; context: string; source: string; target: string; modelId: string;
  onDone: () => Promise<void>; speak: (value: string, language: string) => void;
}) {
  const { i18n } = useTranslation();
  const zh = i18n.language?.startsWith("zh") ?? false;
  const l = (cn: string, en: string) => zh ? cn : en;
  const [word, setWord] = useState(selected);
  const [sourceLanguage, setSourceLanguage] = useState(source);
  const [withContext, setContext] = useState(false);
  const [message, setMessage] = useState("");
  const { result, start, stop } = useTranslate();
  const from = sourceLanguage !== "auto" ? sourceLanguage : result?.detected ?? "";
  const valid = word.trim().length > 0 && [...word].length <= 120;
  async function save() {
    if (!result || !from || result.status !== "done") return;
    try {
      await api("/vocabulary", { method: "POST", body: {
        word: result.input.text, sourceLanguage: from, meaningLanguage: target,
        definition: result.output.slice(0, 4000), context: result.input.contextText ?? "",
      } });
      setMessage(l("已加入生词本", "Saved to vocabulary"));
    } catch (error) { setMessage(humanError(error, zh)); }
  }
  return <section className="surface settings-card page-stack" aria-label={l("词典", "Dictionary")}>
    <h2>{l("AI 词典", "AI dictionary")}</h2>
    <form className="control-row" onKeyDown={event => { if (event.key === "Enter") event.stopPropagation(); }} onSubmit={event => {
      event.preventDefault();
      if (!valid || !modelId) return;
      setMessage("");
      void start({ requestId: crypto.randomUUID(), actionId: "builtin-dictionary", domainId: "general",
        text: word.trim(), sourceLanguage, targetLanguage: target, modelId, saveHistory: false,
        contextText: withContext ? context.slice(0, 2000) : undefined }).then(onDone).catch(() => {});
    }}>
      <input aria-label={l("单词或短语", "Word or phrase")} maxLength={120} value={word} onChange={event => setWord(event.target.value)} />
      <label>{l("词条语言", "Word language")}<select value={sourceLanguage} onChange={event => setSourceLanguage(event.target.value)}>
        <option value="auto">{l("自动检测", "Detect language")}</option>
        {LANGUAGES.map(item => <option key={item.code} value={item.code}>{item.nativeName}</option>)}
      </select></label>
      {context && <label className="check"><input type="checkbox" checked={withContext} onChange={event => setContext(event.target.checked)} />
        {l("将上下文发送给模型", "Send context to the model")}</label>}
      <button className="primary" disabled={!valid || !modelId || result?.status === "running"}>{l("查询", "Look up")}</button>
      {result?.status === "running" && <button type="button" onClick={stop}>{l("停止", "Stop")}</button>}
      <button type="button" disabled={!word.trim() || !from} onClick={() => speak(word, from)}>{l("发音", "Speak")}</button>
    </form>
    {result?.failure && result.status !== "cancelled" && <p role="status" className="notice error">{humanError(result.failure, zh)}</p>}
    {result?.output && <Suspense fallback={<p>{result.output}</p>}><SafeMarkdown>{result.output}</SafeMarkdown></Suspense>}
    {result?.status === "done" && from && <button type="button" onClick={() => void save()}>{l("加入生词本", "Save to vocabulary")}</button>}
    {result?.status === "done" && !from && <p>{l("保存生词前请选择源语言。", "Choose a source language before saving the word.")}</p>}
    {message && <p role="status">{message}</p>}
  </section>;
}
