import { useEffect, useRef, useState } from "react";
import { Volume2, Square } from "lucide-react";
import { useTranslation } from "react-i18next";
import { detectLanguage } from "../../../shared/language";
import { isChineseUi } from "@/i18n/ui";

function localeOf(tag: string) {
  try { return new Intl.Locale(tag.replaceAll("_", "-")); }
  catch { return undefined; }
}

function matchesLanguage(voice: SpeechSynthesisVoice, target: Intl.Locale) {
  const locale = localeOf(voice.lang);
  return locale?.language === target.language &&
    (target.language !== "zh" || locale.maximize().script === target.maximize().script);
}

export default function SpeechPreview({ voices, voiceId, rate }: { voices: SpeechSynthesisVoice[]; voiceId: string; rate: number }) {
  const { t, i18n } = useTranslation();
  const [text, setText] = useState(() => t("v3.speechPreview.example"));
  const [language, setLanguage] = useState("");
  const [status, setStatus] = useState<"idle" | "starting" | "playing">("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [retrySystem, setRetrySystem] = useState(false);
  const current = useRef<{ utterance: SpeechSynthesisUtterance; timer: number }>(null);
  const speech = window.speechSynthesis;
  const supported = Boolean(speech && typeof window.SpeechSynthesisUtterance === "function");
  const uiLanguage = i18n.resolvedLanguage ?? "en";
  const languageNames = new Intl.DisplayNames([uiLanguage], { type: "language" });
  const languages = [...new Set(["zh-CN", "zh-TW", "en", uiLanguage,
    ...voices.flatMap(voice => localeOf(voice.lang)?.baseName ?? [])])];
  const label = (tag: string) => languageNames.of(tag) ?? tag;

  useEffect(() => () => {
    if (!current.current) return;
    window.clearTimeout(current.current.timer);
    current.current = null;
    speech?.cancel();
  }, [speech]);

  function stop() {
    if (!current.current) return;
    window.clearTimeout(current.current.timer);
    current.current = null;
    speech.cancel();
    setStatus("idle");
  }

  function play(useSystemVoice = false) {
    const sample = text.trim();
    if (!sample || !supported || current.current) return;
    // iOS can populate the voice list after the settings page first renders.
    const available = speech.getVoices();
    const preferred = available.find(voice => voice.voiceURI === voiceId);
    const detected = detectLanguage(sample) ?? (/\p{Script=Han}/u.test(sample)
      ? uiLanguage === "yue" ? "zh-HK" : isChineseUi(uiLanguage) ? uiLanguage : "zh-CN"
      : undefined);
    const locale = localeOf(language || detected || preferred?.lang || uiLanguage) ?? new Intl.Locale("en");
    const matching = available.filter(voice => matchesLanguage(voice, locale));
    const chosen = !useSystemVoice && (preferred && matching.includes(preferred) ? preferred
      : matching.find(voice => voice.localService && localeOf(voice.lang)?.baseName === locale.baseName)
      ?? matching.find(voice => voice.localService) ?? matching.find(voice => voice.default) ?? matching[0]);
    const unavailable = !!voiceId && !preferred;
    const mismatch = !!preferred && !matching.includes(preferred);
    const utterance = new SpeechSynthesisUtterance(sample);
    if (chosen) utterance.voice = chosen;
    utterance.lang = chosen ? chosen.lang : locale.baseName;
    utterance.rate = rate;
    utterance.volume = 1;
    setNotice(useSystemVoice ? t("v3.speechPreview.usingSystem", { language: label(locale.baseName) })
      : mismatch || unavailable ? t("v3.speechPreview.voiceFallback", { language: label(locale.baseName) })
      : available.length && !matching.length ? t("v3.speechPreview.missingVoice", { language: label(locale.baseName) }) : "");

    function finish(problem = "") {
      if (current.current?.utterance !== utterance) return;
      window.clearTimeout(current.current.timer);
      current.current = null;
      setStatus("idle");
      setError(problem);
      setRetrySystem(!!chosen);
    }
    utterance.onstart = () => {
      if (current.current?.utterance !== utterance) return;
      window.clearTimeout(current.current.timer);
      setStatus("playing");
    };
    utterance.onend = () => finish();
    utterance.onerror = event => finish(event.error === "language-unavailable" || event.error === "voice-unavailable"
      ? "languageUnavailable" : "failed");
    setError("");
    setRetrySystem(false);
    setStatus("starting");
    const timer = window.setTimeout(() => {
      finish("startTimeout");
      speech.cancel();
    }, 5000);
    current.current = { utterance, timer };
    try {
      if (speech.paused) speech.resume();
      // Keep the call inside the tap handler for Safari's user-activation requirement.
      speech.speak(utterance);
    } catch { finish("failed"); }
  }

  const active = status !== "idle";
  return <div className="form-stack">
    <label>{t("v3.speechPreview.language")}<select value={language} onChange={event => { stop(); setLanguage(event.target.value); }}>
      <option value="">{t("v3.speechPreview.autoLanguage")}</option>
      {languages.map(tag => <option key={tag} value={tag}>{label(tag)}</option>)}
    </select></label>
    <label>{t("v3.speechPreview.text")}<textarea rows={3} maxLength={500} value={text}
      onChange={event => setText(event.target.value)} /></label>
    <div className="control-row">
      <button type="button" disabled={!supported || (!active && !text.trim())} onClick={() => active ? stop() : play()}>
        {active ? <Square size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
        {t(active ? "v3.speechPreview.stop" : "v3.speechPreview.play")}
      </button>
      {retrySystem && <button type="button" disabled={!text.trim()} onClick={() => play(true)}>{t("v3.speechPreview.retrySystem")}</button>}
    </div>
    <div className="form-stack" aria-live="polite">
      {active && <p className="muted">{t(`v3.speechPreview.${status}`)}</p>}
      {notice && <p className="muted">{notice}</p>}
    </div>
    {!supported && <p className="muted">{t("v3.speechPreview.unsupported")}</p>}
    {error && <p className="notice error" role="alert">{t(`v3.speechPreview.${error}`)}</p>}
  </div>;
}
