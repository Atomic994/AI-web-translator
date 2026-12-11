import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { Languages } from "lucide-react";
import { useTranslation } from "react-i18next";
import { api, ApiError, humanError } from "@/lib/api";
import ThemeSelector from "@/components/common/ThemeSelector";
import LanguageSelector from "@/components/common/LanguageSelector";
import { useThemeStore } from "@/stores/theme.store";
import AuthForm from "@/features/auth/AuthForm";
import type { Identity, Preferences } from "../../../shared/contracts";

interface Session { user: Identity; prefs: Preferences }
export default function AppLayout() {
  const { pathname: path } = useLocation();
  const { i18n } = useTranslation();
  const zh = i18n.language?.startsWith("zh") ?? false;
  const [session, setSession] = useState<Session | null>();
  const [site, setSite] = useState({ name: "AI Web Translator", registration: true });
  const [error, setError] = useState<unknown>();
  const queue = useRef(Promise.resolve());
  const channel = useRef<BroadcastChannel>(null);
  const activeUser = useRef<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [ending, setEnding] = useState(false);
  const theme = useThemeStore(s => s.setMode);

  const end = useCallback(() => {
    activeUser.current = null;
    setSession(null);
  }, []);
  const accept = useCallback(async (user: Identity, signal?: AbortSignal) => {
    const prefs = await api<Preferences>("/me/preferences", { signal });
    if (signal?.aborted) return;
    activeUser.current = user.id;
    theme(prefs.theme);
    if (prefs.uiLanguage) void i18n.changeLanguage(prefs.uiLanguage);
    setSession({ user, prefs });
  }, [i18n, theme]);

  useEffect(() => {
    const request = new AbortController();
    api<typeof site>("/site", { signal: request.signal }).then(setSite).catch(() => {});
    api<Identity>("/auth/me", { signal: request.signal }).then(user => accept(user, request.signal)).catch(failure => {
      if (request.signal.aborted) return;
      if (failure instanceof ApiError && failure.status === 401) end();
      else setError(failure);
    });
    return () => request.abort();
  }, [accept, end, refresh]);
  useEffect(() => {
    if (typeof BroadcastChannel !== "undefined") {
      channel.current = new BroadcastChannel("translator-session");
      channel.current.onmessage = () => end();
    }
    window.addEventListener("translator-session-ended", end);
    return () => {
      window.removeEventListener("translator-session-ended", end);
      channel.current?.close();
      channel.current = null;
    };
  }, [end]);
  useEffect(() => {
    document.documentElement.lang = i18n.language;
    document.documentElement.dir = i18n.dir();
  }, [i18n, i18n.language]);

  function save(update: Partial<Preferences>) {
    const id = session?.user.id;
    const operation = queue.current.then(async () => {
      if (!id || activeUser.current !== id) return;
      const prefs = await api<Preferences>("/me/preferences", { method: "PATCH", body: update });
      if (activeUser.current === id) {
        setSession(value => value?.user.id === id ? { ...value, prefs } : value);
        if (update.theme) theme(update.theme);
        if (update.uiLanguage) void i18n.changeLanguage(update.uiLanguage);
      }
    });
    queue.current = operation.catch(() => {});
    return operation;
  }
  async function logout() {
    setEnding(true);
    setError(undefined);
    try {
      await queue.current;
      await api("/auth/logout", { method: "POST" });
      channel.current?.postMessage("ended");
      end();
    } catch (failure) { setError(failure); }
    finally { setEnding(false); }
  }
  const authPath = ["/login", "/register", "/reset-password"].includes(path);
  return <>
    <header className="app-header">
      <div className="shell header-content">
        <Link to="/" className="wordmark"><Languages size={25} aria-hidden="true" /><span>{site.name}</span></Link>
        {session && <nav aria-label={zh ? "网站导航" : "Site navigation"}>
          <Link to="/history">{zh ? "历史" : "History"}</Link>
          <Link to="/favorites">{zh ? "收藏" : "Favorites"}</Link>
          <Link to="/vocabulary">{zh ? "学习" : "Learning"}</Link>
          <Link to="/settings">{zh ? "设置" : "Settings"}</Link>
          {session.user.role === "admin" && <Link to="/admin">{zh ? "管理" : "Admin"}</Link>}
          <button type="button" onClick={() => void logout()} disabled={ending}>{zh ? "退出" : "Sign out"}</button>
        </nav>}
        {session === null && <div className="header-options"><LanguageSelector /><ThemeSelector /></div>}
      </div>
    </header>
    <main className="shell main-content">
      {error != null && <p role="alert" className="notice error">{humanError(error, zh)} <button onClick={() => { setError(undefined); setRefresh(n => n + 1); }}>{zh ? "重试" : "Retry"}</button></p>}
      {ending ? <p role="status">{zh ? "正在退出…" : "Signing out…"}</p>
        : session === undefined ? (!error && <p role="status">{zh ? "正在加载…" : "Loading…"}</p>)
        : !session ? (authPath
          ? <AuthForm key={path} mode={path} registration={site.registration} onAuth={() => {
            channel.current?.postMessage("changed");
            window.location.replace("/");
          }} />
          : <Navigate to="/login" replace />)
        : authPath ? <Navigate to="/" replace />
        : path.startsWith("/admin") && session.user.role !== "admin"
          ? <p role="alert" className="notice error">{zh ? "此页面仅管理员可访问" : "This page requires administrator access"}</p>
          : <Outlet key={session.user.id} context={{ ...session, save, end }} />}
    </main>
  </>;
}
