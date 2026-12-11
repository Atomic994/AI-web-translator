import {
  imageInfo, MAX_DOCUMENT_CHARS, MAX_DOCX_BYTES, MAX_IMAGE_BYTES, MAX_PDF_BYTES, MAX_PDF_PAGES, MAX_TEXT_BYTES, ocrLanguages,
} from "../../../shared/fileLimits";

function textLimit(text: string) {
  if (!text.trim()) throw new Error("no_file_text");
  if ([...text].length > MAX_DOCUMENT_CHARS) throw new Error("document_too_long");
  return text;
}

async function docxText(file: File, signal: AbortSignal) {
  const { BlobReader, ZipReader } = await import("@zip.js/zip.js");
  const zip = new ZipReader(new BlobReader(file), { useWebWorkers: false });
  try {
    let entries = 0;
    let total = 0;
    const names = new Set<string>();
    const parts = new Map<string, string>();
    const required = ["word/document.xml", "[Content_Types].xml"];
    for await (const entry of zip.getEntriesGenerator()) {
      signal.throwIfAborted();
      const name = entry.filename.toLowerCase();
      if (++entries > 200 || names.has(name) || /(?:^\/|^[a-z]:|\\|(?:^|\/)\.\.(?:\/|$))/.test(name) ||
          /vbaproject|vbadata|(?:^|\/)(?:activex|embeddings)\//.test(name) || entry.encrypted) {
        throw new Error("unsafe_docx");
      }
      names.add(name);
      total += entry.uncompressedSize;
      if (total > 20 * 1024 * 1024 || (entry.uncompressedSize > 512 * 1024 && entry.uncompressedSize > 200 * entry.compressedSize)) {
        throw new Error("unsafe_docx");
      }
      if (entry.directory || !required.includes(entry.filename)) continue;
      const limit = entry.filename === "word/document.xml" ? 2 * 1024 * 1024 : 96 * 1024;
      if (entry.uncompressedSize > limit) throw new Error("unsafe_docx");
      const decoder = new TextDecoder("utf-8", { fatal: true });
      let xml = "";
      let size = 0;
      await entry.getData(new WritableStream<Uint8Array>({
        write(bytes) {
          signal.throwIfAborted();
          size += bytes.byteLength;
          if (size > limit) throw new Error("unsafe_docx");
          xml += decoder.decode(bytes, { stream: true });
        },
      }), { checkSignature: true, signal, useWebWorkers: false });
      xml += decoder.decode();
      if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) throw new Error("unsafe_docx");
      parts.set(entry.filename, xml);
    }
    const contentTypes = parts.get("[Content_Types].xml");
    const document = parts.get("word/document.xml");
    if (!document || !contentTypes || /macroenabled|vbaproject|oleobject|activex/i.test(contentTypes) ||
      !contentTypes.includes("wordprocessingml.document.main+xml")) throw new Error("unsafe_docx");
    const xml = new DOMParser().parseFromString(document, "application/xml");
    if (xml.querySelector("parsererror")) throw new Error("invalid_file");
    const namespace = xml.documentElement.namespaceURI;
    if (!["http://schemas.openxmlformats.org/wordprocessingml/2006/main", "http://purl.oclc.org/ooxml/wordprocessingml/main"].includes(namespace ?? "")) {
      throw new Error("invalid_file");
    }
    const body = xml.getElementsByTagNameNS(namespace, "body")[0];
    if (!body) throw new Error("invalid_file");
    const paragraphs = Array.from(body.getElementsByTagNameNS(namespace, "p"), paragraph => {
      let value = "";
      for (const node of paragraph.getElementsByTagNameNS(namespace, "*")) {
        if (node.localName === "t") value += node.textContent ?? "";
        if (node.localName === "tab") value += "\t";
        if (["br", "cr"].includes(node.localName)) value += "\n";
      }
      return value;
    });
    return textLimit(paragraphs.join("\n\n"));
  } finally {
    await zip.close();
  }
}

async function pdfText(bytes: ArrayBuffer, signal: AbortSignal) {
  if (!new TextDecoder().decode(bytes.slice(0, 8)).startsWith("%PDF-")) throw new Error("invalid_file");
  const [pdf, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  signal.throwIfAborted();
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdf.getDocument({
    data: new Uint8Array(bytes),
    cMapUrl: new URL("/assets/pdf-v6/cmaps/", location.origin).href,
    cMapPacked: true,
    useWorkerFetch: true,
    useWasm: false,
    useSystemFonts: false,
    disableFontFace: true,
    stopAtErrors: true,
    enableXfa: false,
    maxImageSize: 0,
  });
  const stop = () => void task.destroy().catch(() => {});
  signal.addEventListener("abort", stop, { once: true });
  try {
    const document = await task.promise;
    if (document.numPages > MAX_PDF_PAGES) throw new Error("too_many_pdf_pages");
    const pages: string[] = [];
    let size = 0;
    for (let index = 1; index <= document.numPages; index++) {
      signal.throwIfAborted();
      const page = await document.getPage(index);
      const reader = page.streamTextContent().getReader();
      let text = "";
      try {
        for (;;) {
          signal.throwIfAborted();
          const { value, done } = await reader.read();
          if (done) break;
          for (const item of value.items) {
            if (!("str" in item)) continue;
            const whitespace = item.hasEOL ? "\n" : " ";
            size += [...item.str].length + whitespace.length;
            if (size > MAX_DOCUMENT_CHARS) throw new Error("document_too_long");
            text += item.str + whitespace;
          }
        }
      } finally {
        void reader.cancel().catch(() => {});
        reader.releaseLock();
        page.cleanup();
      }
      pages.push(text.trim());
    }
    return textLimit(pages.join("\n\n"));
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") throw new Error("encrypted_pdf");
    throw error;
  } finally {
    signal.removeEventListener("abort", stop);
    await task.destroy().catch(() => {});
  }
}

export async function readDocument(file: File, cancellation: AbortSignal) {
  const extension = file.name.split(".").pop()?.toLowerCase();
  const signal = AbortSignal.any([cancellation, AbortSignal.timeout(45_000)]);
  const limit = extension === "docx" ? MAX_DOCX_BYTES : extension === "pdf" ? MAX_PDF_BYTES : MAX_TEXT_BYTES;
  if (!extension || !["txt", "md", "docx", "pdf"].includes(extension)) throw new Error("unsupported_file");
  if (!file.size || file.size > limit) throw new Error("file_size");
  if (extension === "docx") return docxText(file, signal);
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  if (extension === "pdf") return pdfText(bytes, signal);
  return textLimit(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

export async function recognizeImage(file: Blob, language: string, cancellation: AbortSignal, progress: (percent: number) => void) {
  if (!file.size || file.size > MAX_IMAGE_BYTES) throw new Error("file_size");
  if (!ocrLanguages.some(item => item.id === language)) throw new Error("unsupported_file");
  const signal = AbortSignal.any([cancellation, AbortSignal.timeout(90_000)]);
  const bytes = await file.arrayBuffer();
  const info = imageInfo(bytes);
  signal.throwIfAborted();
  const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/" + info.kind }));
  const canvas = document.createElement("canvas");
  try {
    if (bitmap.width * bitmap.height > 12_000_000) throw new Error("image_dimensions");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("invalid_image");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0);
  } finally {
    bitmap.close();
  }
  try {
    const { createWorker } = await import("tesseract.js");
    signal.throwIfAborted();
    const origin = new URL("/assets/ocr-v7/", location.origin).href;
    return await new Promise<string>((resolve, reject) => {
      const stop = () => reject(signal.reason);
      let terminate: (() => Promise<unknown>) | undefined;
      signal.addEventListener("abort", stop, { once: true });
      createWorker(language.split("+"), 1, {
        workerPath: origin + "worker.min.js",
        corePath: origin,
        langPath: origin.slice(0, -1),
        workerBlobURL: false,
        cacheMethod: "none",
        logger: event => {
          if (!signal.aborted && event.status === "recognizing text") progress(Math.round(event.progress * 100));
        },
        errorHandler: reject,
      }).then(async worker => {
        terminate = () => worker.terminate();
        signal.throwIfAborted();
        const result = await worker.recognize(canvas);
        resolve(textLimit(result.data.text));
      }).catch(reject).finally(() => {
        signal.removeEventListener("abort", stop);
        void terminate?.().catch(() => {});
      });
      signal.addEventListener("abort", () => void terminate?.().catch(() => {}), { once: true });
    });
  } finally {
    canvas.width = canvas.height = 0;
  }
}
