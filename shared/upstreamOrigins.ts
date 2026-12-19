import {
  ALIYUN_OCR_ENDPOINT,
  BAIDU_OCR_ENDPOINT,
  GOOGLE_VISION_ENDPOINT,
  MATHPIX_OCR_ENDPOINT,
  MISTRAL_OCR_ENDPOINT,
  OCR_SPACE_ENDPOINT,
  TENCENT_OCR_ENDPOINT,
  TEXTIN_OCR_ENDPOINT,
} from "./dedicatedOcr.ts";
import { speechPresets } from "./speech.ts";

export interface BuiltinUpstreamOrigin {
  origin: string;
  label: string;
}

const builtinDefinitions: BuiltinUpstreamOrigin[] = [
  { origin: "https://api.openai.com", label: "OpenAI" },
  { origin: "https://api.anthropic.com", label: "Anthropic" },
  { origin: "https://generativelanguage.googleapis.com", label: "Google Gemini" },
  { origin: new URL(GOOGLE_VISION_ENDPOINT).origin, label: "Google Cloud Vision" },
  { origin: new URL(BAIDU_OCR_ENDPOINT).origin, label: "Baidu OCR" },
  { origin: new URL(TENCENT_OCR_ENDPOINT).origin, label: "Tencent Cloud OCR" },
  { origin: new URL(ALIYUN_OCR_ENDPOINT).origin, label: "Alibaba Cloud OCR" },
  { origin: new URL(TEXTIN_OCR_ENDPOINT).origin, label: "TextIn" },
  { origin: new URL(MATHPIX_OCR_ENDPOINT).origin, label: "Mathpix" },
  { origin: new URL(OCR_SPACE_ENDPOINT).origin, label: "OCR.Space" },
  { origin: new URL(MISTRAL_OCR_ENDPOINT).origin, label: "Mistral OCR" },
  { origin: new URL(speechPresets.elevenlabs.endpoint).origin, label: "ElevenLabs" },
  { origin: new URL(speechPresets.tencent.endpoint).origin, label: "Tencent Cloud ASR" },
];

export const BUILTIN_UPSTREAM_ORIGINS: readonly BuiltinUpstreamOrigin[] = builtinDefinitions.filter(
  (item, index) => builtinDefinitions.findIndex(candidate => candidate.origin === item.origin) === index,
);
export const BUILTIN_UPSTREAM_ORIGIN_SET = new Set(BUILTIN_UPSTREAM_ORIGINS.map(item => item.origin));

export function isPublicHttpsOrigin(url: URL) {
  const host = url.hostname;
  return url.protocol === "https:" && !url.port && !url.username && !url.password && !url.search && !url.hash
    && host.includes(".") && !host.endsWith(".") && !host.includes("*") && !host.includes(":")
    && !/^[\d.]+$/.test(host) && !/[^a-z0-9.-]/i.test(host)
    && !/(?:^|\.)(localhost|local|internal|lan|home|arpa)$/.test(host);
}

export function normalizeOriginList(origins = "") {
  const normalized: string[] = [];
  for (const value of origins.split(",")) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    try {
      const url = new URL(trimmed);
      if (isPublicHttpsOrigin(url) && !normalized.includes(url.origin)) normalized.push(url.origin);
    } catch {
      // Ignore malformed deployment entries instead of breaking every request.
    }
  }
  return normalized;
}
