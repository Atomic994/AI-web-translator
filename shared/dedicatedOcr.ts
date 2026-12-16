import { MAX_OCR_PAGE_CHARS } from "./fileLimits.ts";

export const dedicatedOcrProviders = ["google", "baidu", "paddle", "azure", "ocrspace", "mistral"] as const;
export type DedicatedOcrProvider = typeof dedicatedOcrProviders[number];
export const ocrStrategies = ["api_only", "fallback", "collab"] as const;
export type OcrStrategy = typeof ocrStrategies[number];

export const GOOGLE_VISION_ENDPOINT = "https://vision.googleapis.com/v1/images:annotate";
export const BAIDU_OCR_ENDPOINT = "https://aip.baidubce.com/rest/2.0/ocr/v1/accurate";
export const OCR_SPACE_ENDPOINT = "https://api.ocr.space/parse/image";
export const MISTRAL_OCR_ENDPOINT = "https://api.mistral.ai/v1/ocr";
export const AZURE_READ_SUFFIX = "/vision/v3.2/read/analyze";

export interface OcrProviderInfo {
  id: DedicatedOcrProvider;
  name: string;
  zhName: string;
  enName: string;
  needsKey: boolean;
  optionalKey?: boolean;
  needsEndpoint: boolean;
  keyLabelZh: string;
  keyLabelEn: string;
  endpointLabelZh?: string;
  endpointLabelEn?: string;
  endpointPlaceholder?: string;
  zhDescription: string;
  enDescription: string;
}

export const ocrProviderInfo: Record<DedicatedOcrProvider, OcrProviderInfo> = {
  google: {
    id: "google", name: "Google Cloud Vision", zhName: "Google Cloud Vision", enName: "Google Cloud Vision",
    needsKey: true, needsEndpoint: false,
    keyLabelZh: "Google Cloud Vision API Key", keyLabelEn: "Google Cloud Vision API key",
    zhDescription: "Google Cloud Vision 文档文字识别，支持中文、拉丁语系、印刷体和多种手写文字。",
    enDescription: "Google Cloud Vision document text detection with broad Chinese, Latin, print and handwriting support.",
  },
  baidu: {
    id: "baidu", name: "Baidu OCR", zhName: "百度 OCR", enName: "Baidu OCR",
    needsKey: true, needsEndpoint: false,
    keyLabelZh: "百度 OCR API Key（千帆 Bearer）", keyLabelEn: "Baidu OCR API key (Qianfan bearer)",
    zhDescription: "百度智能云商业 OCR API，中文文档和常见票据表现较好。它与百度开源的 PaddleOCR 是两个不同产品。",
    enDescription: "Baidu Cloud commercial OCR API, strong on Chinese documents and common forms. It is separate from open-source PaddleOCR.",
  },
  paddle: {
    id: "paddle", name: "PaddleOCR", zhName: "PaddleOCR（自建服务）", enName: "PaddleOCR (self-hosted)",
    needsKey: false, optionalKey: true, needsEndpoint: true,
    keyLabelZh: "Bearer Key（可选）", keyLabelEn: "Bearer key (optional)",
    endpointLabelZh: "PaddleOCR 服务地址", endpointLabelEn: "PaddleOCR endpoint URL",
    endpointPlaceholder: "https://ocr.example.com/ocr",
    zhDescription: "百度开源的 OCR 工具，需要你自行部署兼容 PaddleX 的 /ocr 服务；不是百度智能云的商业 OCR。",
    enDescription: "Baidu's open-source OCR toolkit. Deploy your own PaddleX-compatible /ocr service; this is not Baidu Cloud's commercial OCR.",
  },
  azure: {
    id: "azure", name: "Azure AI Vision", zhName: "Azure AI Vision", enName: "Azure AI Vision",
    needsKey: true, needsEndpoint: true,
    keyLabelZh: "Azure 订阅密钥", keyLabelEn: "Azure subscription key",
    endpointLabelZh: "Azure 资源终结点", endpointLabelEn: "Azure resource endpoint",
    endpointPlaceholder: "https://your-resource.cognitiveservices.azure.com",
    zhDescription: "Microsoft Azure AI Vision Read API，使用资源终结点和订阅密钥，支持印刷体和多语言文档。",
    enDescription: "Microsoft Azure AI Vision Read API using a resource endpoint and subscription key for multilingual printed documents.",
  },
  ocrspace: {
    id: "ocrspace", name: "OCR.Space", zhName: "OCR.Space", enName: "OCR.Space",
    needsKey: true, needsEndpoint: false,
    keyLabelZh: "OCR.Space API Key", keyLabelEn: "OCR.Space API key",
    zhDescription: "OCR.Space 通用 OCR API，使用 Engine 3 自动识别多语言图片，接入简单。",
    enDescription: "OCR.Space general OCR API with Engine 3 automatic multilingual image recognition and simple key setup.",
  },
  mistral: {
    id: "mistral", name: "Mistral OCR", zhName: "Mistral OCR", enName: "Mistral OCR",
    needsKey: true, needsEndpoint: false,
    keyLabelZh: "Mistral API Key", keyLabelEn: "Mistral API key",
    zhDescription: "Mistral OCR 文档识别 API，按页返回 Markdown 风格原文，适合文档和扫描页。",
    enDescription: "Mistral OCR document API returning page-level Markdown-style source text for documents and scanned pages.",
  },
};

export function providerDisplayName(provider: DedicatedOcrProvider, chinese: boolean) {
  return chinese ? ocrProviderInfo[provider].zhName : ocrProviderInfo[provider].enName;
}

export class OcrProviderError extends Error {
  readonly code: string;
  constructor(code: string, message?: string) {
    super(message ?? code);
    this.name = "OcrProviderError";
    this.code = code;
  }
}

export interface DedicatedOcrBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DedicatedOcrParagraph {
  text: string;
  uncertain: boolean;
  confidence: number | null;
  bbox: DedicatedOcrBox | null;
}

interface OcrLine {
  text: string;
  confidence: number | null;
  bbox: DedicatedOcrBox | null;
}

type JsonObject = Record<string, unknown>;

function object(value: unknown): JsonObject | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : null;
}

function finite(value: unknown) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function confidence(value: unknown) {
  const number = finite(value);
  return number === null ? null : Math.max(0, Math.min(1, number));
}

function verticesBox(value: unknown): DedicatedOcrBox | null {
  const box = object(value);
  if (!box) return null;
  const vertices = Array.isArray(box.vertices) ? box.vertices.map(object).filter((item): item is JsonObject => Boolean(item)) : [];
  if (!vertices.length) return null;
  const xs = vertices.map(item => finite(item.x) ?? 0);
  const ys = vertices.map(item => finite(item.y) ?? 0);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function coordinateBox(value: unknown): DedicatedOcrBox | null {
  if (!Array.isArray(value)) return null;
  if ([4, 8].includes(value.length) && value.every(item => typeof item === "number" && Number.isFinite(item))) {
    const numbers = value as number[];
    const xs = numbers.filter((_, index) => index % 2 === 0);
    const ys = numbers.filter((_, index) => index % 2 === 1);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
  }
  const points = value.map(item => Array.isArray(item) && item.length >= 2
    ? { x: finite(item[0]), y: finite(item[1]) } : null).filter((item): item is { x: number | null; y: number | null } => Boolean(item));
  const xs = points.map(point => point.x).filter((item): item is number => item !== null);
  const ys = points.map(point => point.y).filter((item): item is number => item !== null);
  if (!xs.length || !ys.length) return null;
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function cleanText(value: unknown) {
  return typeof value === "string" ? value.replace(/\s+/gu, " ").trim().slice(0, MAX_OCR_PAGE_CHARS) : "";
}

function cjkBoundary(previous: string, next: string) {
  return /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]$/u.test(previous)
    && /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(next);
}

function appendToken(previous: string, next: string) {
  return previous + (cjkBoundary(previous, next) ? "" : " ") + next;
}

function paragraphUncertain(text: string, score: number | null) {
  return (score !== null && score < 0.72) || /[\uFFFD\u25A1]|\[unclear\]/iu.test(text);
}

export function groupOcrLines(lines: OcrLine[]): DedicatedOcrParagraph[] {
  const sorted = lines
    .map(line => ({ ...line, text: cleanText(line.text), bbox: line.bbox }))
    .filter(line => line.text.length > 0)
    .sort((left, right) => (left.bbox?.y ?? 0) - (right.bbox?.y ?? 0) || (left.bbox?.x ?? 0) - (right.bbox?.x ?? 0));
  const paragraphs: (DedicatedOcrParagraph & { height: number })[] = [];
  for (const line of sorted) {
    const previous = paragraphs.at(-1);
    const lineBox = line.bbox ?? { x: 0, y: 0, width: 0, height: 1 };
    const gap = lineBox.y - (previous?.bbox ? previous.bbox.y + previous.bbox.height : 0);
    const height = previous?.height ?? Math.max(lineBox.height, 1);
    const join = Boolean(previous && previous.bbox && line.bbox && gap <= height * 0.9 && gap >= -height * 0.35);
    if (join && previous?.bbox) {
      const merged = cleanText(appendToken(previous.text, line.text));
      previous.text = merged.slice(0, MAX_OCR_PAGE_CHARS);
      previous.uncertain ||= paragraphUncertain(line.text, line.confidence);
      const oldArea = previous.bbox.width * previous.bbox.height;
      const newArea = lineBox.width * lineBox.height;
      if (previous.confidence !== null && line.confidence !== null && oldArea + newArea > 0) {
        previous.confidence = (previous.confidence * oldArea + line.confidence * newArea) / (oldArea + newArea);
      } else {
        previous.confidence = null;
      }
      const x = Math.min(previous.bbox.x, lineBox.x);
      const y = Math.min(previous.bbox.y, lineBox.y);
      const right = Math.max(previous.bbox.x + previous.bbox.width, lineBox.x + lineBox.width);
      const bottom = Math.max(previous.bbox.y + previous.bbox.height, lineBox.y + lineBox.height);
      previous.bbox = { x, y, width: right - x, height: bottom - y };
    } else {
      paragraphs.push({
        text: line.text,
        uncertain: paragraphUncertain(line.text, line.confidence),
        confidence: line.confidence,
        bbox: line.bbox,
        height: Math.max(lineBox.height, 1),
      });
    }
  }
  return paragraphs.map(({ text, uncertain, confidence: score, bbox }) => ({ text, uncertain, confidence: score, bbox }));
}

function textFallback(value: unknown, uncertain: boolean): DedicatedOcrParagraph[] {
  if (typeof value !== "string") return [];
  return value.trim().split(/\n\s*\n|\r?\n/u).map(cleanText).filter(Boolean).slice(0, 500).map(text => ({
    text, uncertain: uncertain || /[\uFFFD\u25A1]|\[unclear\]/iu.test(text), confidence: null, bbox: null,
  }));
}

function stringArray(value: unknown) {
  return Array.isArray(value) ? value.map(item => typeof item === "string" ? item : "") : [];
}

function numberArray(value: unknown) {
  return Array.isArray(value) ? value.map(item => finite(item)) : [];
}

function decodeBase64(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function providerConfigReason(provider: DedicatedOcrProvider, config: { key?: string | null; endpoint?: string | null }) {
  const info = ocrProviderInfo[provider];
  if (info.needsKey && !config.key?.trim()) return "ocr_key_missing";
  if (info.needsEndpoint) {
    if (!config.endpoint?.trim()) return "ocr_endpoint_missing";
    try { normalizeOcrEndpoint(provider, config.endpoint); }
    catch { return "ocr_endpoint_invalid"; }
  }
  return null;
}

export function normalizeOcrEndpoint(provider: DedicatedOcrProvider, value: string) {
  let url: URL;
  try { url = new URL(value.trim()); }
  catch { throw new OcrProviderError("ocr_endpoint_invalid"); }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.hash) {
    throw new OcrProviderError("ocr_endpoint_invalid");
  }
  if (provider === "azure") {
    url.search = "";
    let path = url.pathname.replace(/\/+$/u, "");
    if (path.endsWith(AZURE_READ_SUFFIX)) path = path.slice(0, -AZURE_READ_SUFFIX.length);
    url.pathname = path;
    return url.href.replace(/\/+$/u, "");
  }
  if (provider !== "paddle") throw new OcrProviderError("ocr_endpoint_invalid");
  return url.href.replace(/\/+$/u, "");
}

export function googleVisionLanguageHints(language: string) {
  if (language === "chn_eng") return ["zh-Hans", "en"];
  if (language === "eng") return ["en"];
  if (language === "deu") return ["de"];
  if (language === "fra") return ["fr"];
  return [];
}

export function googleVisionRequest(base64: string, language: string) {
  const hints = googleVisionLanguageHints(language);
  return {
    requests: [{
      image: { content: base64 },
      features: [{ type: "DOCUMENT_TEXT_DETECTION", maxResults: 1 }],
      ...(hints.length ? { imageContext: { languageHints: hints } } : {}),
    }],
  };
}

export interface OcrProviderFailure {
  status?: number;
  message?: string;
}

export function googleVisionFailure(payload: unknown): OcrProviderFailure | null {
  const root = object(payload);
  if (!root) return null;
  const response = Array.isArray(root.responses) ? object(root.responses[0]) : root;
  const error = object(response?.error) ?? object(root.error);
  if (!error) return null;
  return {
    status: finite(error.code) ?? finite(error.status) ?? undefined,
    message: typeof error.message === "string" ? error.message.slice(0, 300) : undefined,
  };
}

export function parseGoogleVision(payload: unknown): DedicatedOcrParagraph[] {
  const root = object(payload);
  if (!root) return [];
  const response = Array.isArray(root.responses) ? object(root.responses[0]) : root;
  if (!response) return [];
  const full = object(response.fullTextAnnotation);
  const pages = Array.isArray(full?.pages) ? full.pages.map(object).filter((item): item is JsonObject => Boolean(item)) : [];
  const paragraphs: DedicatedOcrParagraph[] = [];
  for (const page of pages) {
    const blocks = Array.isArray(page.blocks) ? page.blocks.map(object).filter((item): item is JsonObject => Boolean(item)) : [];
    for (const block of blocks) {
      const blockParagraphs = Array.isArray(block.paragraphs)
        ? block.paragraphs.map(object).filter((item): item is JsonObject => Boolean(item)) : [];
      for (const paragraph of blockParagraphs) {
        const words = Array.isArray(paragraph.words)
          ? paragraph.words.map(object).filter((item): item is JsonObject => Boolean(item)) : [];
        let text = "";
        const scores: number[] = [];
        for (const word of words) {
          const symbols = Array.isArray(word.symbols)
            ? word.symbols.map(object).filter((item): item is JsonObject => Boolean(item)) : [];
          const wordText = cleanText(symbols.map(symbol => typeof symbol.text === "string" ? symbol.text : "").join(""));
          if (!wordText) continue;
          text = text ? appendToken(text, wordText) : wordText;
          const score = confidence(word.confidence);
          if (score !== null) scores.push(score);
        }
        text = cleanText(text);
        if (!text) continue;
        const score = scores.length ? scores.reduce((total, value) => total + value, 0) / scores.length : null;
        paragraphs.push({
          text: text.slice(0, MAX_OCR_PAGE_CHARS),
          uncertain: paragraphUncertain(text, score),
          confidence: score,
          bbox: verticesBox(paragraph.boundingBox),
        });
      }
    }
  }
  if (paragraphs.length) return paragraphs.slice(0, 500);
  const annotations = Array.isArray(root.textAnnotations) ? root.textAnnotations
    : Array.isArray(response.textAnnotations) ? response.textAnnotations : [];
  const first = object(annotations[0]);
  return textFallback(first?.description, typeof first?.description === "string");
}

export function baiduOcrLanguage(language: string) {
  return ({ auto: "auto_detect", chn_eng: "CHN_ENG", eng: "ENG", deu: "GER", fra: "FRE" } as Record<string, string>)[language] ?? "auto_detect";
}

export function baiduOcrFailure(payload: unknown): OcrProviderFailure | null {
  const root = object(payload);
  if (!root) return null;
  const code = finite(root.error_code);
  if (!code) return null;
  return {
    status: code,
    message: typeof root.error_msg === "string" ? root.error_msg.slice(0, 300) : `Baidu OCR error ${code}`,
  };
}

export function parseBaidu(payload: unknown): DedicatedOcrParagraph[] {
  const root = object(payload);
  const rows = Array.isArray(root?.words_result) ? root.words_result : [];
  const lines: OcrLine[] = [];
  for (const entry of rows) {
    const row = object(entry);
    if (!row) continue;
    const text = cleanText(row.words);
    if (!text) continue;
    const location = object(row.location);
    const bbox = location ? {
      x: finite(location.left) ?? 0, y: finite(location.top) ?? 0,
      width: finite(location.width) ?? 0, height: finite(location.height) ?? 0,
    } : null;
    const probability = object(row.probability);
    lines.push({ text, confidence: confidence(probability?.average), bbox });
  }
  return groupOcrLines(lines);
}

export function paddleOcrRequest(base64: string) {
  return { file: base64, fileType: 1, visualize: false };
}

export function paddleOcrFailure(payload: unknown): OcrProviderFailure | null {
  const root = object(payload);
  if (!root) return null;
  const status = typeof root.status === "string" ? root.status : null;
  const errorCode = finite(root.errorCode) ?? finite(root.error_code);
  if (status && status !== "000" && status !== "0") {
    return { message: typeof root.msg === "string" ? root.msg.slice(0, 300)
      : typeof root.errorMsg === "string" ? root.errorMsg.slice(0, 300) : `PaddleOCR status ${status}` };
  }
  if (errorCode && errorCode !== 0) {
    return { message: typeof root.errorMsg === "string" ? root.errorMsg.slice(0, 300)
      : typeof root.error_msg === "string" ? root.error_msg.slice(0, 300) : `PaddleOCR error ${errorCode}` };
  }
  return null;
}

export function parsePaddle(payload: unknown): DedicatedOcrParagraph[] {
  const root = object(payload);
  if (!root) return [];
  const result = object(root.result) ?? root;
  const ocrResults = Array.isArray(result.ocrResults) ? result.ocrResults
    : Array.isArray(root.ocrResults) ? root.ocrResults : [];
  const lines: OcrLine[] = [];
  for (const entry of ocrResults) {
    const item = object(entry);
    if (!item) continue;
    const pruned = object(item.prunedResult) ?? item;
    const texts = stringArray(pruned.rec_texts);
    const scores = numberArray(pruned.rec_scores);
    const boxes = Array.isArray(pruned.rec_boxes) ? pruned.rec_boxes
      : Array.isArray(pruned.rec_polys) ? pruned.rec_polys
        : Array.isArray(item.rec_boxes) ? item.rec_boxes : [];
    texts.forEach((value, index) => {
      const text = cleanText(value);
      if (!text) return;
      lines.push({ text, confidence: confidence(scores[index]), bbox: coordinateBox(boxes[index]) });
    });
  }
  if (lines.length) return groupOcrLines(lines);

  const legacy = Array.isArray(root.results) ? root.results
    : Array.isArray(result.results) ? result.results : [];
  const legacyItems = legacy.flatMap(entry => Array.isArray(entry) ? entry : [entry]);
  for (const entry of legacyItems) {
    const item = object(entry);
    if (!item) continue;
    const text = cleanText(item.text ?? item.rec_text);
    if (!text) continue;
    lines.push({
      text,
      confidence: confidence(item.confidence ?? item.score ?? item.rec_score),
      bbox: coordinateBox(item.rec_boxes ?? item.rec_polys ?? item.text_region ?? item.box ?? item.bbox),
    });
  }
  if (lines.length) return groupOcrLines(lines);

  const direct = typeof root.text === "string" ? root.text
    : typeof result.text === "string" ? result.text
      : Array.isArray(root.data) ? root.data.map(item => {
        const row = object(item);
        return typeof row?.text === "string" ? row.text : "";
      }).filter(Boolean).join("\n") : "";
  return textFallback(direct, false);
}

export function azureReadLanguage(language: string) {
  return ({ auto: undefined, chn_eng: "zh-Hans", eng: "en", deu: "de", fra: "fr" } as Record<string, string | undefined>)[language];
}

export function azureReadFailure(payload: unknown): OcrProviderFailure | null {
  const root = object(payload);
  const error = object(root?.error);
  if (!error) return null;
  return {
    status: finite(error.code) ?? undefined,
    message: typeof error.message === "string" ? error.message.slice(0, 300) : undefined,
  };
}

export function parseAzureRead(payload: unknown): DedicatedOcrParagraph[] {
  const root = object(payload);
  const analyze = object(root?.analyzeResult);
  const pages = Array.isArray(analyze?.readResults) ? analyze.readResults : [];
  const paragraphs: DedicatedOcrParagraph[] = [];
  for (const entry of pages) {
    const page = object(entry);
    const rows = Array.isArray(page?.lines) ? page.lines : [];
    const lines: OcrLine[] = [];
    for (const raw of rows) {
      const row = object(raw);
      if (!row) continue;
      const text = cleanText(row.text);
      if (!text) continue;
      const words = Array.isArray(row.words) ? row.words.map(object).filter((item): item is JsonObject => Boolean(item)) : [];
      const scores = words.map(word => confidence(word.confidence)).filter((score): score is number => score !== null);
      lines.push({
        text,
        confidence: scores.length ? scores.reduce((total, score) => total + score, 0) / scores.length : null,
        bbox: coordinateBox(row.boundingBox),
      });
    }
    paragraphs.push(...groupOcrLines(lines));
  }
  return paragraphs.slice(0, 500);
}

export function ocrSpaceFailure(payload: unknown): OcrProviderFailure | null {
  const root = object(payload);
  if (!root) return null;
  const exitCode = finite(root.OCRExitCode);
  const messages = errorMessages(root.ErrorMessage);
  const errored = root.IsErroredOnProcessing === true || root.IsErroredOnProcessing === "true"
    || (exitCode !== null && exitCode !== 1 && exitCode !== 2)
    || (!Array.isArray(root.ParsedResults) && messages.length > 0);
  if (!errored) return null;
  return {
    status: exitCode ?? undefined,
    message: messages.join("; ").slice(0, 300) || undefined,
  };
}

function errorMessages(value: unknown): string[] {
  if (typeof value === "string") return value.trim() ? [value] : [];
  if (!Array.isArray(value)) return [];
  return value.flatMap(errorMessages);
}

export function parseOcrSpace(payload: unknown): DedicatedOcrParagraph[] {
  const root = object(payload);
  const results = Array.isArray(root?.ParsedResults) ? root.ParsedResults : [];
  const lines: OcrLine[] = [];
  const unpositioned: string[] = [];
  for (const entry of results) {
    const result = object(entry);
    if (!result) continue;
    const overlay = object(result.TextOverlay);
    const overlayLines = Array.isArray(overlay?.Lines) ? overlay.Lines : [];
    if (!overlayLines.length) {
      if (typeof result.ParsedText === "string") unpositioned.push(result.ParsedText);
      continue;
    }
    for (const rawLine of overlayLines) {
      const line = object(rawLine);
      if (!line) continue;
      const words = Array.isArray(line.Words) ? line.Words.map(object).filter((item): item is JsonObject => Boolean(item)) : [];
      let text = typeof line.LineText === "string" ? line.LineText : "";
      if (!text && words.length) {
        text = "";
        for (const word of words) {
          const value = cleanText(word.WordText);
          if (!value) continue;
          text = text ? appendToken(text, value) : value;
        }
      }
      text = cleanText(text);
      if (!text) continue;
      let bbox: DedicatedOcrBox | null = null;
      if (words.length) {
        const lefts = words.map(word => finite(word.Left)).filter((value): value is number => value !== null);
        const tops = words.map(word => finite(word.Top)).filter((value): value is number => value !== null);
        const rights = words.map(word => {
          const left = finite(word.Left), width = finite(word.Width);
          return left !== null && width !== null ? left + width : null;
        }).filter((value): value is number => value !== null);
        const bottoms = words.map(word => {
          const top = finite(word.Top), height = finite(word.Height);
          return top !== null && height !== null ? top + height : null;
        }).filter((value): value is number => value !== null);
        if (lefts.length && tops.length && rights.length && bottoms.length) {
          const x = Math.min(...lefts), y = Math.min(...tops);
          bbox = { x, y, width: Math.max(...rights) - x, height: Math.max(...bottoms) - y };
        }
      }
      lines.push({ text, confidence: null, bbox });
    }
  }
  if (lines.length) return groupOcrLines(lines);
  return textFallback(unpositioned.join("\n\n"), false);
}

export function mistralOcrFailure(payload: unknown): OcrProviderFailure | null {
  const root = object(payload);
  if (!root) return null;
  const error = object(root?.error);
  if (error) {
    return {
      status: finite(error.code) ?? finite(error.status) ?? undefined,
      message: typeof error.message === "string" ? error.message.slice(0, 300) : undefined,
    };
  }
  if (root.object !== "error" || typeof root.message !== "string") return null;
  return {
    status: finite(root.code) ?? undefined,
    message: typeof root.message === "string" ? root.message.slice(0, 300) : undefined,
  };
}

export function parseMistral(payload: unknown): DedicatedOcrParagraph[] {
  const root = object(payload);
  const pages = Array.isArray(root?.pages) ? root.pages : [];
  const text = pages.map(entry => {
    const page = object(entry);
    return typeof page?.markdown === "string" ? page.markdown : "";
  }).filter(Boolean).join("\n\n");
  return textFallback(text, false);
}

export function dedicatedOcrFailureCode(status: number, message?: string) {
  const text = message ?? "";
  if ([401, 403].includes(status) || /api key|api_key|credential|permission|unauthenticated|unauthorized/iu.test(text)) {
    return "ocr_auth_failed";
  }
  if (status === 429 || /quota|rate limit|too many requests|limit exceeded/iu.test(text)) return "ocr_upstream_limit";
  if ([400, 413, 422].includes(status) || /image .*?(?:invalid|large)|file .*?(?:invalid|large)|decode|format/iu.test(text)) {
    return "ocr_image_rejected";
  }
  return "ocr_upstream_error";
}

export function dedicatedOcrFailure(provider: DedicatedOcrProvider, payload: unknown): OcrProviderFailure | null {
  switch (provider) {
    case "google": return googleVisionFailure(payload);
    case "baidu": return baiduOcrFailure(payload);
    case "paddle": return paddleOcrFailure(payload);
    case "azure": return azureReadFailure(payload);
    case "ocrspace": return ocrSpaceFailure(payload);
    case "mistral": return mistralOcrFailure(payload);
  }
}

export function parseDedicatedOcr(provider: DedicatedOcrProvider, payload: unknown): DedicatedOcrParagraph[] {
  switch (provider) {
    case "google": return parseGoogleVision(payload);
    case "baidu": return parseBaidu(payload);
    case "paddle": return parsePaddle(payload);
    case "azure": return parseAzureRead(payload);
    case "ocrspace": return parseOcrSpace(payload);
    case "mistral": return parseMistral(payload);
  }
}

export function providerFailureCode(provider: DedicatedOcrProvider, httpStatus: number, payload: unknown, message?: string) {
  if (provider === "baidu") {
    const root = object(payload);
    const upstream = finite(root?.error_code) ?? 0;
    if ([6, 14, 17, 18, 100, 110, 111].includes(upstream) || [401, 403].includes(httpStatus)) return "ocr_auth_failed";
    if ([4, 19].includes(upstream) || httpStatus === 429) return "ocr_upstream_limit";
    if ([216201, 216202, 216203, 282810].includes(upstream) || httpStatus === 413) return "ocr_image_rejected";
  }
  return dedicatedOcrFailureCode(httpStatus, message);
}

export interface DedicatedOcrRequestInput {
  provider: DedicatedOcrProvider;
  base64: string;
  dataUrl?: string;
  language: string;
  endpoint?: string | null;
  key?: string | null;
}

export interface DedicatedOcrHttpRequest {
  url: string;
  method: "POST";
  headers: Record<string, string>;
  body: BodyInit;
}

export function buildDedicatedOcrRequest(input: DedicatedOcrRequestInput): DedicatedOcrHttpRequest {
  const info = ocrProviderInfo[input.provider];
  const key = input.key?.trim();
  if (info.needsKey && !key) throw new OcrProviderError("ocr_key_missing");
  const dataUrl = input.dataUrl ?? `data:image/jpeg;base64,${input.base64}`;
  switch (input.provider) {
    case "google": {
      const url = new URL(GOOGLE_VISION_ENDPOINT);
      url.searchParams.set("key", key!);
      return {
        url: url.href, method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(googleVisionRequest(input.base64, input.language)),
      };
    }
    case "baidu": {
      const body = new URLSearchParams({
        image: input.base64, language_type: baiduOcrLanguage(input.language),
        probability: "true", detect_direction: "true",
      });
      return {
        url: BAIDU_OCR_ENDPOINT, method: "POST",
        headers: {
          Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json",
        },
        body: body.toString(),
      };
    }
    case "paddle": {
      const endpoint = normalizeOcrEndpoint("paddle", input.endpoint ?? "");
      return {
        url: endpoint, method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) },
        body: JSON.stringify(paddleOcrRequest(input.base64)),
      };
    }
    case "azure": {
      const base = normalizeOcrEndpoint("azure", input.endpoint ?? "");
      const url = new URL(base + AZURE_READ_SUFFIX);
      const language = azureReadLanguage(input.language);
      if (language) url.searchParams.set("language", language);
      return {
        url: url.href, method: "POST",
        headers: {
          "Ocp-Apim-Subscription-Key": key!, "Content-Type": "application/octet-stream", Accept: "application/json",
        },
        body: decodeBase64(input.base64),
      };
    }
    case "ocrspace": {
      const form = new FormData();
      form.set("base64Image", dataUrl);
      form.set("OCREngine", "3");
      form.set("isOverlayRequired", "true");
      return {
        url: OCR_SPACE_ENDPOINT, method: "POST",
        headers: { apikey: key!, Accept: "application/json" },
        body: form,
      };
    }
    case "mistral":
      return {
        url: MISTRAL_OCR_ENDPOINT, method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          model: "mistral-ocr-latest",
          document: { type: "image_url", image_url: dataUrl },
          include_image_base64: false,
        }),
      };
  }
}

const MAX_OCR_RESPONSE_BYTES = 1_048_576;

async function readJsonResponse(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw new OcrProviderError("ocr_upstream_error");
  const decoder = new TextDecoder();
  let size = 0, value = "";
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > MAX_OCR_RESPONSE_BYTES) throw new OcrProviderError("ocr_upstream_error");
      value += decoder.decode(part.value, { stream: true });
    }
    const text = value + decoder.decode();
    if (!text.trim()) throw new OcrProviderError("ocr_upstream_error");
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object") throw new OcrProviderError("ocr_upstream_error");
    return parsed;
  } catch (error) {
    if (error instanceof OcrProviderError) throw error;
    throw new OcrProviderError("ocr_upstream_error");
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function abortableDelay(milliseconds: number, signal: AbortSignal) {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, milliseconds);
    signal.addEventListener("abort", abort, { once: true });
  });
}

function throwProviderFailure(provider: DedicatedOcrProvider, status: number, payload: unknown) {
  const failure = dedicatedOcrFailure(provider, payload);
  throw new OcrProviderError(providerFailureCode(provider, status, payload, failure?.message), failure?.message);
}

export interface ExecuteDedicatedOcrOptions extends DedicatedOcrRequestInput {
  signal: AbortSignal;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  validate?: (url: URL) => void;
  pollIntervalMs?: number;
}

export async function executeDedicatedOcr(options: ExecuteDedicatedOcrOptions): Promise<DedicatedOcrParagraph[]> {
  const request = buildDedicatedOcrRequest(options);
  const requestUrl = new URL(request.url);
  options.validate?.(requestUrl);
  const response = await options.fetch(request.url, {
    method: request.method, headers: request.headers, body: request.body,
    redirect: "manual", signal: options.signal,
  });
  if (response.status >= 300 && response.status < 400) {
    void response.body?.cancel().catch(() => {});
    throw new OcrProviderError("ocr_upstream_error");
  }

  if (options.provider === "azure" && response.status === 202) {
    const location = response.headers.get("Operation-Location");
    void response.body?.cancel().catch(() => {});
    if (!location) throw new OcrProviderError("ocr_upstream_error");
    let operationUrl: URL;
    try { operationUrl = new URL(location, requestUrl); }
    catch { throw new OcrProviderError("ocr_upstream_error"); }
    if (operationUrl.origin !== requestUrl.origin) throw new OcrProviderError("ocr_upstream_error");
    options.validate?.(operationUrl);
    const headers = { "Ocp-Apim-Subscription-Key": options.key!.trim(), Accept: "application/json" };
    for (let attempt = 0; attempt < 120; attempt++) {
      await abortableDelay(options.pollIntervalMs ?? 500, options.signal);
      const polled = await options.fetch(operationUrl.href, {
        method: "GET", headers, redirect: "manual", signal: options.signal,
      });
      if (polled.status >= 300 && polled.status < 400) {
        void polled.body?.cancel().catch(() => {});
        throw new OcrProviderError("ocr_upstream_error");
      }
      let payload: unknown;
      try { payload = await readJsonResponse(polled); }
      catch (error) {
        if (!polled.ok) throw new OcrProviderError(dedicatedOcrFailureCode(polled.status));
        throw error;
      }
      if (!polled.ok) throwProviderFailure("azure", polled.status, payload);
      const root = object(payload);
      const status = typeof root?.status === "string" ? root.status : "";
      if (status === "succeeded") return parseAzureRead(payload);
      if (status === "failed") throwProviderFailure("azure", 502, payload);
      if (status && !["running", "notStarted"].includes(status)) throw new OcrProviderError("ocr_upstream_error");
    }
    throw new OcrProviderError("ocr_upstream_error");
  }

  let payload: unknown;
  try { payload = await readJsonResponse(response); }
  catch (error) {
    if (!response.ok) throw new OcrProviderError(dedicatedOcrFailureCode(response.status));
    throw error;
  }
  const failure = dedicatedOcrFailure(options.provider, payload);
  if (!response.ok || failure) throwProviderFailure(options.provider, failure?.status ?? response.status, payload);
  return parseDedicatedOcr(options.provider, payload);
}

export function normalizeForOcrCompare(paragraphs: Pick<DedicatedOcrParagraph, "text">[]) {
  return paragraphs.map(paragraph => paragraph.text.normalize("NFKC").toLocaleLowerCase("und")
    .replace(/[^\p{L}\p{N}]+/gu, "")).join("");
}
