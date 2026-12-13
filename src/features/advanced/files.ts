import { siteAsset } from "@/deployment";
import {
  MAX_DOCUMENT_CHARS, MAX_DOCX_BYTES, MAX_PDF_BYTES, MAX_PDF_PAGES, MAX_TEXT_BYTES, ocrLanguages,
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
    cMapUrl: new URL(siteAsset("assets/pdf-v6/cmaps/"), location.href).href,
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

async function encodePhoto(canvas: HTMLCanvasElement, signal: AbortSignal) {
  signal.throwIfAborted();
  const listener = new AbortController();
  try {
    return await new Promise<ArrayBuffer>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { signal: listener.signal });
      canvas.toBlob(blob => {
        if (signal.aborted) return;
        if (!blob) { reject(new Error("photo_prepare_failed")); return; }
        void blob.arrayBuffer().then(resolve, reject);
      });
    });
  } finally {
    listener.abort();
  }
}

export async function recognizeImage(canvas: HTMLCanvasElement, language: string, cancellation: AbortSignal, progress: (percent: number) => void) {
  const signal = AbortSignal.any([cancellation, AbortSignal.timeout(90_000)]);
  let worker: Worker | undefined;
  try {
    if (!ocrLanguages.some(item => item.id === language)) throw new Error("unsupported_file");
    const buffer = await encodePhoto(canvas, signal);
    signal.throwIfAborted();
    const origin = new URL(siteAsset("assets/ocr-v7/"), location.href).href;
    const engine = new Worker(origin + "worker.min.js");
    worker = engine;
    const langs = language.split("+");
    // Keep ownership of the pinned Tesseract.js worker from its first resource fetch.
    const job = (action: string, payload: object, transfer: Transferable[] = []) => {
      signal.throwIfAborted();
      const controller = new AbortController();
      const failure = () => new Error(action === "loadLanguage" ? "ocr_language_assets" : "ocr_assets");
      return new Promise<{ text?: unknown; confidence?: unknown }>((resolve, reject) => {
        const options = { signal: controller.signal };
        signal.addEventListener("abort", () => reject(signal.reason), options);
        engine.addEventListener("error", () => reject(failure()), options);
        engine.addEventListener("messageerror", () => reject(failure()), options);
        engine.addEventListener("message", ({ data }) => {
          if (data.jobId !== action) return;
          if (data.status === "resolve") resolve(data.data);
          else if (data.status === "reject") reject(failure());
          else if (data.data?.status === "recognizing text") progress(Math.round(data.data.progress * 100));
        }, options);
        engine.postMessage({ workerId: "image-ocr", jobId: action, action, payload }, transfer);
      }).finally(() => controller.abort());
    };
    await job("load", { options: { lstmOnly: true, corePath: origin } });
    await job("loadLanguage", { langs, options: { langPath: origin.slice(0, -1), cacheMethod: "none", lstmOnly: true } });
    await job("initialize", { langs, oem: 1 });
    signal.throwIfAborted();
    progress(0);
    const result = await job("recognize", { image: new Uint8Array(buffer), options: {}, output: { text: true } }, [buffer]);
    if (typeof result?.text !== "string") throw new Error("ocr_assets");
    return {
      text: textLimit(result.text),
      lowConfidence: typeof result.confidence === "number" && result.confidence < 60,
    };
  } finally {
    worker?.terminate();
    canvas.width = canvas.height = 0;
  }
}
