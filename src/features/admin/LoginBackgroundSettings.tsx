import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { label } from "@/i18n/ui";
import { HelpHint } from "@/components/common/HelpHint";
import { api, ApiError } from "@/lib/api";
import { PhotoCredit } from "@/features/auth/LoginBackdrop";
import { localLoginCovers, localLoginSrc, sizedLoginPhoto, type LocalLoginCover } from "@/lib/loginBackground";
import {
  LoginBackgroundImageError,
  loginBackgroundData,
  prepareCustomLoginBackground,
  type PreparedLoginBackground,
} from "@/lib/prepareLoginBackground";
import {
  LOGIN_BACKGROUND_STANDARDS,
  type LoginBackgroundSettings,
  type LoginPhoto,
  type LoginPhotoCandidate,
} from "../../../shared/loginBackground";

const endpoint = "/admin/login-background";

function CropPreview({ image, caption }: { image: ReactNode; caption: ReactNode }) {
  return <figure className="unsplash-preview">
    <div className="unsplash-preview-shell" aria-hidden="true">
      <div className="unsplash-preview-photo">{image}</div>
      <div className="unsplash-preview-form"><i /><i /><i /></div>
    </div>
    <figcaption>{caption}</figcaption>
  </figure>;
}

function PhotoPreview({ photo }: { photo: LoginPhoto }) {
  const { t } = useTranslation();
  const [broken, setBroken] = useState(false);
  const [localBroken, setLocalBroken] = useState(false);
  const local = photo.imageUrl.startsWith("/api/login-background/images/");
  return <CropPreview image={broken
    ? !localBroken && <img src={localLoginSrc(localLoginCovers[0])} alt="" onError={() => setLocalBroken(true)} />
    : <img src={sizedLoginPhoto(photo, 800)} alt=""
      {...(local ? {} : { referrerPolicy: "no-referrer" as const, crossOrigin: "anonymous" as const })}
      onError={() => setBroken(true)} />}
  caption={broken ? <span className="error">{t("v3.unsplash.imageFailed")}</span>
    : photo.photographer ? <PhotoCredit photo={photo} /> : <span>{t("v3.unsplash.customPreview")}</span>} />;
}

function LocalCoverGallery() {
  const { t } = useTranslation();
  const l = label;
  const [preview, setPreview] = useState<LocalLoginCover>();
  return <section className="surface settings-card form-stack">
    <div className="heading-with-help">
      <h3>{t("v3.localCovers.title")}</h3>
      <HelpHint
        label={l("查看内置背景说明", "About built-in backgrounds")}
        summary={t("v3.localCovers.summary")}>
        <p>{t("v3.localCovers.description")}</p>
        <p>{t("v3.unsplash.mobileNote")}</p>
      </HelpHint>
    </div>
    <div className="unsplash-photos local-cover-gallery" role="group" aria-label={t("v3.localCovers.title")}>
      {localLoginCovers.map(cover => {
        const name = t(`v3.localCovers.${cover}`);
        return <button key={cover} type="button" aria-pressed={preview === cover}
          onClick={() => setPreview(preview === cover ? undefined : cover)}>
          <img src={localLoginSrc(cover)} alt="" loading="lazy" width="320" height="400" />
          <span>{name}</span><small>{t("v3.localCovers.preview")}</small>
        </button>;
      })}
    </div>
    {preview && <div className="form-stack">
      <h4>{t("v3.localCovers.previewTitle")}</h4>
      <CropPreview image={<img src={localLoginSrc(preview)} alt="" />} caption={t(`v3.localCovers.${preview}`)} />
    </div>}
  </section>;
}

function CustomBackground({ saved, onSaved, onReload }: {
  saved?: LoginBackgroundSettings;
  onSaved: (result: LoginBackgroundSettings, message: string) => void;
  onReload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const s = (key: string, values?: Record<string, unknown>) => String(values
    ? t(`v3.unsplash.${key}`, values) : t(`v3.unsplash.${key}`));
  const input = useRef<HTMLInputElement>(null);
  const previewUrl = useRef<string | undefined>(undefined);
  const [draft, setDraft] = useState<{ file: File } & PreparedLoginBackground>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; reload?: boolean }>();
  const current = saved?.mode === "custom" ? saved.photo : undefined;

  useEffect(() => () => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
  }, []);
  function clearDraft() {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = undefined;
    setDraft(undefined);
    if (input.current) input.current.value = "";
  }
  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    clearDraft();
    setError(undefined);
    if (!file) return;
    setBusy(true);
    try {
      const prepared = await prepareCustomLoginBackground(file);
      previewUrl.current = URL.createObjectURL(prepared.blob);
      setDraft({ file, ...prepared });
    } catch (cause) {
      const code = cause instanceof LoginBackgroundImageError ? cause.code : "custom_invalid_image";
      setError({ text: String(t(`v3.errors.${code}`, { defaultValue: t("v3.errors.request_failed") })) });
    } finally { setBusy(false); }
  }
  async function upload() {
    if (!saved || !draft || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const result = await api<LoginBackgroundSettings>(endpoint + "/custom", { method: "POST",
        body: { revision: saved.revision, data: await loginBackgroundData(draft.blob) } });
      clearDraft();
      onSaved(result, s("customApplied"));
    } catch (cause) {
      const key = cause instanceof ApiError ? cause.code : "network_error";
      setError({ text: String(t(`v3.errors.${key}`, { defaultValue: t("v3.errors.request_failed") })),
        reload: key === "login_background_revision_changed" });
    } finally { setBusy(false); }
  }
  return <section className="surface settings-card form-stack custom-background">
    <div className="settings-title-row">
      <div className="heading-with-help">
        <h3>{s("customTitle")}</h3>
        <HelpHint label={s("customHelpLabel")} summary={s("customSummary")}>
          <p>{s("customDescription")}</p>
        </HelpHint>
      </div>
      <span className="status-chip">{s(current ? "customPublished" : "customNotPublished")}</span>
    </div>
    <ul className="background-standards">
      <li>{s("standardSize")}</li>
      <li>{s("standardRatio")}</li>
      <li>{s("standardFormat")}</li>
      <li>{s("standardProcessing")}</li>
    </ul>
    <div className="custom-upload-row">
      <label htmlFor="custom-login-background">{s("customChoose")}</label>
      <input ref={input} id="custom-login-background" type="file" accept={LOGIN_BACKGROUND_STANDARDS.acceptedTypes.join(",")}
        disabled={busy || !saved} onChange={event => void choose(event)} />
    </div>
    {draft && <div className="form-stack">
      <CropPreview image={<img src={previewUrl.current} alt="" />} caption={s("customPreview")} />
      <p className="muted">{s("customPrepared", { sourceWidth: draft.sourceWidth, sourceHeight: draft.sourceHeight,
        width: draft.width, height: draft.height, size: Math.ceil(draft.blob.size / 1024) })}</p>
    </div>}
    {!draft && current && <div className="form-stack">
      <h4>{s("customCurrent")}</h4>
      <PhotoPreview key={current.imageUrl} photo={current} />
    </div>}
    {error && <p className="notice error" role="alert">{error.text}
      {error.reload && <> <button type="button" disabled={busy}
        onClick={() => void onReload().then(() => setError(undefined))}>{s("reload")}</button></>}</p>}
    <div className="control-row">
      <button className="primary" type="button" disabled={busy || !draft || !saved} onClick={() => void upload()}>
        {s(busy ? "working" : "customUpload")}
      </button>
    </div>
  </section>;
}

export default function LoginBackgroundSettingsPanel() {
  const { t } = useTranslation();
  const l = label;
  const s = (key: string, values?: Record<string, unknown>) => String(values
    ? t(`v3.unsplash.${key}`, values) : t(`v3.unsplash.${key}`));
  const [saved, setSaved] = useState<LoginBackgroundSettings>();
  const [enabled, setEnabled] = useState(false);
  const [accessKey, setAccessKey] = useState("");
  const [collectionId, setCollectionId] = useState("");
  const [photos, setPhotos] = useState<LoginPhotoCandidate[]>();
  const [selected, setSelected] = useState<LoginPhoto>();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; failed?: boolean; conflict?: boolean }>();
  const version = useRef(0);

  function receive(result: LoginBackgroundSettings) {
    setSaved(result);
    setEnabled(result.mode === "unsplash");
    setCollectionId(result.collectionId);
    const candidates = result.photos ?? (result.photo ? [result.photo] : []);
    const savedSelection = candidates.find(photo => photo.source === "unsplash" && photo.cacheId
      && photo.id === result.photo?.id);
    setSelected(savedSelection);
    setPhotos(undefined);
    setAccessKey("");
  }
  function applySaved(result: LoginBackgroundSettings, message: string) {
    receive(result);
    setFeedback({ text: message });
  }
  function fail(cause: unknown) {
    const key = cause instanceof ApiError ? cause.code : "network_error";
    setFeedback({ text: String(t(`v3.errors.${key}`, { defaultValue: t("v3.errors.request_failed") })),
      failed: true, conflict: key === "unsplash_revision_changed" });
  }
  useEffect(() => {
    const signal = new AbortController();
    api<LoginBackgroundSettings>(endpoint, { signal: signal.signal }).then(result => {
      if (!signal.signal.aborted) receive(result);
    }).catch(() => { if (!signal.signal.aborted) setFeedback({ text: "loadFailed", failed: true }); });
    return () => signal.abort();
  }, []);

  async function testConnection() {
    if (!collectionId.trim() || busy) return;
    const attempt = ++version.current;
    setBusy(true);
    setFeedback(undefined);
    try {
      const result = await api<{ photos: LoginPhotoCandidate[]; empty: string; total: number; skipped: number }>(endpoint + "/test", {
        method: "POST", body: { collectionId: collectionId.trim(), accessKey },
      });
      if (attempt !== version.current) return;
      setPhotos(result.photos);
      setSelected(current => current && result.photos.find(photo => photo.id === current.id)
        || (result.photos.length === 1 ? result.photos[0] : undefined));
      if (result.photos.length) {
        setFeedback({ text: result.skipped
          ? s("testOkSkipped", { count: result.photos.length, skipped: result.skipped })
          : s("testOkCount", { count: result.photos.length }) });
      } else {
        setFeedback({ text: String(t(`v3.errors.${result.empty}`)), failed: true });
      }
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  }

  async function save(event: FormEvent<HTMLFormElement> | null, action: "apply" | "clear") {
    event?.preventDefault();
    if (!saved || busy || (action === "apply" && enabled && !selected)) return;
    if (action === "clear" && !window.confirm(s("confirmClear"))) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      if (action === "clear" || !enabled) {
        const result = await api<LoginBackgroundSettings>(endpoint, { method: "PATCH", body: {
          revision: saved.revision, enabled: false,
          collectionId: action === "clear" ? saved.collectionId : collectionId.trim() || saved.collectionId,
          clearKey: action === "clear" || undefined,
        } });
        applySaved(result, s(action === "clear" ? "cleared" : "localSaved"));
        return;
      }

      const collection = collectionId.trim();
      let list: LoginPhoto[] = photos ?? [];
      if (photos) {
        for (let index = 0; index < photos.length; index++) {
          const candidate = photos[index]!;
          if (candidate.cached) continue;
          setFeedback({ text: s("cacheProgress", { current: index + 1, total: photos.length }) });
          const result = await api<{ photo: LoginPhoto }>(endpoint + "/cache", { method: "POST",
            body: { token: candidate.cacheToken, accessKey } });
          candidate.cached = result.photo;
          setPhotos(current => current?.map(photo => photo.id === candidate.id ? { ...photo, cached: result.photo } : photo));
        }
      } else if (collection === saved.collectionId) {
        list = (saved.photos ?? (saved.photo ? [saved.photo] : [])).filter(photo =>
          photo.source === "unsplash" && !!photo.cacheId);
      }
      if (!collection || !list.length || !selected) throw new ApiError(400, "unsplash_cache_selection_required");
      if (!list.some(photo => photo.id === selected.id)) throw new ApiError(400, "unsplash_cache_selection_required");
      setFeedback({ text: s("publishing") });
      const result = await api<LoginBackgroundSettings>(endpoint, { method: "PATCH", body: {
        revision: saved.revision, enabled: true, collectionId: collection, accessKey,
        photoIds: list.map(photo => photo.id), photoId: selected.id,
      } });
      applySaved(result, s("appliedCount", { count: result.photos?.length ?? list.length }));
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  }
  async function reload() {
    setBusy(true);
    setFeedback(undefined);
    try {
      const result = await api<LoginBackgroundSettings>(endpoint);
      receive(result);
      setFeedback({ text: s("reloaded") });
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  }
  const notice = feedback && <p className={feedback.failed ? "notice error" : "settings-status"} role={feedback.failed ? "alert" : "status"}>
    {feedback.text === "loadFailed" ? s("loadFailed") : feedback.text}
    {(feedback.conflict || !saved) && <> <button type="button" onClick={() => void reload()} disabled={busy}>{s("reload")}</button></>}
  </p>;
  const savedUnsplash = enabled === (saved?.mode === "unsplash");
  const editingPhoto = enabled && (!!accessKey || collectionId !== saved?.collectionId
    || (!!selected && selected.id !== saved?.photo?.id));
  const dirty = !savedUnsplash || editingPhoto;
  return <>
    <LocalCoverGallery />
    {notice}
    {!saved && !notice && <p role="status">{t("v3.navigation.loading")}</p>}
    <CustomBackground saved={saved} onSaved={applySaved} onReload={reload} />
    {saved && <form className="surface settings-card form-stack unsplash-settings" onSubmit={event => void save(event, "apply")}>
      <div className="settings-title-row">
        <div className="heading-with-help">
          <h3>Unsplash</h3>
          <HelpHint label={l("查看 Unsplash 桌面预览说明", "About the Unsplash desktop preview")} summary={s("scopeSummary")}>
            <p>{s("scope")}</p>
          </HelpHint>
        </div>
        <span className="status-chip">{s(saved.mode === "unsplash" ? "remotePublished"
          : saved.mode === "custom" ? "unsplashInactive" : "localPublished")}</span>
      </div>
      <label className="check"><input type="checkbox" checked={enabled} disabled={busy}
        onChange={event => setEnabled(event.target.checked)} />{s("prefer")}</label>
      {enabled && <>
        <div className="unsplash-fields">
          <div className="field-block">
            <div className="field-head">
              <label htmlFor="unsplash-access-key">{s("key")}</label>
              <HelpHint label={l("查看 Unsplash Access Key 说明", "About the Unsplash Access Key")} summary={<a href="https://unsplash.com/oauth/applications" target="_blank" rel="noopener noreferrer">{s("developerApp")}</a>}>
                <p>{s("keyHelp")}</p>
              </HelpHint>
            </div>
            <input id="unsplash-access-key" value={accessKey} type="password" name="unsplashAccessKey" autoComplete="new-password" autoCapitalize="off"
              spellCheck={false} maxLength={180} placeholder={s(saved.configured ? "keyConfigured" : "keyPlaceholder")}
              onChange={event => { setAccessKey(event.target.value); setPhotos(undefined); setSelected(undefined); }} disabled={busy} />
          </div>
          <label>{s("collection")}<input value={collectionId} maxLength={80} spellCheck={false} autoCapitalize="off" disabled={busy}
            pattern={"[A-Za-z0-9_\\-]+"} onChange={event => { setCollectionId(event.target.value); setPhotos(undefined); setSelected(undefined); }} /></label>
        </div>
        <button className="self-start" type="button" disabled={busy || !collectionId.trim() || (!accessKey && !saved.configured)}
          onClick={() => void testConnection()}>{s("test")}</button>
        {!!photos?.length && <div className="unsplash-photos" role="group" aria-label={s("candidates")}>
          {photos.map(candidate => {
            const photo = candidate.cached ?? candidate;
            const local = photo.imageUrl.startsWith("/api/login-background/images/");
            return <figure key={candidate.id} className="unsplash-candidate">
              <button type="button" disabled={busy} aria-pressed={candidate.id === selected?.id}
                onClick={() => setSelected(candidate)}>
                <img loading="lazy" src={sizedLoginPhoto(photo, 220)} alt=""
                  {...(local ? {} : { referrerPolicy: "no-referrer" as const, crossOrigin: "anonymous" as const })} />
                <span>{candidate.photographer}</span><small>{candidate.width} × {candidate.height}{candidate.cached ? ` · ${s("cached")}` : ""}</small>
              </button>
              <figcaption><PhotoCredit photo={candidate} /></figcaption>
            </figure>;
          })}
        </div>}
        {selected && <div className="form-stack"><h4>{s("desktopPreview")}</h4>
          <PhotoPreview key={selected.imageUrl} photo={photos?.find(photo => photo.id === selected.id)?.cached ?? selected} /></div>}
        <p className="muted">{s("cacheNote")}</p>
      </>}
      <div className="control-row unsplash-actions">
        <button className="primary" type="submit" disabled={busy || !dirty || (enabled && !selected)}>{s(busy ? "working" : "apply")}</button>
        {saved.configured && <button type="button" onClick={() => void save(null, "clear")} disabled={busy}>{s("clear")}</button>}
        {dirty && <span className="muted">{s("unsaved")}</span>}
      </div>
    </form>}
  </>;
}
