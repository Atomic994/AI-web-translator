import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, responseError } from "@/lib/api";
import type { HistoryItem, TranslationRequest } from "../../../../shared/contracts";
import { readSSE } from "../../../../shared/sse";

export interface Result {
  input: TranslationRequest; output: string; status: "running" | "done" | "cancelled" | "truncated" | "error" | "preview";
  modelName: string; modelId?: string; detected: string | null; historyId?: string; favorite?: boolean;
  failure?: ApiError; elapsed?: number; ttftMs?: number; format?: "text" | "markdown";
}
export default function useTranslate() {
  const request = useRef<AbortController>(null);
  const [result, setResult] = useState<Result | null>(null);
  const stop = useCallback(() => request.current?.abort(), []);
  useEffect(() => stop, [stop]);

  const start = useCallback(async (input: TranslationRequest) => {
    stop();
    const controller = new AbortController();
    request.current = controller;
    const started = performance.now();
    const state: Result = { input, output: "", status: "running", modelName: "", detected: null };
    let frame = 0;
    const publish = () => { if (request.current === controller) setResult({ ...state }); };
    publish();
    try {
      const response = await fetch("/api/translate", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input), signal: controller.signal, credentials: "same-origin" });
      if (response.status === 401) window.dispatchEvent(new Event("translator-session-ended"));
      if (!response.ok) throw await responseError(response);
      if (!response.body || !response.headers.get("Content-Type")?.includes("text/event-stream")) throw new ApiError(502, "upstream_disconnected");
      let received = false;
      for await (const message of readSSE(response.body)) {
        const event = JSON.parse(message.data);
        if (event.requestId !== input.requestId || request.current !== controller) continue;
        if (message.event === "meta") {
          state.modelId = event.modelId;
          state.modelName = event.modelName;
          state.detected = event.detectedLanguage;
          state.format = event.format;
          publish();
        } else if (message.event === "delta") {
          state.output += event.text;
          if (!received && state.output.trim()) { received = true; publish(); }
          else if (!frame) frame = requestAnimationFrame(() => { frame = 0; publish(); });
        } else if (["done", "error", "cancelled", "truncated"].includes(message.event)) {
          state.status = message.event as Result["status"];
          state.historyId = event.historyId;
          state.ttftMs = event.ttftMs;
          if (event.code) state.failure = new ApiError(502, event.code);
          break;
        }
      }
      if (state.status === "running") throw new ApiError(502, "upstream_disconnected");
    } catch (error) {
      state.status = controller.signal.aborted ? "cancelled" : "error";
      state.failure = error instanceof ApiError ? error : new ApiError(502, "network_error");
    } finally {
      if (frame) cancelAnimationFrame(frame);
      state.elapsed = Math.round(performance.now() - started);
      publish();
    }
  }, [stop]);
  function clear() {
    stop();
    request.current = null;
    setResult(null);
  }
  function restore(row: HistoryItem) {
    stop();
    request.current = null;
    setResult({
      input: { requestId: row.request_id, text: row.source_text, sourceLanguage: row.source_language, targetLanguage: row.target_language,
        domainId: row.domain_id, actionId: row.action_id, modelId: row.model_id },
      output: row.output_text, status: "done", modelName: row.model_name, modelId: row.model_id, detected: row.detected_language,
      historyId: row.id, favorite: Boolean(row.favorite), format: row.format,
    });
  }
  return { result, start, stop, clear, restore, setResult };
}
