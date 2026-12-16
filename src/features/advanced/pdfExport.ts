import type { PdfPageState, PdfParagraph } from "./pdfTypes.ts";
import { pageIsReady, pageStatusLabel } from "./pdfTypes.ts";

function missing(paragraph: PdfParagraph, pageNumber: number, chinese: boolean) {
  if (paragraph.translationState === "done" && paragraph.translation.trim()) return undefined;
  const state = paragraph.translationState === "failed"
    ? (chinese ? "翻译失败" : "translation failed")
    : paragraph.translationState === "pending"
      ? (chinese ? "翻译未完成" : "translation incomplete")
      : (chinese ? "未翻译" : "not translated");
  return chinese ? `［第 ${pageNumber} 页 · ${state}］` : `[Page ${pageNumber} · ${state}]`;
}

export function translatedTextExport(pages: PdfPageState[], chinese: boolean) {
  const output: string[] = [];
  for (const page of pages) {
    if (page.kind === "blank") continue;
    if (!pageIsReady(page)) {
      output.push(chinese
        ? `［第 ${page.number} 页 · ${pageStatusLabel(page, true)}］`
        : `[Page ${page.number} · ${pageStatusLabel(page, false)}]`);
      continue;
    }
    for (const paragraph of page.paragraphs) {
      output.push(paragraph.translationState === "done" && paragraph.translation.trim()
        ? paragraph.translation.trim() : missing(paragraph, page.number, chinese)!);
    }
  }
  return output.join("\n\n");
}

export function bilingualMarkdown(title: string, pages: PdfPageState[], chinese: boolean) {
  const lines = [
    `# ${title}`,
    "",
    chinese
      ? "> 由译桌在本地排版。缺失的页或译文会明确标注；此文件不保留 PDF 原版的图表与坐标。"
      : "> Typeset locally by TransStack. Missing pages or translations are marked explicitly; this document does not preserve the original PDF layout, figures or coordinates.",
    "",
  ];
  for (const page of pages) {
    lines.push(`## ${chinese ? "第" : "Page"} ${page.number}${chinese ? " 页" : ""}`, "");
    if (page.kind === "blank") {
      lines.push(chinese ? "_空白页，已跳过。_" : "_Blank page, skipped._", "");
      continue;
    }
    if (!pageIsReady(page)) {
      lines.push(`> ${chinese ? "此页尚未完成校对或识别" : "This page is not ready"}: ${pageStatusLabel(page, chinese)}.`, "");
      continue;
    }
    for (const [index, paragraph] of page.paragraphs.entries()) {
      lines.push(`### ${chinese ? "段落" : "Paragraph"} ${index + 1}`, "", `**${chinese ? "原文" : "Original"}**`, "",
        paragraph.text.trim(), "", `**${chinese ? "译文" : "Translation"}**`, "");
      const value = paragraph.translationState === "done" && paragraph.translation.trim()
        ? paragraph.translation.trim() : missing(paragraph, page.number, chinese);
      lines.push(value ?? "", "");
    }
  }
  return lines.join("\n").trimEnd() + "\n";
}
