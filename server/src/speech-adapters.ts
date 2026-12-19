import {
  speechFormats, speechLanguage, type SpeechMime, type SpeechProvider, type SpeechResult,
} from "../../shared/speech.ts";
import { Fault, type Runtime } from "./common.ts";
import { readSpeechBytes, type SpeechAudio } from "./speech-audio.ts";

const tencentLanguages = "zh en yue ja ko vi ms id fil th pt tr ar es hi fr de".split(" ");
const mistralLanguages = ("ar bn bg my ca zh cs da nl en et tl fi fr de el gu hi hu is id it ja kn km ko lv lt " +
  "lb mk ms ml mt mr no or fa pl pt pa ro ru sr sk sl es sv ta te th tr uk vi").split(" ");
const openAiLanguages = ("af ar hy az be bs bg ca zh hr cs da nl en et fi fr gl de el he hi hu is id it ja kn kk ko " +
  "lv lt mk ms mr mi ne no fa pl pt ro ru sr sk sl es sw sv tl ta th tr uk ur vi cy").split(" ");

export function speechProviderCapabilities(provider: SpeechProvider) {
  const formats: SpeechMime[] = provider === "tencent" || provider === "mistral"
    ? ["audio/wav"] : [...speechFormats];
  const languages = { compatible: null, openai: openAiLanguages, mistral: mistralLanguages,
    elevenlabs: null, tencent: tencentLanguages }[provider];
  return { formats, languages, auto: provider !== "tencent" };
}

export type SpeechAdapter = {
  provider: SpeechProvider;
  endpoint: string;
  model: string;
  key: string | null;
  secondary: string | null;
  languageHints: boolean;
  cantoneseHint: boolean;
  disableVendorLogging: boolean;
};

export function compatibleEndpoint(value: string) {
  let url: URL;
  try { url = new URL(value); } catch { throw new Fault(400, "invalid_upstream"); }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.hash || url.search ||
      /%2f|%5c/i.test(url.pathname)) throw new Fault(400, "invalid_upstream");
  const path = url.pathname.replace(/\/+$/, "");
  if (path.endsWith("/v1/audio/transcriptions")) url.pathname = path;
  else if (path.endsWith("/v1")) url.pathname = path + "/audio/transcriptions";
  else throw new Fault(400, "invalid_upstream");
  return url;
}

function languageHint(adapter: SpeechAdapter, source: string) {
  const language = speechLanguage(source);
  const { languages } = speechProviderCapabilities(adapter.provider);
  if (adapter.provider === "tencent") {
    if (!languages?.includes(language)) throw new Fault(400, "speech_language_required");
    return language;
  }
  if (!adapter.languageHints || (language === "yue" && !adapter.cantoneseHint)) return undefined;
  return language && (!languages || languages.includes(language)) ? language : undefined;
}

const encoder = new TextEncoder();
const hex = (value: ArrayBuffer) => Array.from(new Uint8Array(value), byte => byte.toString(16).padStart(2, "0")).join("");
const sha256 = async (value: string) => hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
async function hmac(key: BufferSource, value: string) {
  const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(value));
}

function base64(bytes: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

async function tencentRequest(url: URL, adapter: SpeechAdapter, audio: SpeechAudio, hint: string, now: number) {
  if (audio.mime !== "audio/wav" || audio.channels !== 1 || audio.rate !== 16000) throw new Fault(400, "speech_format");
  if (Math.ceil(audio.bytes.byteLength / 3) * 4 > 3_000_000) throw new Fault(413, "speech_too_large");
  const data = JSON.stringify({
    ProjectId: 0, SubServiceType: 2, EngSerViceType: "16k_" + hint, SourceType: 1, VoiceFormat: "wav",
    Data: base64(audio.bytes), DataLen: audio.bytes.byteLength,
  });
  const contentType = "application/json; charset=utf-8";
  const timestamp = Math.floor(now / 1000);
  const date = new Date(now).toISOString().slice(0, 10);
  const scope = date + "/asr/tc3_request";
  const signedHeaders = "content-type;host";
  const canonicalHeaders = "content-type:" + contentType + "\nhost:" + url.host + "\n";
  const canonical = ["POST", "/", "", canonicalHeaders, signedHeaders, await sha256(data)].join("\n");
  const toSign = ["TC3-HMAC-SHA256", timestamp, scope, await sha256(canonical)].join("\n");
  const dateKey = await hmac(encoder.encode("TC3" + adapter.secondary), date);
  const serviceKey = await hmac(dateKey, "asr");
  const signingKey = await hmac(serviceKey, "tc3_request");
  const signature = hex(await hmac(signingKey, toSign));
  const authorization = "TC3-HMAC-SHA256 Credential=" + adapter.key + "/" + scope +
    ", SignedHeaders=" + signedHeaders + ", Signature=" + signature;
  return { headers: { "Content-Type": contentType, "X-TC-Action": "SentenceRecognition", "X-TC-Version": "2019-06-14",
    "X-TC-Timestamp": String(timestamp), Authorization: authorization }, body: data };
}

export async function prepareSpeechRequest(adapter: SpeechAdapter, audio: SpeechAudio, source: string, now = Date.now()) {
  const url = new URL(adapter.endpoint);
  const hint = languageHint(adapter, source);
  if (!speechProviderCapabilities(adapter.provider).formats.includes(audio.mime)) throw new Fault(400, "speech_format");
  if (adapter.provider !== "compatible" && (!adapter.key || (adapter.provider === "tencent" && !adapter.secondary))) {
    throw new Fault(503, "speech_key_missing");
  }
  if (adapter.provider === "tencent") {
    return { url, ...await tencentRequest(url, adapter, audio, hint!, now) };
  }
  const form = new FormData();
  const headers = new Headers({ Accept: "application/json" });
  form.set("file", new Blob([audio.bytes], { type: audio.mime }), audio.filename);
  if (adapter.provider === "elevenlabs") {
    if (adapter.disableVendorLogging) url.searchParams.set("enable_logging", "false");
    headers.set("xi-api-key", adapter.key!);
    form.set("model_id", adapter.model);
    if (hint) form.set("language_code", hint);
  } else {
    if (adapter.key) headers.set("Authorization", "Bearer " + adapter.key);
    form.set("model", adapter.model);
    if (hint) form.append(adapter.provider === "openai" ? "languages[]" : "language", hint);
  }
  return { url, headers, body: form };
}

function tencentError(code: string) {
  if (/^(AuthFailure|UnauthorizedOperation)|UserNotRegistered/.test(code)) return new Fault(502, "speech_upstream_auth");
  if (/Limit|UserHasNo|ServiceIsolate/.test(code)) return new Fault(429, "speech_upstream_limit");
  if (/Contentlength|FileSize/.test(code)) return new Fault(413, "speech_too_large");
  if (/VoiceFormat|AudioDecode/.test(code)) return new Fault(400, "speech_format");
  return new Fault(502, "speech_upstream_failed");
}

function upstreamLanguage(value: unknown) {
  return typeof value === "string" && /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(value) ? value : undefined;
}

export async function transcribeSpeech(runtime: Runtime, adapter: SpeechAdapter, audio: SpeechAudio,
  source: string, signal: AbortSignal): Promise<SpeechResult> {
  const { url, headers, body } = await prepareSpeechRequest(adapter, audio, source);
  runtime.validateUpstream(url);
  signal.throwIfAborted();
  // Serialize with the platform that created the FormData. Node's DNS-pinned
  // fetch uses a separate Undici instance with its own FormData implementation.
  const outgoing = new Headers(headers);
  let payloadBody: BodyInit = body;
  if (body instanceof FormData) {
    const multipart = new Response(body);
    outgoing.set("Content-Type", multipart.headers.get("Content-Type")!);
    payloadBody = await multipart.arrayBuffer();
  }
  signal.throwIfAborted();
  const response = await runtime.upstream(url, { method: "POST", headers: outgoing, body: payloadBody, signal, redirect: "manual" });
  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    if ([401, 403].includes(response.status)) throw new Fault(502, "speech_upstream_auth");
    if ([402, 429].includes(response.status)) throw new Fault(429, "speech_upstream_limit");
    if (response.status === 413) throw new Fault(413, "speech_too_large");
    if ([415, 422].includes(response.status)) throw new Fault(400, "speech_format");
    if ([408, 504].includes(response.status)) throw new Fault(503, "speech_timeout");
    throw new Fault(502, "speech_upstream_failed");
  }
  const bytes = await readSpeechBytes(response.body, 512 * 1024, signal, new Fault(502, "speech_upstream_failed"));
  let payload;
  try { payload = JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new Fault(502, "speech_upstream_failed"); }
  let text: unknown;
  let language: string | undefined;
  if (adapter.provider === "tencent") {
    if (typeof payload?.Response?.Error?.Code === "string") throw tencentError(payload.Response.Error.Code);
    text = payload?.Response?.Result;
  } else {
    text = payload?.text;
    if (adapter.provider === "elevenlabs") {
      if (typeof payload?.language_probability !== "number" || payload.language_probability >= 0.5) {
        language = upstreamLanguage(payload?.language_code);
      }
    } else if (adapter.provider === "openai") {
      if (Array.isArray(payload?.languages) && payload.languages.length === 1) {
        language = upstreamLanguage(payload.languages[0]?.code);
      }
    } else {
      language = upstreamLanguage(payload?.language);
    }
  }
  if (typeof text !== "string") throw new Fault(502, "speech_upstream_failed");
  const transcript = text.trim();
  if (!transcript) throw new Fault(400, "speech_empty");
  if (transcript.length > 20_000) throw new Fault(502, "speech_upstream_failed");
  return { text: transcript, ...(language ? { language } : {}) };
}
