import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { label } from "@/i18n/ui";
import { HelpHint } from "@/components/common/HelpHint";
import { api, ApiError } from "@/lib/api";
import { createRequestId } from "@/lib/requestId";
import { PhotoCredit } from "@/features/auth/LoginBackdrop";
import { localLoginCovers, localLoginSrc, sizedLoginPhoto, type LocalLoginCover } from "@/lib/loginBackground";
import type { LoginBackgroundSettings, LoginPhoto } from "../../../shared/loginBackground";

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
  return <CropPreview image={broken
    ? !localBroken && <img src={localLoginSrc(localLoginCovers[0])} alt="" onError={() => setLocalBroken(true)} />
    : <img src={sizedLoginPhoto(photo, 800)} alt="" referrerPolicy="no-referrer" crossOrigin="anonymous" onError={() => setBroken(true)} />}
    caption={broken ? <span className="error">{t("v3.unsplash.imageFailed")}</span> : <PhotoCredit photo={photo} />} />;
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

export default function LoginBackgroundSettingsPanel() {
  const { t } = useTranslation();
  const l = label;
  const s = (key: string) => t(`v3.unsplash.${key}`);
  const [saved, setSaved] = useState<LoginBackgroundSettings>();
  const [enabled, setEnabled] = useState(false);
  const [accessKey, setAccessKey] = useState("");
  const [collectionId, setCollectionId] = useState("");
  const [photos, setPhotos] = useState<LoginPhoto[]>();
  const [selected, setSelected] = useState<LoginPhoto>();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; failed?: boolean; conflict?: boolean }>();
  const version = useRef(0);

  function receive(result: LoginBackgroundSettings) {
    setSaved(result); setEnabled(result.enabled); setCollectionId(result.collectionId);
    setSelected(result.photo); setPhotos(undefined); setAccessKey("");
  }
  function fail(cause: unknown) {
    const key = cause instanceof ApiError ? cause.code : "network_error";
    setFeedback({ text: t(`v3.errors.${key}`, { defaultValue: t("v3.errors.request_failed") }),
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
    setBusy(true); setFeedback(undefined);
    try {
      const result = await api<{photos: LoginPhoto[]; empty: string}>(endpoint + "/test", {
        method: "POST", body: { collectionId, accessKey },
      });
      if (attempt !== version.current) return;
      setPhotos(result.photos);
      setSelected(selected && result.photos.find(photo => photo.id === selected.id));
      setFeedback({ text: result.photos.length ? s("testOk") : t(`v3.errors.${result.empty}`) });
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  }
  async function save(event: FormEvent<HTMLFormElement> | null, action: "apply" | "clear") {
    event?.preventDefault();
    if (!saved || busy || (action === "apply" && enabled && !selected)) return;
    if (action === "clear" && !window.confirm(s("confirmClear"))) return;
    setBusy(true); setFeedback(undefined);
    try {
      const useRemote = action === "apply" && enabled;
      const result = await api<LoginBackgroundSettings>(endpoint, { method: "PATCH", body: {
        revision: saved.revision, enabled: useRemote, collectionId: useRemote ? collectionId.trim() : saved.collectionId,
        accessKey: useRemote ? accessKey : undefined, clearKey: action === "clear" || undefined,
        photoId: useRemote ? selected?.id : undefined, attemptId: useRemote ? createRequestId() : undefined,
      } });
      receive(result); setFeedback({ text: s(useRemote ? "applied" : action === "clear" ? "cleared" : "localSaved") });
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  }
  async function reload() {
    setBusy(true); setFeedback(undefined);
    try {
      const result = await api<LoginBackgroundSettings>(endpoint);
      if (saved) setSaved(result);
      else receive(result);
      setFeedback({ text: s("reloaded") });
    } catch (cause) { fail(cause); }
    finally { setBusy(false); }
  }
  const notice = feedback && <p className={feedback.failed ? "notice error" : "settings-status"} role={feedback.failed ? "alert" : "status"}>
    {feedback.text === "loadFailed" ? s("loadFailed") : feedback.text}
    {(feedback.conflict || !saved) && <> <button type="button" onClick={() => void reload()} disabled={busy}>{s("reload")}</button></>}
  </p>;
  const editingPhoto = enabled && (!!accessKey || collectionId !== saved?.collectionId || selected?.id !== saved?.photo?.id);
  const dirty = enabled !== saved?.enabled || editingPhoto;
  return <>
    <LocalCoverGallery />
    {notice}
    {!saved && !notice && <p role="status">{t("v3.navigation.loading")}</p>}
    {saved && <form className="surface settings-card form-stack unsplash-settings" onSubmit={event => void save(event, "apply")}>
      <div className="settings-title-row">
        <div className="heading-with-help">
          <h3>Unsplash</h3>
          <HelpHint label={l("查看 Unsplash 桌面预览说明", "About the Unsplash desktop preview")} summary={s("scopeSummary")}>
            <p>{s("scope")}</p>
          </HelpHint>
        </div>
        <span className="status-chip">{s(saved.enabled ? "remotePublished" : "localPublished")}</span>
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
          {photos.map(photo => <figure key={photo.id} className="unsplash-candidate">
            <button type="button" disabled={busy} aria-pressed={photo.id === selected?.id} onClick={() => setSelected(photo)}>
              <img loading="lazy" src={sizedLoginPhoto(photo, 220)} alt="" referrerPolicy="no-referrer" crossOrigin="anonymous" />
              <span>{photo.photographer}</span><small>{photo.width} × {photo.height}</small>
            </button>
            <figcaption><PhotoCredit photo={photo} /></figcaption>
          </figure>)}
        </div>}
        {selected && <div className="form-stack"><h4>{s("desktopPreview")}</h4><PhotoPreview key={selected.id} photo={selected} /></div>}
      </>}
      <div className="control-row unsplash-actions">
        <button className="primary" type="submit" disabled={busy || !dirty || (enabled && !selected)}>{s(busy ? "working" : "apply")}</button>
        {saved.configured && <button type="button" onClick={() => void save(null, "clear")} disabled={busy}>{s("clear")}</button>}
        {dirty && <span className="muted">{s("unsaved")}</span>}
      </div>
    </form>}
  </>;
}
