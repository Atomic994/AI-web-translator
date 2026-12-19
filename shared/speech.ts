export const speechMaxBytes = 5 * 1024 * 1024;
export const speechMaxSeconds = 30;
export const speechFormats = ["audio/mp4", "audio/webm", "audio/ogg", "audio/wav"] as const;
export type SpeechMime = typeof speechFormats[number];

export const speechPresets = {
  compatible: { name: "OpenAI-compatible", model: "", endpoint: "" },
  openai: { name: "OpenAI", model: "gpt-transcribe", endpoint: "https://api.openai.com/v1/audio/transcriptions" },
  mistral: { name: "Mistral", model: "voxtral-mini-transcribe-3-0", endpoint: "https://api.mistral.ai/v1/audio/transcriptions" },
  elevenlabs: { name: "ElevenLabs", model: "scribe_v3", endpoint: "https://api.elevenlabs.io/v1/speech-to-text" },
  tencent: { name: "Tencent Cloud", model: "SentenceRecognition", endpoint: "https://asr.tencentcloudapi.com/" },
} as const;

export type SpeechProvider = keyof typeof speechPresets;
export type SpeechDestination = "self_hosted" | "gateway" | "cloud";
export type SpeechProfile = {
  id: string;
  revision: string;
  name: string;
  provider: SpeechProvider;
  model: string;
  origin: string;
  destination: SpeechDestination;
  processor: string;
  languageHints: boolean;
  cantoneseHint: boolean;
  formats: SpeechMime[];
  auto: boolean;
  languages: string[] | null;
};
export type SpeechAdminProfile = SpeechProfile & {
  endpoint: string;
  hasKey: boolean;
  hasSecondaryKey: boolean;
  disableVendorLogging: boolean;
  testedAt: number | null;
};
export type SpeechAdminState = { activeId: string | null; services: SpeechAdminProfile[] };
export type SpeechResult = { text: string; language?: string };

export function speechLanguage(code: string) {
  if (["zh", "zh-CN", "zh-TW"].includes(code)) return "zh";
  if (/^yue(?:-|$)/.test(code)) return "yue";
  return /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(code) ? code.split("-")[0] : "";
}

export function speechMime(header: string): SpeechMime | undefined {
  const mime = header.split(";")[0].trim().toLowerCase();
  if (mime === "audio/x-wav" || mime === "audio/wave") return "audio/wav";
  return speechFormats.find(value => value === mime);
}
