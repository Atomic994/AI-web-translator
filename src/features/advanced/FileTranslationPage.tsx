import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSession } from "@/features/auth/session";
import { requestTranslation } from "@/features/translate/services/requestTranslation";
import { humanError } from "@/lib/api";
import { ocrLanguages, splitDocument, type TextPart } from "../../../shared/fileLimits";
import type { TranslationRequest } from "../../../shared/contracts";
import { LanguageField, WorkbenchNav, type Label } from "./components";
import { downloadText, useCatalog } from "./catalog";

interface Job {
  parts: TextPart[];
  outputs: string[];
  index: number;
  request: Omit<TranslationRequest, "requestId" | "text">;
}

const errors: Record<string, [string, string]> = {
  unsupported_file: ["请选择支持的文件类型。", "Choose a supported file type."],
  file_size: ["文件为空或超出大小限制。", "The file is empty or exceeds the size limit."],
  image_dimensions: ["图片像素超过限制。", "The image exceeds the pixel limit."],
  invalid_image: ["无法读取图片，请使用 JPG、PNG 或 WebP。", "Could not read the image. Use JPG, PNG or WebP."],
  animated_image: ["请选择静态图片。", "Choose a still image."],
  no_file_text: ["未提取到文字。扫描版 PDF 可以逐页截图后用图片识别。", "No text was extracted. For a scanned PDF, try OCR on a screenshot of a page."],
  document_too_long: ["提取的文字超过 60,000 字符，请拆分文档。", "The text exceeds 60,000 characters. Split the document."],
  too_many_segments: ["文档需要超过 80 次翻译，请拆分文档或选择输入上限更高的模型。", "The document needs more than 80 requests. Split it or choose a model with a higher input limit."],
  unsafe_docx: ["无法读取此 DOCX。文件含受限内容、压缩异常或格式错误。", "Could not read this DOCX. It contains restricted content, irregular compression or a format error."],
  too_many_pdf_pages: ["PDF 超过 40 页，请拆分后再处理。", "The PDF exceeds 40 pages. Split it before continuing."],
  encrypted_pdf: ["请先在本地解锁 PDF。", "Unlock the PDF locally first."],
};

function fileError(error: unknown, l: Label) {
  if (error instanceof Error && error.name === "TimeoutError") return l("本地读取超时，请缩小文件后重试。", "Local processing timed out. Try a smaller file.");
  const pair = error instanceof Error ? errors[error.message] : undefined;
  return pair ? l(...pair) : l("无法读取文件，请检查格式。文本文件需采用 UTF-8。", "Could not read the file. Check its format. Text files must use UTF-8.");
}

export default function FileTranslationPage({ mode }: { mode: "image" | "document" }) {
  const image = mode === "image";
  const { i18n } = useTranslation();
  const chinese = i18n.language?.startsWith("zh") ?? false;
  const l: Label = (zh, en) => chinese ? zh : en;
  const { prefs } = useSession();
  const { catalog, failure, refresh } = useCatalog(chinese);
  const [source, setSource] = useState(prefs.sourceLanguage);
  const [target, setTarget] = useState(prefs.targetLanguage);
  const [modelChoice, setModel] = useState(prefs.modelId);
  const [language, setLanguage] = useState(ocrLanguages[0].id as string);
  const [filename, setFilename] = useState("");
  const [text, setText] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<"reading" | "translating">();
  const [ocrProgress, setOcrProgress] = useState(0);
  const [job, setJob] = useState<Job>();
  const [delta, setDelta] = useState("");
  const task = useRef<AbortController>(null);
  useEffect(() => () => { task.current?.abort(); task.current = null; }, []);

  const model = catalog?.models.find(item => item.id === modelChoice) ?? catalog?.models.find(item => item.id === catalog.defaultId);
  const chunkSize = Math.min(2500, catalog?.site.maxInput ?? 2500, model?.maxInput ?? 2500);
  const plan = useMemo(() => {
    try {
      const parts = splitDocument(text, chunkSize);
      return { parts, count: parts.filter(part => part.translate).length };
    } catch (error) {
      return { error, count: 0 };
    }
  }, [chunkSize, text]);
  const finished = job && job.index === job.parts.length;
  const output = job?.outputs.join("") ?? "";
  const totalSegments = job?.parts.filter(part => part.translate).length ?? plan.count;
  const completedSegments = job?.parts.slice(0, job.index).filter(part => part.translate).length ?? 0;
  const pendingChars = (job ? job.parts.slice(job.index) : plan.parts ?? [])
    .reduce((size, part) => size + (part.translate ? [...part.text].length : 0), 0);
  const lacksQuota = !!catalog && (totalSegments - completedSegments > catalog.quota.requests || pendingChars > catalog.quota.chars);
  const safeName = ((filename || (image ? "image" : "document")).replace(/\.[^.]+$/, "")
    .replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 80) || "document") + "-translated." + (/\.md$/i.test(filename) ? "md" : "txt");

  function resetResult() {
    setJob(undefined);
    setDelta("");
    setNotice("");
  }

  async function read(file: File) {
    if (task.current) return;
    const controller = new AbortController();
    task.current = controller;
    setBusy("reading");
    setOcrProgress(0);
    resetResult();
    setFilename(file.name);
    setText("");
    try {
      const files = await import("./files");
      const value = image ? await files.recognizeImage(file, language, controller.signal, setOcrProgress)
        : await files.readDocument(file, controller.signal);
      if (!controller.signal.aborted && task.current === controller) setText(value);
    } catch (error) {
      if (task.current === controller) setNotice(controller.signal.aborted ? l("已取消读取。", "Reading stopped.") : fileError(error, l));
    } finally {
      if (task.current === controller) {
        task.current = null;
        setBusy(undefined);
      }
    }
  }

  async function translate() {
    if (task.current || !model || lacksQuota || !plan.parts || !plan.count) return;
    const controller = new AbortController();
    task.current = controller;
    const next: Job = job && !finished ? { ...job, outputs: [...job.outputs] } : {
      parts: plan.parts,
      outputs: [],
      index: 0,
      request: { modelId: model.id, sourceLanguage: source, targetLanguage: target, saveHistory: false },
    };
    setBusy("translating");
    setNotice("");
    setDelta("");
    setJob({ ...next });
    try {
      while (next.index < next.parts.length) {
        controller.signal.throwIfAborted();
        const part = next.parts[next.index];
        if (part.translate) {
          const response = await requestTranslation({ ...next.request, requestId: crypto.randomUUID(), text: part.text },
            controller.signal, result => {
              if (task.current === controller && !controller.signal.aborted) setDelta(result.output);
            });
          if (response.status !== "done") {
            if (task.current === controller) setNotice(controller.signal.aborted
              ? l("已停止。可以从当前片段继续。", "Stopped. Resume from this section when ready.")
              : humanError(response.failure, chinese));
            break;
          }
          next.outputs.push(response.output.trim());
        } else next.outputs.push(part.text);
        next.index++;
        if (task.current === controller) {
          setDelta("");
          setJob({ ...next, outputs: [...next.outputs] });
        }
      }
    } catch (error) {
      if (task.current === controller) setNotice(controller.signal.aborted
        ? l("已停止。可以从当前片段继续。", "Stopped. Resume from this section when ready.")
        : humanError(error, chinese));
    } finally {
      if (task.current === controller) {
        task.current = null;
        setDelta("");
        setBusy(undefined);
        void refresh();
      }
    }
  }

  return <section className="page-stack" onPaste={event => {
    if (!image || busy) return;
    const file = Array.from(event.clipboardData.files).find(item => /^image\/(png|jpeg|webp)$/i.test(item.type));
    if (file) {
      event.preventDefault();
      void read(file);
    }
  }}>
    <WorkbenchNav />
    <h1>{image ? l("图片翻译", "Image translation") : l("文档翻译", "Document translation")}</h1>
    <p className="muted">{image ? l("上传或粘贴 JPG、PNG、WebP 进行本地 OCR。单张最多 8 MiB、1200 万像素。", "Upload or paste JPG, PNG or WebP for local OCR. Up to 8 MiB and 12 megapixels.")
      : l("支持 UTF-8 TXT/MD、DOCX 和 PDF 文本层。提取后可编辑，再分段翻译并导出。", "Extract editable text from UTF-8 TXT/MD, DOCX or a PDF text layer, then translate and export it in order.")}</p>
    <div className="surface settings-card control-row">
      {image && <label>{l("识别语言", "OCR language")}<select disabled={!!busy} value={language} onChange={event => setLanguage(event.target.value)}>
        {ocrLanguages.map(option => <option value={option.id} key={option.id}>{option.name}</option>)}
      </select></label>}
      <label>{l("选择文件", "Choose file")}<input type="file" disabled={!!busy}
        accept={image ? ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" : ".txt,.md,.docx,.pdf"}
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void read(file);
        }} /></label>
      {filename && <span className="muted" dir="auto">{filename}</span>}
      {busy === "reading" && <span role="status">{image ? l("识别中", "Recognizing") + " " + ocrProgress + "%" : l("读取中…", "Extracting…")}</span>}
    </div>
    <p className="muted">{l("文件在浏览器中处理。点击翻译后，只有下方文字会发给所选模型并计入额度。此页的文本和结果仅保存在当前页面。", "Files are processed in your browser. Translate sends only the editable text below to the selected model and uses your quota. Text and results stay on this page.")}</p>
    {failure && <p className="notice error" role="alert">{failure} <button onClick={() => void refresh()}>{l("刷新模型", "Refresh models")}</button></p>}
    <fieldset className="control-row" disabled={!!busy}>
      <LanguageField label={l("源语言", "Source language")} value={source} automatic={l("自动检测", "Detect language")}
        onChange={value => { setSource(value); resetResult(); }} />
      <LanguageField label={l("目标语言", "Target language")} value={target} onChange={value => { setTarget(value); resetResult(); }} />
      <label>{l("模型", "Model")}<select aria-label={l("模型", "Model")} value={model?.id ?? ""} onChange={event => { setModel(event.target.value); resetResult(); }}>
        {!model && <option value="">{l("暂无公共模型", "No public models")}</option>}
        {catalog?.models.map(item => <option key={item.id} value={item.id}>{item.displayName}</option>)}
      </select></label>
    </fieldset>
    <div className="surface translation-columns advanced-results">
      <label className="translation-panel"><span>{l("可编辑原文", "Editable source")}</span>
        <textarea dir="auto" value={text} disabled={!!busy} maxLength={120_000} onChange={event => { setText(event.target.value); resetResult(); }} />
      </label>
      <label className="translation-panel translated"><span>{l("译文", "Translation")}</span>
        <textarea dir="auto" readOnly value={output + delta} />
      </label>
    </div>
    {plan.error != null && <p role="alert" className="notice error">{fileError(plan.error, l)}</p>}
    {lacksQuota && !finished && <p role="status" className="notice">{l("今日剩余额度不足以翻译剩余片段。可减少原文，或等待额度重置。", "Today's quota cannot cover the remaining sections. Shorten the text or wait for the quota to reset.")}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    <div className="control-row">
      {busy ? <button className="primary" type="button" onClick={() => task.current?.abort()}>{l("停止", "Stop")}</button>
        : <button className="primary" type="button" disabled={!model || !plan.count || lacksQuota || !!finished} onClick={() => void translate()}>
          {job ? l("继续翻译", "Resume translation") : l("开始翻译", "Translate")}</button>}
      {finished && <button type="button" onClick={() => downloadText(output, safeName)}>{l("导出 UTF-8", "Export UTF-8")}</button>}
      {text && <span className="muted" role="status">{job ? `${completedSegments} / ${totalSegments}` : totalSegments} {l("个片段", "sections")}</span>}
    </div>
  </section>;
}
