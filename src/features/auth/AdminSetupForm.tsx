import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, humanError } from "@/lib/api";
import { isChineseUi } from "@/i18n/ui";
import type { Identity } from "../../../shared/contracts";

export default function AdminSetupForm({ user, onComplete, onSignOut }: {
  user: Identity;
  onComplete: (signInAgain: boolean) => void;
  onSignOut: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const required = user.adminSetup === "password";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const name = form.get("username");
    const password = form.get("password");
    const confirmPassword = form.get("confirmPassword");
    if (password !== confirmPassword) {
      setError(t("v3.errors.password_mismatch"));
      return;
    }
    setError("");
    setBusy(true);
    try {
      const { signInAgain } = await api<{ signInAgain: boolean }>("/auth/admin-setup", {
        method: "POST", body: { username: name, ...(password ? { password, confirmPassword } : {}) },
      });
      onComplete(signInAgain);
    } catch (failure) {
      setError(humanError(failure, isChineseUi(i18n.language)));
    } finally {
      setBusy(false);
    }
  }

  return <section className="auth-form" aria-labelledby="admin-setup-title">
    <h1 id="admin-setup-title">{t("v3.adminSetup.title")}</h1>
    <p className="muted">{t(`v3.adminSetup.${required ? "required" : "optional"}`)}</p>
    <form className="form-stack" onSubmit={submit} aria-busy={busy}>
      <label>{t("v3.auth.username")}<input name="username" defaultValue={user.username} required minLength={3} maxLength={32}
        pattern={"[A-Za-z0-9_.\\-]{3,32}"} autoComplete="username" /></label>
      <label>{t("v3.adminSetup.password")}<input name="password" type="password" required={required}
        minLength={12} maxLength={128} autoComplete="new-password" /></label>
      <label>{t("v3.auth.confirm")}<input name="confirmPassword" type="password" required={required}
        minLength={12} maxLength={128} autoComplete="new-password" /></label>
      {error && <p className="notice error" role="alert">{error}</p>}
      <button className="primary" type="submit" disabled={busy}>{t(busy ? "v3.auth.working" : "v3.adminSetup.submit")}</button>
      <button className="quiet" type="button" disabled={busy} onClick={onSignOut}>{t("v3.navigation.signOut")}</button>
    </form>
  </section>;
}
