import type { PdfPageState, PdfParagraph } from "./pdfTypes.ts";
import { pageIsReady, pageStatusLabel } from "./pdfTypes.ts";
import { label, labelFill } from "../../i18n/ui.ts";

function missing(paragraph: PdfParagraph, pageNumber: number) {
  if (paragraph.translationState === "done" && paragraph.translation.trim()) return undefined;
  const state = paragraph.translationState === "failed"
    ? label("翻译失败", "translation failed")
    : paragraph.translationState === "pending"
      ? label("翻译未完成", "translation incomplete")
      : label("未翻译", "not translated");
  return labelFill("［第 {page} 页 · {state}］", "[Page {page} · {state}]", { page: pageNumber, state });
}

export function translatedTextExport(pages: PdfPageState[]) {
  const output: string[] = [];
  for (const page of pages) {
    if (page.kind === "blank") continue;
    if (!pageIsReady(page)) {
      output.push(labelFill("［第 {page} 页 · {state}］", "[Page {page} · {state}]", {
        page: page.number, state: pageStatusLabel(page),
      }));
      continue;
    }
    for (const paragraph of page.paragraphs) {
      output.push(paragraph.translationState === "done" && paragraph.translation.trim()
        ? paragraph.translation.trim() : missing(paragraph, page.number)!);
    }
  }
  return output.join("\n\n");
}

export function bilingualMarkdown(title: string, pages: PdfPageState[]) {
  const lines = [
    `# ${title}`,
    "",
    label(
      "> 由译桌在本地排版。缺失的页或译文会明确标注；此文件不保留 PDF 原版的图表与坐标。",
      "> Typeset locally by TransStack. Missing pages or translations are marked explicitly; this document does not preserve the original PDF layout, figures or coordinates.",
    ),
    "",
  ];
  for (const page of pages) {
    lines.push(`## ${labelFill("第 {page} 页", "Page {page}", { page: page.number })}`, "");
    if (page.kind === "blank") {
      lines.push(label("_空白页，已跳过。_", "_Blank page, skipped._"), "");
      continue;
    }
    if (!pageIsReady(page)) {
      lines.push(`> ${label("此页尚未完成校对或识别", "This page is not ready")}: ${pageStatusLabel(page)}.`, "");
      continue;
    }
    for (const [index, paragraph] of page.paragraphs.entries()) {
      lines.push(`### ${label("段落", "Paragraph")} ${index + 1}`, "", `**${label("原文", "Original")}**`, "",
        paragraph.text.trim(), "", `**${label("译文", "Translation")}**`, "");
      const value = paragraph.translationState === "done" && paragraph.translation.trim()
        ? paragraph.translation.trim() : missing(paragraph, page.number);
      lines.push(value ?? "", "");
    }
  }
  return lines.join("\n").trimEnd() + "\n";
}
