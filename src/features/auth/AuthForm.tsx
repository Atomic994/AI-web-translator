import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, humanError } from "@/lib/api";

export default function AuthForm({ mode, registration, onAuth }: { mode: string; registration: boolean; onAuth: () => void }) {
  const { i18n } = useTranslation();
  const zh = i18n.language?.startsWith("zh") ?? false;
  const register = mode === "/register";
  const reset = mode === "/reset-password";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const nav = useNavigate();
  const title = register ? (zh ? "邀请码注册" : "Create an account") : reset ? (zh ? "重置密码" : "Reset password") : (zh ? "登录" : "Sign in");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (reset) {
        await api("/auth/reset-password", { method: "POST", body: data });
        nav("/login");
      } else {
        await api(register ? "/auth/register" : "/auth/login", { method: "POST", body: data });
        onAuth();
      }
    } catch (failure) { setError(humanError(failure, zh)); }
    finally { setBusy(false); }
  }
  return <section className="surface auth-card">
    <h1>{title}</h1>
    {register && <p className="muted">{zh ? "使用管理员发放的邀请码开通账号。" : "Use an invitation from your administrator."}</p>}
    {reset && <p className="muted">{zh ? "请输入管理员签发的重置令牌。" : "Enter the reset token issued by your administrator."}</p>}
    <form className="form-stack" onSubmit={submit}>
      {!reset && <label>{zh ? "用户名" : "Username"}<input name="username" required minLength={3} maxLength={32} pattern="[A-Za-z0-9_.\-]{3,32}" autoComplete="username" /></label>}
      {reset && <label>{zh ? "重置令牌" : "Reset token"}<input type="password" name="token" required maxLength={80} autoComplete="off" /></label>}
      <label>{zh ? "密码" : "Password"}<input type="password" name="password" required minLength={register || reset ? 12 : 1} maxLength={128} autoComplete={register || reset ? "new-password" : "current-password"} /></label>
      {(register || reset) && <label>{zh ? "确认密码" : "Confirm password"}<input type="password" name="confirmPassword" required minLength={12} maxLength={128} autoComplete="new-password" /></label>}
      {register && <label>{zh ? "邀请码" : "Invitation code"}<input type="password" name="inviteCode" required maxLength={100} autoComplete="off" /></label>}
      {error && <p className="notice error" role="alert">{error}</p>}
      <button className="primary" type="submit" disabled={busy || (register && !registration)}>{busy ? (zh ? "处理中…" : "Working…") : title}</button>
    </form>
    <div className="auth-links">
      {register || reset ? <Link to="/login">{zh ? "返回登录" : "Back to sign in"}</Link> : <>
        {registration && <Link to="/register">{zh ? "邀请码注册" : "Register with invitation"}</Link>}
        <Link to="/reset-password">{zh ? "使用重置令牌" : "Use a reset token"}</Link>
      </>}
    </div>
  </section>;
}
