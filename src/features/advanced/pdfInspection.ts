import type { PdfPageKind } from "./pdfTypes.ts";

export interface PdfTextLine {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfClassification {
  kind: PdfPageKind;
  reason: "usable_text" | "no_text" | "blank" | "page_number_only" | "garbled_text";
}

const pageNumberLine = /^(?:page|p\.?|seite|pagina|page\s+de)?\s*\d{1,4}(?:\s*(?:\/|of|von|sur|de)\s*\d{1,4})?$/iu;
const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

export function classifyExtractedText(text: string, visualOperations = 0): PdfClassification {
  if (!text.trim()) return { kind: visualOperations > 0 ? "needs_ocr" : "blank", reason: visualOperations > 0 ? "no_text" : "blank" };
  const characters = Array.from(text.trim());
  const nonSpace = characters.filter(character => !/\s/u.test(character));
  const lines = text.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
  const meaningful = lines.filter(line => /\p{L}/u.test(line) && !pageNumberLine.test(line));
  if (!meaningful.length) return { kind: "needs_ocr", reason: "page_number_only" };
  const suspicious = nonSpace.filter(character => character === "\uFFFD" || /[\uE000-\uF8FF\u25A1]/u.test(character)).length;
  const controls = nonSpace.filter(character => {
    const code = character.codePointAt(0) ?? 0;
    return code === 127 || (code < 32 && code !== 9 && code !== 10 && code !== 13);
  }).length;
  const informative = nonSpace.filter(character => /[\p{L}\p{N}]/u.test(character)).length;
  const ratio = informative / Math.max(1, nonSpace.length);
  if (suspicious / nonSpace.length > 0.015 || controls / nonSpace.length > 0.01 || (nonSpace.length > 28 && ratio < 0.22)) {
    return { kind: "needs_ocr", reason: "garbled_text" };
  }
  return { kind: "text", reason: "usable_text" };
}

export function joinText(left: string, right: string, gap = 0, height = 10) {
  if (!left) return right;
  if (!right) return left;
  if (/\s$/u.test(left) || /^\s/u.test(right)) return left + right;
  if (/^[,.;:!?%)\]}，。；：！？、」』）]/u.test(right) || /[([{$/“ ‘]$/u.test(left)) return left + right;
  if ((cjk.test(left.at(-1) ?? "") || cjk.test(right[0] ?? "")) && gap < height * 2.4) return left + right;
  return left + (gap > Math.max(1, height * 0.1) ? " " : "") + right;
}

export function paragraphsFromLines(lines: PdfTextLine[]): string[] {
  const paragraphs: string[] = [];
  let current = "", previous: PdfTextLine | undefined;
  const flush = () => {
    const value = current.replace(/\s+/gu, " ").trim();
    if (value) paragraphs.push(value);
    current = "";
  };
  for (const line of lines) {
    const text = line.text.replace(/\s+/gu, " ").trim();
    if (!text) continue;
    const gap = previous ? previous.y - line.y : 0;
    const sameBlock = previous && gap >= -Math.max(line.height, previous.height) * 0.4 &&
      gap <= Math.max(line.height, previous.height) * 1.55 &&
      Math.abs(line.x - previous.x) <= Math.max(line.height, previous.height) * 3.2 &&
      line.x >= previous.x - Math.max(line.height, previous.height) * 1.1;
    if (previous && !sameBlock) flush();
    if (current) {
      const softHyphen = /-$/u.test(current) && /^\p{Ll}/u.test(text);
      if (softHyphen) current = current.slice(0, -1) + text;
      else current = joinText(current, text, previous ? Math.max(0, gap) : line.height * 0.35,
        Math.max(line.height, previous?.height ?? line.height));
    } else current = text;
    previous = line;
  }
  flush();
  return paragraphs;
}

export function visualOperationCount(ops: number[], pdf: { OPS: Record<string, number> }) {
  const names = [
    "paintImageXObject", "paintInlineImageXObject", "paintImageMaskXObject", "paintImageXObjectRepeat",
    "paintInlineImageXObjectGroup", "fill", "eoFill", "stroke", "closeFillStroke", "fillStroke",
    "eoFillStroke", "closeEOFillStroke", "shadingFill",
  ];
  const values = new Set(names.flatMap(name => Number.isInteger(pdf.OPS[name]) ? [pdf.OPS[name]] : []));
  return ops.reduce((count, operation) => count + (values.has(operation) ? 1 : 0), 0);
}
