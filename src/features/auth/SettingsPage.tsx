import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useSession } from "./session";
import { api, humanError } from "@/lib/api";
import { db } from "@/db";
import type { Preferences, PublicModel } from "../../../shared/contracts";

const legacyStorage = ["poixe_translate_preferences", "poixe_translate_pinned_models"];
const uiLocales = ["", "ar", "de", "en", "es", "fr", "hi", "id", "it", "ja", "ko", "nl", "pt", "ru", "zh-CN", "zh-TW"];
export default function SettingsPage() {
  const { i18n } = useTranslation();
  const zh = i18n.language?.startsWith("zh") ?? false;
  const l = (cn: string, en: string) => zh ? cn : en;
  const { prefs, user, save, end } = useSession();
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [models, setModels] = useState<PublicModel[]>([]);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [legacy, setLegacy] = useState(false);
  const [legacyTarget, setLegacyTarget] = useState<string | undefined>();
  const [legacyPrompts, setLegacyPrompts] = useState<{ name: string; content: string }[]>([]);
  const [providers, setProviders] = useState<{ name: string; base_url: string; api_style: string; models: string }[]>([]);
  const [passwordPending, setPasswordPending] = useState(false);

  useEffect(() => {
    let active = true;
    const speech = window.speechSynthesis;
    const update = () => setVoices(speech?.getVoices() ?? []);
    const timer = window.setTimeout(update, 0);
    speech?.addEventListener("voiceschanged", update);
    const request = new AbortController();
    api<{ models: PublicModel[] }>("/models", { signal: request.signal }).then(data => setModels(data.models)).catch(() => {});
    indexedDB.databases?.().then(rows => {
      if (active) setLegacy(rows.some(row => row.name === "poixe_translate_db") || legacyStorage.some(key => !!localStorage.getItem(key)));
    }).catch(() => {});
    return () => { active = false; request.abort(); window.clearTimeout(timer); speech?.removeEventListener("voiceschanged", update); };
  }, []);

  function status(text: string, failed = false) { setMessage(text); setError(failed); }
  async function update(change: Partial<Preferences>) {
    try { await save(change); status(l("已保存", "Saved")); } catch (failure) { status(humanError(failure, zh), true); }
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordPending(true);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try { await api("/auth/change-password", { method: "POST", body: values }); end(); }
    catch (failure) { status(humanError(failure, zh), true); }
    finally { setPasswordPending(false); }
  }
  async function preview() {
    try {
      const raw = localStorage.getItem(legacyStorage[0]);
      const target = raw ? JSON.parse(raw)?.state?.targetLanguage : undefined;
      setLegacyTarget(typeof target === "string" ? target : undefined);
      const existing = await indexedDB.databases?.();
      if (existing?.some(row => row.name === "poixe_translate_db")) {
        const prompts = await db.translation_prompts.toArray();
        setLegacyPrompts(prompts.map(row => ({ name: row.name, content: row.content })));
        if (user.role === "admin") {
          const rows = await db.model_providers.toArray();
          setProviders(rows.map(({ name, base_url, api_style, models }) => ({ name, base_url, api_style, models })));
        }
      }
    } catch (failure) { status(humanError(failure, zh), true); }
  }
  function downloadLegacy() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ prompts: legacyPrompts, providers }, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "legacy-config.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="page-stack narrow">
    <h1>{l("账户设置", "Account settings")}</h1>
    <p className="muted">{user.username}</p>
    <div className="surface settings-card form-stack">
      <h2>{l("偏好", "Preferences")}</h2>
      <label>{l("界面语言", "Interface language")}<select value={prefs.uiLanguage} onChange={event => {
        if (event.target.value) void update({ uiLanguage: event.target.value });
        else { void i18n.changeLanguage(); void update({ uiLanguage: "" }); }
      }}>
        {uiLocales.map(code => <option key={code} value={code}>{code ? new Intl.DisplayNames([code], { type: "language" }).of(code) : l("浏览器默认", "Browser default")}</option>)}
      </select></label>
      <label>{l("主题", "Theme")}<select value={prefs.theme} onChange={event => void update({ theme: event.target.value as Preferences["theme"] })}>
        <option value="system">{l("跟随系统", "System")}</option><option value="light">{l("浅色", "Light")}</option><option value="dark">{l("深色", "Dark")}</option>
      </select></label>
      <label>{l("默认模型", "Preferred model")}<select value={prefs.modelId} onChange={event => void update({ modelId: event.target.value })}>
        <option value="">{l("站点默认", "Site default")}</option>
        {models.map(model => <option key={model.id} value={model.id}>{model.displayName}</option>)}
      </select></label>
      {models.length > 0 && <fieldset><legend>{l("常用模型", "Pinned models")}</legend>
        {models.map(model => <label className="check" key={model.id}><input type="checkbox" checked={prefs.pinned.includes(model.id)}
          onChange={event => void update({ pinned: event.target.checked ? [...prefs.pinned, model.id] : prefs.pinned.filter(id => id !== model.id) })} />{model.displayName}</label>)}
      </fieldset>}
      <label className="check"><input type="checkbox" checked={prefs.autoTranslate} onChange={event => void update({ autoTranslate: event.target.checked })} />
        {l("自动翻译（计入额度）", "Automatic translation (uses quota)")}</label>
      <label className="check"><input type="checkbox" checked={prefs.historyEnabled} onChange={event => {
        if (!event.target.checked || window.confirm(l("将完成的原文和译文保存到此账号的历史？", "Save completed source texts and translations to this account?"))) {
          void update({ historyEnabled: event.target.checked });
        }
      }} />{l("保存云端历史", "Save cloud history")}</label>
      <label>{l("发音速度", "Speech speed")}<select value={prefs.speechRate} onChange={event => void update({ speechRate: Number(event.target.value) })}>
        {[0.5, 0.75, 1, 1.25, 1.5, 2].map(speed => <option key={speed}>{speed}</option>)}
      </select></label>
      <label>{l("首选语音", "Preferred voice")}<select value={prefs.speechVoice} onChange={event => void update({ speechVoice: event.target.value })}>
        <option value="">{l("按语言自动选择", "Choose by language")}</option>
        {voices.map(voice => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} · {voice.lang}</option>)}
      </select></label>
      <p className="muted">{l("浏览器的语音服务可能使用网络。", "Your browser’s speech service may use the network.")}</p>
    </div>
    <form className="surface settings-card form-stack" onSubmit={changePassword}>
      <h2>{l("修改密码", "Change password")}</h2>
      <label>{l("当前密码", "Current password")}<input name="currentPassword" type="password" autoComplete="current-password" required maxLength={128} /></label>
      <label>{l("新密码", "New password")}<input name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} /></label>
      <label>{l("确认新密码", "Confirm new password")}<input name="confirmPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={128} /></label>
      <button className="primary" type="submit" disabled={passwordPending}>{l("修改密码并退出", "Change password and sign out")}</button>
    </form>
    {legacy && <div className="surface settings-card form-stack">
      <h2>{l("旧版浏览器数据", "Legacy browser data")}</h2>
      <p>{l("旧版密钥可能仍在浏览器中，建议在旧服务商轮换。预览仅在本机读取。", "Old keys may still be on this device. Rotate them at the provider. Preview reads local data.")}</p>
      <div className="control-row">
        <button onClick={() => void preview()}>{l("预览可迁移设置", "Preview migration")}</button>
        {legacyTarget && <button onClick={() => {
          if (window.confirm(l("将旧目标语应用到账号 ", "Apply the old target language to ") + user.username + "?")) void update({ targetLanguage: legacyTarget });
        }}>{l("应用目标语", "Apply target language")} · {legacyTarget}</button>}
        {(legacyPrompts.length > 0 || providers.length > 0) && <button onClick={downloadLegacy}>{l("下载配置预览（无密钥）", "Download configuration preview without keys")}</button>}
        <button onClick={() => {
          if (!window.confirm(l("永久删除此浏览器中的旧版数据库和偏好？", "Permanently delete the old database and preferences in this browser?"))) return;
          db.delete().then(() => { legacyStorage.forEach(key => localStorage.removeItem(key)); setLegacy(false); })
            .catch(failure => status(humanError(failure, zh), true));
        }}>{l("删除旧版数据", "Delete legacy data")}</button>
      </div>
      {legacyPrompts.map((item, index) => <details key={index}>
        <summary>{item.name}</summary>
        <p className="legacy-prompt">{item.content}</p>
        <button onClick={() => {
          if (!window.confirm(l("将提示词导入此账号的私人 Action？", "Import this prompt as a private action for ") + user.username + "?")) return;
          void api("/actions", { method: "POST", body: { name: item.name.slice(0, 100), instruction: item.content.slice(0, 4000),
            format: "text", modelId: null, order: 0, pinned: false } })
            .then(() => status(l("已导入", "Imported"))).catch(failure => status(humanError(failure, zh), true));
        }}>{l("导入为私人 Action", "Import as private action")}</button>
      </details>)}
      {providers.map((item, index) => <details key={index}>
        <summary>{item.name}</summary><p>{item.api_style} · {item.base_url}</p><p>{item.models}</p>
        <button onClick={() => {
          if (!window.confirm(l("导入禁用状态的供应商配置？请在后台重新配置密钥和模型。", "Import this provider as disabled? Configure its key and models in Admin."))) return;
          void api("/admin/providers", { method: "POST", body: { name: item.name, protocol: item.api_style,
            baseUrl: item.base_url, enabled: false, timeoutMs: 180_000 } })
            .then(() => status(l("供应商配置已导入", "Provider imported"))).catch(failure => status(humanError(failure, zh), true));
        }}>{l("导入供应商基础配置", "Import provider configuration")}</button>
      </details>)}
    </div>}
    {message && <p className={error ? "notice error" : "notice"} role="status">{message}</p>}
  </section>;
}
