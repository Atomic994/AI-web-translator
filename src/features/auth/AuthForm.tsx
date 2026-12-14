import { useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { api, ApiError } from "@/lib/api";
import type { Identity } from "../../../shared/contracts";

type ErrorField = "form" | "username" | "confirmPassword" | "inviteCode" | "token";
const fieldsForError: Record<string, ErrorField> = {
  invite_unavailable: "inviteCode", reset_unavailable: "token", password_mismatch: "confirmPassword", username_unavailable: "username",
};

export default function AuthForm({ mode, registration, siteFailed, adminSetupDone, retrySite, onAuth }: {
  mode: string; registration?: boolean; siteFailed: boolean; adminSetupDone: boolean; retrySite: () => void; onAuth: (user: Identity) => void;
}) {
  const { t } = useTranslation();
  const register = mode === "/register";
  const reset = mode === "/reset-password";
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);
  const [failure, setFailure] = useState<{ field: ErrorField; code: string }>();
  const sending = useRef(false);
  const nav = useNavigate();
  const location = useLocation();
  const title = t(`v3.auth.${register ? "register" : reset ? "reset" : "login"}`);
  const allowed = !register || registration === true;
  const error = failure && t(`v3.errors.${failure.code}`, { defaultValue: t("v3.errors.request_failed") });
  const fieldError = (name: ErrorField) => failure?.field === name && <span role="alert" id={`${name}-error`} className="error">{error}</span>;
  const validation = (name: ErrorField) => ({
    "aria-invalid": failure?.field === name || undefined,
    "aria-describedby": failure?.field === name ? `${name}-error` : undefined,
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || !allowed) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | null;
    if ((register || reset) && data.password !== data.confirmPassword) {
      setFailure({ field: "confirmPassword", code: "password_mismatch" });
      field("confirmPassword")?.focus();
      return;
    }
    setFailure(undefined);
    sending.current = true;
    setBusy(true);
    try {
      const user = await api<Identity>(`/auth/${register ? "register" : reset ? "reset-password" : "login"}`, { method: "POST", body: data });
      if (reset) nav("/login", { replace: true, state: { reset: true } });
      else onAuth(user);
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : "network_error";
      const target = fieldsForError[code] ?? "form";
      setFailure({ field: target, code });
      for (const name of ["password", "confirmPassword", "inviteCode", "token"]) {
        const input = field(name);
        if (input) input.value = "";
      }
      setShown(false);
      requestAnimationFrame(() => (field(target === "form" ? "password" : target))?.focus());
    } finally { sending.current = false; setBusy(false); }
  }
  return <section className="auth-form" aria-labelledby="auth-title">
    <h1 id="auth-title">{title}</h1>
    {!register && !reset && location.state?.reset && <p className="notice" role="status">{t("v3.auth.resetDone")}</p>}
    {!register && !reset && adminSetupDone && <p className="notice" role="status">{t("v3.adminSetup.done")}</p>}
    {register && (siteFailed ? <p className="notice error" role="alert">{t("v3.errors.network_error")} <button type="button" onClick={retrySite}>{t("v3.navigation.retry")}</button></p>
      : <p className="muted" role={allowed ? undefined : "status"}>
        {t(`v3.auth.${registration === undefined ? "checkingRegistration" : allowed ? "inviteIntro" : "registrationClosed"}`)}
      </p>)}
    {reset && <p className="muted">{t("v3.auth.resetIntro")}</p>}
    {allowed && <form className="form-stack" onSubmit={submit} aria-busy={busy} onChange={() => failure && setFailure(undefined)}>
      {!reset && <label htmlFor="auth-user">{t("v3.auth.username")}<input id="auth-user" name="username" required minLength={3} maxLength={32}
        pattern={"[A-Za-z0-9_.\\-]{3,32}"} autoComplete="username" {...validation("username")} />{fieldError("username")}</label>}
      {reset && <label htmlFor="auth-token">{t("v3.auth.token")}<input id="auth-token" type="password" name="token" required maxLength={80}
        autoComplete="off" {...validation("token")} />{fieldError("token")}</label>}
      <div className="password-group">
        <label htmlFor="auth-password">{t("v3.auth.password")}</label>
        <div className="password-field">
          <input id="auth-password" type={shown ? "text" : "password"} name="password" required minLength={register || reset ? 12 : 1}
            maxLength={128} autoComplete={register || reset ? "new-password" : "current-password"} />
          <button type="button" className="quiet" aria-label={t(`v3.auth.${shown ? "hide" : "show"}`)} aria-pressed={shown}
            onClick={() => setShown(value => !value)}>{shown ? <EyeOff size={18} /> : <Eye size={18} />}</button>
        </div>
      </div>
      {(register || reset) && <label htmlFor="auth-confirm">{t("v3.auth.confirm")}<input id="auth-confirm" type="password" name="confirmPassword"
        required minLength={12} maxLength={128} autoComplete="new-password" {...validation("confirmPassword")} />{fieldError("confirmPassword")}</label>}
      {register && <label htmlFor="auth-invite">{t("v3.auth.invite")}<input id="auth-invite" type="password" name="inviteCode" required
        maxLength={100} autoComplete="off" {...validation("inviteCode")} />{fieldError("inviteCode")}</label>}
      {failure?.field === "form" && <p className="notice error" role="alert">{error}</p>}
      <button className="primary" type="submit" disabled={busy}>{busy ? t("v3.auth.working") : title}</button>
    </form>}
    <div className="auth-links">
      {register || reset ? <Link to="/login">{t("v3.auth.back")}</Link> : <>
        {registration && <Link to="/register">{t("v3.auth.registerLink")}</Link>}
        <Link to="/reset-password">{t("v3.auth.resetLink")}</Link>
      </>}
    </div>
  </section>;
}
