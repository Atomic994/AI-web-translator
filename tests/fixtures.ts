import type { Protocol } from "../shared/contracts.ts";

export const origin = "https://translator.example";
export const mockOrigin = "https://gateway.example";
export const mockText = "你好，世界";
export const masterKey = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"; // Test databases only.
export const password = "local test fixture password only";
export const key = "fixture-key-never-used-remotely";

const frame = (value: object) => `data: ${JSON.stringify(value)}\r\n\r\n`;
export function frames(protocol: Protocol) {
  switch (protocol) {
    case "openai_completions": return [
      frame({ choices: [{ delta: { reasoning_content: "PRIVATE REASONING" } }] }),
      frame({ choices: [{ delta: { content: "你好" } }] }),
      frame({ choices: [{ delta: { content: "，世界" }, finish_reason: "stop" }] }),
      frame({ choices: [], usage: { prompt_tokens: 4, completion_tokens: 3 } }),
      "data: [DONE]\n\n",
    ];
    case "openai_responses": return [
      frame({ type: "response.reasoning_text.delta", delta: "PRIVATE REASONING" }),
      frame({ type: "response.output_text.delta", delta: "你好" }),
      frame({ type: "response.output_text.delta", delta: "，世界" }),
      frame({ type: "response.completed", response: { status: "completed", usage: { input_tokens: 4, output_tokens: 3 } } }),
    ];
    case "anthropic_messages": return [
      frame({ type: "message_start", message: { usage: { input_tokens: 4 } } }),
      frame({ type: "content_block_delta", delta: { type: "thinking_delta", thinking: "PRIVATE REASONING" } }),
      frame({ type: "content_block_delta", delta: { type: "text_delta", text: "你好" } }),
      frame({ type: "content_block_delta", delta: { type: "text_delta", text: "，世界" } }),
      frame({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 3 } }),
      frame({ type: "message_stop" }),
    ];
    case "google_gemini_content": return [
      frame({ candidates: [{ content: { parts: [{ thought: true, text: "PRIVATE REASONING" }, { text: "你好" }] } }] }),
      frame({ candidates: [{ content: { parts: [{ text: "，世界" }] }, finishReason: "STOP" }],
        usageMetadata: { promptTokenCount: 4, candidatesTokenCount: 3 } }),
    ];
  }
}
export const fixtureProgram = (path: string) => path.endsWith("/responses") ? "openai_responses"
  : path.endsWith("/messages") ? "anthropic_messages"
    : path.endsWith(":streamGenerateContent") ? "google_gemini_content" : "openai_completions";

export function fixtureResponse(path: string, signal?: AbortSignal, delay = 0) {
  if (path.endsWith("/models")) return Response.json({ data: [{ id: "fixture-model" }] });
  const chunks = frames(fixtureProgram(path));
  const encoder = new TextEncoder();
  let index = 0;
  return new Response(new ReadableStream({
    async pull(controller) {
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      if (signal?.aborted || index >= chunks.length) { controller.close(); return; }
      const bytes = encoder.encode(chunks[index++]);
      const position = bytes.findIndex(value => value > 127) + 1;
      controller.enqueue(bytes.slice(0, position));
      controller.enqueue(bytes.slice(position));
    },
  }), { headers: { "Content-Type": "text/event-stream" } });
}
