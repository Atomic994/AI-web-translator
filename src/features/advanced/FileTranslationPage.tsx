import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { localEdition } from "@/deployment";
import { useSession } from "@/features/auth/session";
import LanguagePairPicker from "@/features/translate/components/LanguagePairPicker";
import { requestTranslation } from "@/features/translate/services/requestTranslation";
import { humanError } from "@/lib/api";
import { createRequestId } from "@/lib/requestId";
import { copyText } from "@/lib/copyText";
import { splitDocument, type TextPart } from "../../../shared/fileLimits";
import type { TranslationRequest } from "../../../shared/contracts";
import type { Label } from "./components";
import { downloadText, useCatalog } from "./catalog";
import ImageFileButtons from "./ImageFileButtons";
import PhotoReview from "./PhotoReview";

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
  const { i18n, t } = useTranslation();
  const chinese = i18n.language?.startsWith("zh") ?? false;
  const l: Label = (zh, en) => chinese ? zh : en;
  const { prefs } = useSession();
  const { catalog, failure, refresh } = useCatalog(chinese);
  const [source, setSource] = useState(prefs.sourceLanguage);
  const [target, setTarget] = useState(prefs.targetLanguage);
  const [modelChoice, setModel] = useState(prefs.modelId);
  const [filename, setFilename] = useState("");
  const [photo, setPhoto] = useState<{ file: File; id: number }>();
  const [pickerVersion, setPickerVersion] = useState(0);
  const photoNumber = useRef(0);
  const [text, setText] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<"reading" | "translating">();
  const [ocrProgress, setOcrProgress] = useState<number>();
  const [photoReview, setPhotoReview] = useState<"proofread" | "lowConfidence">();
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

  function replacePhoto(file?: File) {
    task.current?.abort();
    task.current = null;
    setBusy(undefined);
    setPhoto(file ? { file, id: ++photoNumber.current } : undefined);
    if (!file) setPickerVersion(version => version + 1);
    setPhotoReview(undefined);
    setText("");
    resetResult();
  }

  async function readPhoto(pixels: HTMLCanvasElement, language: string) {
    if (task.current) { pixels.width = pixels.height = 0; return; }
    const controller = new AbortController();
    task.current = controller;
    setBusy("reading");
    setOcrProgress(undefined);
    setPhotoReview(undefined);
    setNotice("");
    try {
      const files = await import("./files");
      const result = await files.recognizeImage(pixels, language, controller.signal, percent => {
        if (task.current === controller && !controller.signal.aborted) setOcrProgress(percent);
      });
      if (task.current !== controller || controller.signal.aborted) return;
      resetResult();
      setText(result.text);
      setPhotoReview(result.lowConfidence ? "lowConfidence" : "proofread");
    } catch (error) {
      if (task.current !== controller) return;
      const code = controller.signal.aborted ? "stopped" : error instanceof Error
        ? error.name === "TimeoutError" ? "timeout" : error.message : "ocr_assets";
      setNotice(t(`v4.camera.errors.${code}`, { defaultValue: t("v4.camera.errors.ocr_assets") }));
    } finally {
      pixels.width = pixels.height = 0;
      if (task.current === controller) {
        task.current = null;
        setBusy(undefined);
      }
    }
  }

  async function read(file: File) {
    if (task.current) return;
    const controller = new AbortController();
    task.current = controller;
    setBusy("reading");
    resetResult();
    setFilename(file.name);
    setText("");
    try {
      const files = await import("./files");
      const value = await files.readDocument(file, controller.signal);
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
          const response = await requestTranslation({ ...next.request, requestId: createRequestId(), text: part.text },
            controller.signal, result => {
              if (task.current === controller && !controller.signal.aborted) setDelta(result.output);
            });
          if (task.current !== controller) return;
          if (controller.signal.aborted || response.status !== "done") {
            setNotice(controller.signal.aborted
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
    if (!image) return;
    const file = Array.from(event.clipboardData.files).find(item => item.type.startsWith("image/"));
    if (file) {
      event.preventDefault();
      replacePhoto(file);
    }
  }}>
    <h1>{image ? l("图片翻译", "Image translation") : l("文档翻译", "Document translation")}</h1>
    <p className="muted">{image ? l("上传或粘贴 JPG、PNG、WebP 进行本地 OCR。单张最多 8 MiB、1200 万像素。", "Upload or paste JPG, PNG or WebP for local OCR. Up to 8 MiB and 12 megapixels.")
      : l("支持 UTF-8 TXT/MD、DOCX 和 PDF 文本层。提取后可编辑，再分段翻译并导出。", "Extract editable text from UTF-8 TXT/MD, DOCX or a PDF text layer, then translate and export it in order.")}</p>
    {image ? <ImageFileButtons key={pickerVersion} onFile={replacePhoto} /> : <div className="surface settings-card control-row">
      <label>{l("选择文件", "Choose file")}<input type="file" disabled={!!busy}
        accept=".txt,.md,.docx,.pdf"
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void read(file);
        }} /></label>
      {filename && <span className="muted" dir="auto">{filename}</span>}
      {busy === "reading" && <span role="status">{l("读取中…", "Extracting…")}</span>}
    </div>}
    {photo && <PhotoReview key={photo.id} file={photo.file} busy={!!busy} onRemove={() => replacePhoto()} onRead={readPhoto}
      onStop={busy === "reading" ? () => task.current?.abort() : undefined}
      phase={busy === "reading" ? t(ocrProgress === undefined ? "v4.camera.loading" : "v4.camera.recognizing", { percent: ocrProgress })
        : photoReview && !busy ? t(`v4.camera.${photoReview}`) : ""} />}
    <p className="muted">{localEdition
      ? l("文件在浏览器中处理。点击翻译会把校对后的文字发给你配置的模型。原文件和结果仅留在当前页面。", "Files are processed in your browser. Translate sends the edited text to your configured model. The original files and results stay on this page.")
      : l("文件在浏览器中处理。点击翻译后，只有下方文字会发给所选模型并计入额度。此页的文本和结果仅保存在当前页面。", "Files are processed in your browser. Translate sends only the editable text below to the selected model and uses your quota. Text and results stay on this page.")}</p>
    {failure && <p className="notice error" role="alert">{failure} <button onClick={() => void refresh()}>{l("刷新模型", "Refresh models")}</button></p>}
    {localEdition && catalog && !model && <p className="notice"><Link to="/settings?section=translation">
      {l("先提取或校对文字，也可在设置中添加直连模型。", "You can extract and edit text now. Add a browser-connected model in Settings to translate.")}</Link></p>}
    <fieldset className="control-row" disabled={!!busy}>
      <label>{l("模型", "Model")}<select aria-label={l("模型", "Model")} value={model?.id ?? ""} onChange={event => { setModel(event.target.value); resetResult(); }}>
        {!model && <option value="">{localEdition ? l("暂无直连模型", "No browser-connected models") : l("暂无公共模型", "No public models")}</option>}
        {catalog?.models.map(item => <option key={item.id} value={item.id}>{item.displayName}</option>)}
      </select></label>
    </fieldset>
    <div className="surface">
      <LanguagePairPicker source={source} target={target} recentSource={prefs.recentSource} recentTarget={prefs.recentTarget} disabled={!!busy}
        onSourceChange={value => { setSource(value); resetResult(); }} onTargetChange={value => { setTarget(value); resetResult(); }} />
      <div className="translation-columns advanced-results">
        <label className="translation-panel"><span>{l("可编辑原文", "Editable source")}</span>
          <textarea dir="auto" value={text} disabled={!!busy} maxLength={120_000} onChange={event => { setText(event.target.value); resetResult(); }} />
        </label>
        <label className="translation-panel translated"><span>{l("译文", "Translation")}</span>
          <textarea dir="auto" readOnly value={output + delta} />
        </label>
      </div>
    </div>
    {plan.error != null && <p role="alert" className="notice error">{fileError(plan.error, l)}</p>}
    {lacksQuota && !finished && <p role="status" className="notice">{l("今日剩余额度不足以翻译剩余片段。可减少原文，或等待额度重置。", "Today's quota cannot cover the remaining sections. Shorten the text or wait for the quota to reset.")}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    <div className="control-row">
      {busy ? (image && busy === "reading" ? null
        : <button className="primary" type="button" onClick={() => task.current?.abort()}>{l("停止", "Stop")}</button>)
        : <button className="primary" type="button" disabled={!model || !plan.count || lacksQuota || !!finished} onClick={() => void translate()}>
          {job ? l("继续翻译", "Resume translation") : l("开始翻译", "Translate")}</button>}
      {finished && <button type="button" onClick={() => downloadText(output, safeName)}>{l("导出 UTF-8", "Export UTF-8")}</button>}
      {image && finished && <button type="button" onClick={() => void copyText(output)
        .then(() => setNotice(t("v4.copy.done")), () => setNotice(t("v4.copy.failed")))}>{t("v4.copy.translation")}</button>}
      {text && <span className="muted" role="status">{job ? `${completedSegments} / ${totalSegments}` : totalSegments} {l("个片段", "sections")}</span>}
    </div>
  </section>;
}
