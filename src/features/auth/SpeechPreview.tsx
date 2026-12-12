import { useEffect, useRef, useState } from "react";
import { Volume2, Square } from "lucide-react";
import { useTranslation } from "react-i18next";
import { detectLanguage } from "../../../shared/language";

export default function SpeechPreview({ voice, rate }: { voice?: SpeechSynthesisVoice; rate: number }) {
  const { t, i18n } = useTranslation();
  const [text, setText] = useState(() => t("v3.speechPreview.example"));
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const current = useRef<SpeechSynthesisUtterance>(null);
  const speech = window.speechSynthesis;
  const supported = Boolean(speech && typeof window.SpeechSynthesisUtterance === "function");

  useEffect(() => () => {
    if (!current.current) return;
    current.current = null;
    speech?.cancel();
  }, [speech]);

  function toggle() {
    if (current.current) {
      current.current = null;
      speech.cancel();
      setPlaying(false);
      return;
    }
    const sample = text.trim();
    if (!sample || !supported) return;
    const utterance = new SpeechSynthesisUtterance(sample);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? detectLanguage(sample) ?? i18n.resolvedLanguage ?? "en";
    utterance.rate = rate;
    function finish(failed: boolean) {
      if (current.current !== utterance) return;
      current.current = null;
      setPlaying(false);
      setError(failed);
    }
    utterance.onend = () => finish(false);
    utterance.onerror = () => finish(true);
    setError(false);
    setPlaying(true);
    current.current = utterance;
    try { speech.speak(utterance); }
    catch { finish(true); }
  }

  return <div className="form-stack">
    <label>{t("v3.speechPreview.text")}<textarea rows={3} maxLength={500} value={text}
      onChange={event => setText(event.target.value)} /></label>
    <button className="self-start" type="button" disabled={!supported || (!playing && !text.trim())} onClick={toggle}>
      {playing ? <Square size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
      {t(playing ? "v3.speechPreview.stop" : "v3.speechPreview.play")}
    </button>
    {!supported && <p className="muted">{t("v3.speechPreview.unsupported")}</p>}
    {error && <p className="notice error" role="alert">{t("v3.speechPreview.failed")}</p>}
  </div>;
}
