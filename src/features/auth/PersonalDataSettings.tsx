import { useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { localEdition } from "@/deployment";
import { api, ApiError, humanError } from "@/lib/api";
import { downloadFile } from "@/features/advanced/catalog";
import { personalMaxBytes, personalBundleSchema, type MergeSummary, type PersonalBundle } from "../../../shared/personalData";
import { personalExportFiles } from "./personalExport";
import { useSession } from "./session";

type Preview = { summary: MergeSummary; preferences: boolean; receipt?: string };
const sections = ["history", "vocabulary", "glossary", "preferences"] as const;

export default function PersonalDataSettings() {
  const { user, reloadPreferences } = useSession();
  const { i18n } = useTranslation();
  const zh = i18n.language.startsWith("zh");
  const l = (cn: string, en: string) => zh ? cn : en;
  const [bundle, setBundle] = useState<PersonalBundle>();
  const [includePreferences, setIncludePreferences] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [result, setResult] = useState<Preview>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [exportParts, setExportParts] = useState(0);
  const [exportSections, setExportSections] = useState<readonly (typeof sections)[number][]>(sections);
  const headers = { "X-Translator-Account": user.id };

  async function perform(task: () => Promise<void>) {
    setWorking(true);
    setError("");
    try { await task(); }
    catch (failure) { setError(humanError(failure, zh)); }
    finally { setWorking(false); }
  }
  async function download() {
    setExportParts(0);
    const data = localEdition ? await (await import("@/lib/localData")).exportLocal().catch(() => {
      throw new ApiError(503, "local_storage_failed");
    }) : await api<PersonalBundle>("/me/personal-data", { headers });
    const files = personalExportFiles({ ...data, history: exportSections.includes("history") ? data.history : [],
      vocabulary: exportSections.includes("vocabulary") ? data.vocabulary : [],
      glossary: exportSections.includes("glossary") ? data.glossary : [],
      preferences: exportSections.includes("preferences") ? data.preferences : undefined });
    const filename = `transstack-personal-${data.exportedAt.slice(0, 10)}`;
    if (files.length === 1) {
      downloadFile(files[0], `${filename}.json`);
      return;
    }
    const { BlobReader, BlobWriter, ZipWriter } = await import("@zip.js/zip.js");
    const zip = new ZipWriter(new BlobWriter("application/zip"), { useWebWorkers: false });
    for (const [index, file] of files.entries()) {
      await zip.add(`${filename}-part-${index + 1}.json`, new BlobReader(file));
    }
    downloadFile(await zip.close(), `${filename}.zip`);
    setExportParts(files.length);
  }
  function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    setBundle(undefined);
    setIncludePreferences(false);
    setPreview(undefined);
    setResult(undefined);
    if (!file) return;
    void perform(async () => {
      if (file.size > personalMaxBytes) throw new ApiError(413, "body_too_large");
      let value;
      try { value = JSON.parse(await file.text()); } catch { throw new ApiError(400, "personal_invalid"); }
      if (value?.format === "transstack-personal-data" && value.schemaVersion !== 1) throw new ApiError(400, "personal_version");
      const parsed = personalBundleSchema.safeParse(value);
      if (!parsed.success) throw new ApiError(400, parsed.error.issues.some(issue => issue.code === "too_big")
        ? "personal_limits" : "personal_invalid");
      setBundle(parsed.data);
    });
  }
  async function apply(phase: "preview" | "import") {
    if (!bundle || (phase === "import" && !preview)) return;
    const data = localEdition ? await (await import("@/lib/localData")).importLocal(bundle, includePreferences, phase === "preview").catch(() => {
      throw new ApiError(503, "local_storage_failed");
    }) : await api<Preview>(`/me/personal-data/${phase}`, { method: "POST",
      body: { bundle, includePreferences, receipt: phase === "import" ? preview?.receipt : undefined }, headers });
    if (phase === "preview") setPreview(data);
    else {
      setResult(data);
      setPreview(undefined);
      setBundle(undefined);
      if (data.preferences) reloadPreferences();
    }
  }
  const totals = (summary: MergeSummary) => [
    [l("新增", "Added"), summary.added], [l("跳过重复", "Duplicates skipped"), summary.skipped],
    [l("保留目标冲突项", "Conflicts kept at destination"), summary.conflicts],
    [l("不能迁移", "Unavailable"), summary.unavailable],
  ];
  const names = { history: l("历史与收藏", "History and favorites"), vocabulary: l("生词", "Vocabulary"),
    glossary: l("术语", "Glossary"), preferences: l("可移植偏好", "Portable preferences") };
  return <section className="surface settings-card form-stack">
    <p>{l("备份和搬迁历史、收藏、生词、私人术语与可移植偏好。导出的 JSON 是明文，可能含原文和译文，请妥善保管。",
      "Back up or move history, favorites, vocabulary, glossary and portable preferences. The JSON is unencrypted and may contain your source texts and translations.")}</p>
    <p className="muted">{l("账号、凭据、模型配置和私人提示词模板不在资料包内。私人提示词模板可引用原实例模型或自定义指令，跨实例后需要手动重建。",
      "Accounts, credentials, provider settings and private prompt templates are excluded. Recreate private prompt templates manually because they can refer to models and instructions from their original instance.")}</p>
    {localEdition && <p className="muted">{l("清理站点数据、使用无痕窗口或换站点地址可能使本地资料不可用。建议定期备份。",
      "Clearing site data, using private browsing or changing the site address can make local data unavailable. Keep a backup.")}</p>}
    <details><summary>{l("选择导出范围", "Choose what to export")}</summary>
      {sections.map(key => <label className="check" key={key}>
        <input type="checkbox" checked={exportSections.includes(key)} onChange={event => {
          setExportSections(event.target.checked ? [...exportSections, key] : exportSections.filter(value => value !== key));
        }} />{names[key]}
      </label>)}
    </details>
    <button type="button" className="primary self-start" disabled={working || !exportSections.length} onClick={() => void perform(download)}>
      {l("导出个人资料 JSON", "Export personal data JSON")}
    </button>
    {exportParts > 1 && <p role="status">{l(
      `备份已分成 ${exportParts} 份 JSON。解压 ZIP 后逐份预览并导入。`,
      `The ZIP contains ${exportParts} JSON files. Extract them, then preview and import each file.`,
    )}</p>}
    <label>{l("选择资料文件（最多 8 MiB）", "Choose a personal data file (up to 8 MiB)")}
      <input type="file" accept="application/json,.json" onChange={readFile} disabled={working} />
    </label>
    {bundle && <>
      <p>{l("目标", "Destination")} · {localEdition ? l("此浏览器", "This browser") : <strong>{user.username}</strong>}</p>
      <p className="muted">{l("历史与收藏", "History and favorites")} {bundle.history.length} · {l("生词", "Vocabulary")} {bundle.vocabulary.length} · {l("术语", "Glossary")} {bundle.glossary.length}</p>
      <label className="check"><input type="checkbox" checked={includePreferences} disabled={working || !bundle.preferences}
        onChange={event => { setIncludePreferences(event.target.checked); setPreview(undefined); }} />{l("同时导入可移植偏好", "Also import portable preferences")}</label>
      <button type="button" className="self-start" disabled={working} onClick={() => void perform(() => apply("preview"))}>{l("预览合并", "Preview merge")}</button>
    </>}
    {(preview || result) && <div className="settings-card" role="status">
      <strong>{preview ? l("预览结果", "Merge preview") : l("导入完成", "Import complete")}</strong>
      <ul>{totals((preview ?? result)!.summary).map(([label, count]) => <li key={label}>{label} · {count}</li>)}</ul>
      {!!(preview ?? result)!.summary.expired && <p>{l("部分未收藏历史已超出目标的留存范围，保留原日期因此跳过。",
        "Some unfavorited history is outside the destination retention window and was skipped to preserve its original dates.")}</p>}
    </div>}
    {preview && <button type="button" className="primary self-start" disabled={working}
      onClick={() => void perform(() => apply("import"))}>{l("确认合并导入", "Confirm import")}</button>}
    {error && <p role="alert" className="notice error">{error}</p>}
  </section>;
}
