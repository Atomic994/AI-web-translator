export interface SSEEvent { event: string; data: string }

export async function* readSSE(body: ReadableStream<Uint8Array>): AsyncGenerator<SSEEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let event = "message";
  let data: string[] = [];
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      buffer += decoder.decode(chunk.value, { stream: !chunk.done });
      let newline: number;
      while ((newline = buffer.search(/[\r\n]/)) !== -1) {
        if (!chunk.done && newline === buffer.length - 1 && buffer[newline] === "\r") break;
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + (buffer.slice(newline, newline + 2) === "\r\n" ? 2 : 1));
        if (!line) {
          if (data.length) yield { event, data: data.join("\n") };
          event = "message";
          data = [];
          size = 0;
          continue;
        }
        const colon = line.indexOf(":");
        const field = colon < 0 ? line : line.slice(0, colon);
        const fieldValue = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
        if (field === "event") event = fieldValue;
        if (field === "data") {
          size += fieldValue.length;
          if (size > 1_048_576) throw new Error("sse_event_too_large");
          data.push(fieldValue);
        }
      }
      if (buffer.length > 1_048_576) throw new Error("sse_line_too_large");
      if (chunk.done) break;
    }
  } finally {
    // A terminal event ends the caller's work even if the browser is still tearing down the transport.
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
