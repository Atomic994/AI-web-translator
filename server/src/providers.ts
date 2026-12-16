import { z } from "zod";
import { protocols, type Protocol, type PublicModel } from "../../shared/contracts.ts";
import { readSSE } from "../../shared/sse.ts";
import { Fault, type Runtime } from "./common.ts";
import { decryptSecret } from "./security.ts";

export const protocolSchema = z.enum(protocols);
export const capabilitySchema = z.strictObject({
  streaming: z.boolean(), systemInstruction: z.boolean(), supportsUsage: z.boolean(),
  vision: z.boolean(), reasoningControl: z.boolean(),
  completionTokenField: z.enum(["auto", "max_tokens", "max_completion_tokens"]).optional(),
});
export const capabilities = { streaming: true, systemInstruction: true, supportsUsage: true, vision: false, reasoningControl: false };
export interface Provider {
  id: string; name: string; protocol: Protocol; base_url: string; secret: string | null; enabled: number; timeout_ms: number;
}
export interface Model {
  id: string; provider_id: string; upstream_model: string; display_name: string; max_input: number; max_output: number; capabilities: string;
}
export interface Resolved extends Model {
  secret: string | null; protocol: Protocol; base_url: string; timeout_ms: number;
}
export function publicModel(row: Model): PublicModel {
  return { id: row.id, displayName: row.display_name, maxInput: row.max_input, maxOutput: row.max_output,
    capabilities: { ...capabilities, ...JSON.parse(row.capabilities) } };
}

export function baseURL(value: string) {
  let url: URL;
  try { url = new URL(value); } catch { throw new Fault(400, "invalid_upstream"); }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.search || url.hash ||
      /%|\\/.test(url.pathname) || url.hostname.endsWith(".")) throw new Fault(400, "invalid_upstream");
  return url;
}
export function endpoint(base: string, protocol: Protocol, suffix: string) {
  const url = baseURL(base);
  const path = url.pathname.replace(/\/+$/, "");
  url.pathname = (path || (protocol === "google_gemini_content" ? "/v1beta" : "/v1")) + suffix;
  return url;
}
const official = ["https://api.openai.com", "https://api.anthropic.com", "https://generativelanguage.googleapis.com",
  "https://aip.baidubce.com", "https://vision.googleapis.com", "https://api.ocr.space", "https://api.mistral.ai"];
export function workerEgress(origins = "") {
  const allowed = new Set([...official, ...origins.split(",").map(value => value.trim()).filter(Boolean)]);
  return (url: URL) => {
    if (url.protocol !== "https:" || url.port || !url.hostname.includes(".") || /^[\d.]+$/.test(url.hostname)
        || url.hostname.includes(":") || /(?:^|\.)(localhost|local|internal|lan|home|arpa)$/.test(url.hostname)
        || !allowed.has(url.origin)) throw new Fault(400, "upstream_origin_denied");
  };
}
async function checkedFetch(rt: Runtime, url: URL, headers: Headers, signal: AbortSignal, payload?: object) {
  rt.validateUpstream(url);
  const response = await rt.upstream(url, {
    method: payload ? "POST" : "GET", redirect: "manual", headers, signal,
    body: payload ? JSON.stringify(payload) : undefined,
  });
  if (!response.ok || !response.body) {
    void response.body?.cancel().catch(() => {});
    throw new Fault(502, "upstream_rejected");
  }
  return response;
}

async function headers(rt: Runtime, row: Pick<Provider, "id" | "secret" | "protocol">, isStream = false) {
  if (!row.secret) throw new Fault(503, "provider_key_missing");
  const result = new Headers({ "Content-Type": "application/json", Accept: isStream ? "text/event-stream" : "application/json" });
  let key: string;
  try { key = await decryptSecret(rt.masterKey, row.id, row.secret); } catch { throw new Fault(503, "provider_key_unavailable"); }
  if (row.protocol === "anthropic_messages") {
    result.set("x-api-key", key);
    result.set("anthropic-version", "2023-06-01");
  } else if (row.protocol === "google_gemini_content") {
    result.set("x-goog-api-key", key);
  } else {
    result.set("Authorization", `Bearer ${key}`);
  }
  return result;
}

async function boundedText(bodyStream: ReadableStream<Uint8Array>) {
  const reader = bodyStream.getReader();
  const decoder = new TextDecoder();
  let body = "";
  let size = 0;
  try {
    for (;;) {
      const item = await reader.read();
      if (item.done) break;
      size += item.value.length;
      if (size > 1_048_576) throw new Fault(502, "upstream_response_too_large");
      body += decoder.decode(item.value, { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  return body + decoder.decode();
}

export async function discoverModels(rt: Runtime, row: Provider) {
  const result = await checkedFetch(rt, endpoint(row.base_url, row.protocol, "/models"),
    await headers(rt, row), AbortSignal.timeout(Math.min(12_000, row.timeout_ms)));
  try {
    const parsed = JSON.parse(await boundedText(result.body!));
    const rows = row.protocol === "google_gemini_content" ? parsed.models : parsed.data;
    if (!Array.isArray(rows)) throw new Error("invalid_models");
    return [...new Set<string>(rows.flatMap(item => {
      if (typeof item?.id === "string") return [item.id];
      if (typeof item?.name === "string") return [item.name.replace(/^models\//, "")];
      return [];
    }))].filter(name => name.length <= 200).slice(0, 500);
  } catch (error) {
    if (error instanceof Fault) throw error;
    throw new Fault(502, "upstream_model_list_invalid");
  }
}

type Finish = "stop" | "truncated" | "blocked";
export type ProviderEvent = { type: "delta"; text: string } |
  { type: "usage"; inputTokens?: number; outputTokens?: number } | { type: "finish"; reason: Finish };

function usage(input: unknown, output: unknown): ProviderEvent {
  return { type: "usage", inputTokens: Number.isSafeInteger(input) && Number(input) >= 0 ? Number(input) : undefined,
    outputTokens: Number.isSafeInteger(output) && Number(output) >= 0 ? Number(output) : undefined };
}
function finish(reason: string): ProviderEvent {
  return { type: "finish", reason: ["length", "max_tokens", "MAX_TOKENS", "max_output_tokens"].includes(reason)
    ? "truncated" : ["stop", "stop_sequence", "end_turn", "STOP", "completed"].includes(reason) ? "stop" : "blocked" };
}

export interface VisionImage { mimeType: "image/png" | "image/jpeg"; base64: string }

export async function* generate(rt: Runtime, row: Resolved, system: string, user: string, signal: AbortSignal,
  image?: VisionImage): AsyncGenerator<ProviderEvent> {
  const config = publicModel(row).capabilities;
  const { base_url: base, protocol, upstream_model: model, max_output: max } = row;
  const stream = config.streaming;
  const content = config.systemInstruction ? user : `${system}\n\n<sourcedata>\n${user}\n</sourcedata>`;
  const dataUrl = image ? `data:${image.mimeType};base64,${image.base64}` : "";
  let url: URL;
  let body: object;
  if (protocol === "openai_completions") {
    url = endpoint(base, protocol, "/chat/completions");
    const tokenField = config.completionTokenField && config.completionTokenField !== "auto" ? config.completionTokenField
      : url.origin === "https://api.openai.com" ? "max_completion_tokens" : "max_tokens";
    body = { model, stream, [tokenField]: max, ...(stream && config.supportsUsage ? { stream_options: { include_usage: true } } : {}),
      messages: [...(config.systemInstruction ? [{ role: "system", content: system }] : []),
        { role: "user", content: image ? [{ type: "text", text: content }, { type: "image_url", image_url: { url: dataUrl } }] : content }] };
  } else if (protocol === "openai_responses") {
    url = endpoint(base, protocol, "/responses");
    body = { model, stream, store: false, max_output_tokens: max,
      input: image ? [{ role: "user", content: [{ type: "input_text", text: content }, { type: "input_image", image_url: dataUrl }] }] : content,
      ...(config.systemInstruction ? { instructions: system } : {}) };
  } else if (protocol === "anthropic_messages") {
    url = endpoint(base, protocol, "/messages");
    body = { model, stream, max_tokens: max,
      messages: [{ role: "user", content: image ? [
        { type: "image", source: { type: "base64", media_type: image.mimeType, data: image.base64 } },
        { type: "text", text: content },
      ] : content }],
      ...(config.systemInstruction ? { system } : {}) };
  } else {
    url = endpoint(base, protocol, `/models/${encodeURIComponent(model.replace(/^models\//, ""))}:${stream ? "streamGenerateContent" : "generateContent"}`);
    if (stream) url.searchParams.set("alt", "sse");
    body = { contents: [{ role: "user", parts: [
      ...(image ? [{ inlineData: { mimeType: image.mimeType, data: image.base64 } }] : []), { text: content },
    ] }], generationConfig: { maxOutputTokens: max },
      ...(config.systemInstruction ? { systemInstruction: { parts: [{ text: system }] } } : {}) };
  }
  const response = await checkedFetch(rt, url, await headers(rt, { ...row, id: row.provider_id }, stream), signal, body);
  if (stream && !response.headers.get("Content-Type")?.includes("text/event-stream")) {
    void response.body?.cancel().catch(() => {});
    throw new Fault(502, "upstream_stream_expected");
  }

  let terminal: ProviderEvent | undefined;
  const frames = stream ? readSSE(response.body!) : [{ event: "json", data: await boundedText(response.body!) }];
  for await (const frame of frames) {
    if (frame.data === "[DONE]") {
      if (terminal) yield terminal;
      return;
    }
    const value = JSON.parse(frame.data);
    if (value.error || frame.event === "error" || value.type === "response.failed") throw new Fault(502, "upstream_error");
    let delta: string | undefined;
    let nextFinish: string | undefined;
    switch (protocol) {
      case "openai_completions": {
        const choice = value.choices?.[0];
        delta = stream ? choice?.delta?.content : choice?.message?.content;
        nextFinish = choice?.finish_reason;
        if (value.usage) yield usage(value.usage.prompt_tokens, value.usage.completion_tokens);
        break;
      }
      case "openai_responses": {
        const events = value.response ?? value;
        if (value.type === "response.output_text.delta") delta = value.delta;
        if (!stream) delta = value.output?.filter((item: { type: string }) => item.type === "message")
          .flatMap((item: { content: { type: string; text: string }[] }) => item.content)
          .filter((item: { type: string }) => item.type === "output_text").map((item: { text: string }) => item.text).join("");
        if (events.usage) yield usage(events.usage.input_tokens, events.usage.output_tokens);
        if (value.type === "response.completed" || value.type === "response.incomplete" || !stream) {
          nextFinish = events.status === "incomplete" ? events.incomplete_details?.reason ?? "incomplete" : events.status;
        }
        break;
      }
      case "anthropic_messages": {
        if (value.delta?.type === "text_delta") delta = value.delta.text;
        if (value.type === "content_block_start" && value.content_block?.type === "text") delta = value.content_block.text;
        if (!stream) delta = value.content?.filter((item: { type: string }) => item.type === "text")
          .map((item: { text: string }) => item.text).join("");
        const counters = value.usage ?? value.message?.usage;
        if (counters) yield usage(counters.input_tokens, counters.output_tokens);
        nextFinish = value.delta?.stop_reason ?? value.stop_reason;
        break;
      }
      case "google_gemini_content": {
        const candidate = value.candidates?.[0];
        delta = candidate?.content?.parts?.filter((part: { thought?: boolean }) => !part.thought)
          .map((part: { text?: string }) => part.text ?? "").join("");
        nextFinish = candidate?.finishReason ?? value.promptFeedback?.blockReason;
        const counters = value.usageMetadata;
        if (counters) yield usage(counters.promptTokenCount, counters.candidatesTokenCount);
        break;
      }
    }
    if (typeof delta === "string" && delta.length) yield { type: "delta", text: delta };
    if (typeof nextFinish === "string") terminal = finish(nextFinish);
    if (value.type === "message_stop" || value.type === "response.completed" || value.type === "response.incomplete") {
      if (terminal) yield terminal;
      return;
    }
  }
  if (terminal && (!stream || protocol === "google_gemini_content")) yield terminal;
}
