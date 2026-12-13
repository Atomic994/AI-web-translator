import { useEffect, useState, type CSSProperties } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ApiError, humanError } from "@/lib/api";
import { saveAccountAppearance, wallpaperImage, type Palette } from "@/lib/appearance";
import { localPreferences, saveLocalPreferences } from "@/lib/localData";
import { useThemeStore } from "@/stores/theme.store";
import { defaultPreferences, type Preferences } from "../../../shared/contracts";
import { localAccount } from "../../../shared/personalData";
import { siteTitle } from "../../../shared/brand";
import { WorkspaceHeader, WorkspaceSectionNav } from "./WorkspaceNavigation";

const profile = { id: `${localAccount}:${import.meta.env.BASE_URL}`, username: "", role: "user" as const };
const unavailable = new Set(["/admin", "/login", "/register", "/reset-password", "/extensions"]);

export default function LocalLayout() {
  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, "") || "/";
  const { i18n, t } = useTranslation();
  const zh = i18n.language.startsWith("zh");
  const [prefs, setPrefs] = useState<Preferences>();
  const [failure, setFailure] = useState(false);
  const [revision, setRevision] = useState(0);
  const wallpaper = useThemeStore(state => state.wallpaper);
  const title = siteTitle(undefined, i18n.language);

  useEffect(() => {
    let active = true;
    function apply(value: Preferences) {
      if (!active) return;
      setPrefs(value);
      useThemeStore.getState().activate(profile.id, value.theme, undefined, value.themeExplicit ?? false);
      if (value.uiLanguage) void i18n.changeLanguage(value.uiLanguage);
    }
    void localPreferences().then(apply).catch(() => {
      if (active) { setFailure(true); apply(defaultPreferences); }
    });
    return () => { active = false; };
  }, [i18n, revision]);

  useEffect(() => {
    document.documentElement.lang = i18n.language;
    document.documentElement.dir = i18n.dir();
    document.title = title;
  }, [i18n, i18n.language, title]);

  async function save(update: Partial<Preferences>, palette?: Palette) {
    try {
      const value = await saveLocalPreferences(update.theme ? { ...update, themeExplicit: palette !== "classic" } : update);
      if (palette) saveAccountAppearance(profile.id, { palette });
      useThemeStore.getState().activate(profile.id, value.theme, undefined, value.themeExplicit ?? false);
      if (update.uiLanguage !== undefined) void i18n.changeLanguage(value.uiLanguage || navigator.language);
      setPrefs(value);
      setFailure(false);
    } catch { throw new ApiError(503, "local_storage_failed"); }
  }
  const settings = path === "/settings";
  const workspace = ["/", "/image", "/document", "/compare"].includes(path);
  return <>
    {!settings && <WorkspaceHeader name={title} path={path} />}
    <main data-workbench={workspace || undefined} className={settings ? "main-content settings-route" : "shell main-content workspace-main"}>
      {workspace && wallpaper.kind !== "default" && <div className="workspace-wallpaper" aria-hidden="true" style={{
        "--wallpaper": wallpaperImage(wallpaper), "--wallpaper-opacity": wallpaper.strength / 100,
      } as CSSProperties} />}
      {!settings && <p className="muted personal-mode-note">{zh ? "个人版 · 资料仅保存在此浏览器" : "Personal edition · Data stays in this browser"}</p>}
      {failure && <p role="alert" className="notice error">{humanError(new ApiError(503, "local_storage_failed"), zh)}</p>}
      <WorkspaceSectionNav path={path} />
      {unavailable.has(path) || path.startsWith("/admin/") ? <section className="surface settings-card">
        <h1>{zh ? "个人版不支持此功能" : "Unavailable in the personal edition"}</h1>
        <p>{zh ? "账号、邀请码、管理后台和浏览器扩展需要启用译桌后端。" : "Accounts, invitations, administration and extension pairing require the TransStack server."}</p>
        <Link to="/">{t("v3.navigation.workspace")}</Link>
      </section> : prefs ? <Outlet context={{ user: profile, prefs, save, end: () => {}, reloadSite: () => {},
        reloadPreferences: () => setRevision(value => value + 1) }} />
        : <p role="status">{t("v3.navigation.loading")}</p>}
    </main>
  </>;
}
