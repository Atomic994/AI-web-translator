import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyExtractedText, paragraphsFromLines, visualOperationCount } from "../src/features/advanced/pdfInspection.ts";
import { bilingualMarkdown, translatedTextExport } from "../src/features/advanced/pdfExport.ts";
import { setActiveLanguage } from "../src/i18n/state.ts";
import {
  documentCharacters, pageIsReady, pageNeedsAttention, readyParagraphs, toParagraphs, type PdfPageState,
} from "../src/features/advanced/pdfTypes.ts";

setActiveLanguage("zh-CN");

test("classifies text, page numbers, blank pages, vector pages and garbled text conservatively", () => {
  assert.deepEqual(classifyExtractedText(" \n "), { kind: "blank", reason: "blank" });
  assert.deepEqual(classifyExtractedText("", 1), { kind: "needs_ocr", reason: "no_text" });
  assert.deepEqual(classifyExtractedText("Page 2 / 10\nSeite 3"), { kind: "needs_ocr", reason: "page_number_only" });
  assert.deepEqual(classifyExtractedText("Gebrauchsanweisung\n3000 K · E27"), { kind: "text", reason: "usable_text" });
  assert.deepEqual(classifyExtractedText("a" + "§".repeat(40)), { kind: "needs_ocr", reason: "garbled_text" });
  assert.deepEqual(classifyExtractedText("Produkt\uFFFD\uFFFDqualit\u00e4t"), { kind: "needs_ocr", reason: "garbled_text" });
});

test("joins lines into readable paragraphs without repairing uncertain source values", () => {
  const paragraphs = paragraphsFromLines([
    { text: "第一行", x: 0, y: 140, width: 30, height: 10 },
    { text: "第二行", x: 0, y: 131, width: 30, height: 10 },
    { text: "This is a long sen-", x: 0, y: 100, width: 120, height: 10 },
    { text: "tence with 3000 K and E27.", x: 0, y: 89, width: 150, height: 10 },
    { text: "Second paragraph.", x: 0, y: 45, width: 105, height: 10 },
  ]);
  assert.deepEqual(paragraphs, ["第一行第二行", "This is a long sentence with 3000 K and E27.", "Second paragraph."]);
});

test("vector drawing and image operators mark a visually nonblank page without classifying text pages as OCR", () => {
  const pdf = { OPS: { paintImageXObject: 1, fill: 2, stroke: 3, save: 4, restore: 5 } };
  assert.equal(visualOperationCount([1, 2, 3, 4, 5, 2], pdf), 4);
});

function page(number: number, overrides: Partial<PdfPageState> = {}): PdfPageState {
  const paragraphs = toParagraphs([{ text: `原文 ${number}` }], number, "text");
  return {
    number, width: 595, height: 842, baseRotation: 0, rotation: 0, kind: "text", reason: "usable_text",
    autoKind: "text", autoReason: "usable_text", autoParagraphs: paragraphs.map(item => ({ ...item })),
    paragraphs, manual: false, ocrStatus: "none", ocrError: "", adopted: true, ...overrides,
  };
}

test("readiness, character totals and selected-page translation use only proofread content", () => {
  const text = page(1);
  text.paragraphs[0].text = "原文 😀";
  text.paragraphs[0].translation = "译文";
  text.paragraphs[0].translationState = "done";
  const review = page(2, {
    kind: "needs_ocr", reason: "no_text", ocrStatus: "recognized", adopted: false,
    paragraphs: toParagraphs([{ text: "待校对 3000 K" }], 2, "local"),
  });
  const ready = page(3, {
    kind: "needs_ocr", reason: "no_text", ocrStatus: "recognized", adopted: true,
    paragraphs: toParagraphs([{ text: "已采用" }], 3, "ai"),
  });
  const blank = page(4, { kind: "blank", reason: "blank", paragraphs: [], adopted: false });
  const pages = [text, review, ready, blank];
  assert.equal(pageIsReady(review), false);
  assert.equal(pageNeedsAttention(review), true);
  assert.equal(pageNeedsAttention(blank), false);
  assert.equal(documentCharacters(pages), 17);
  assert.deepEqual(readyParagraphs(pages, new Set([2, 3])).map(item => item.pageNumber), [3]);
});

test("Markdown and text exports retain missing-page and missing-translation markers", () => {
  const complete = page(1);
  complete.paragraphs[0].text = "Größe 3000 K – E27";
  complete.paragraphs[0].translation = "尺寸 3000 K – E27";
  complete.paragraphs[0].translationState = "done";
  const failed = page(2);
  failed.paragraphs[0].translationState = "failed";
  const missing = page(3, { kind: "needs_ocr", reason: "no_text", adopted: false, ocrStatus: "none", paragraphs: [] });

  const markdown = bilingualMarkdown("说明", [complete, failed, missing]);
  assert.match(markdown, /尺寸 3000 K – E27/);
  assert.match(markdown, /Größe 3000 K – E27/);
  assert.match(markdown, /第 2 页 · 翻译失败/);
  assert.match(markdown, /> 此页尚未完成校对或识别/);
  const text = translatedTextExport([complete, failed, missing]);
  assert.match(text, /尺寸 3000 K – E27/);
  assert.match(text, /第 2 页 · 翻译失败/);
  assert.match(text, /第 3 页 · 待识别/);
});
