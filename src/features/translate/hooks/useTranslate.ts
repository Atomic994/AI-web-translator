import { useCallback, useEffect, useRef, useState } from "react";
import type { HistoryItem, TranslationRequest } from "../../../../shared/contracts";
import { requestTranslation, type Result } from "../services/requestTranslation";

export type { Result } from "../services/requestTranslation";
export default function useTranslate() {
  const request = useRef<AbortController>(null);
  const [result, setResult] = useState<Result | null>(null);
  const stop = useCallback(() => request.current?.abort(), []);
  useEffect(() => stop, [stop]);

  const start = useCallback(async (input: TranslationRequest) => {
    stop();
    const controller = new AbortController();
    request.current = controller;
    await requestTranslation(input, controller.signal, update => {
      if (request.current === controller) setResult(update);
    });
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
