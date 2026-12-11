import { Languages } from "lucide-react";
import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import LanguageSelector from "@/components/common/LanguageSelector";
import ThemeSelector from "@/components/common/ThemeSelector";
import type { PublicSite } from "../../../shared/loginBackground";
import { brand, siteTitle } from "../../../shared/brand";
import LoginBackdrop from "./LoginBackdrop";

export default function AuthShell({ site, loadImage, children }: { site?: PublicSite; loadImage?: boolean; children?: ReactNode }) {
  const { i18n } = useTranslation();
  return <main className="auth-shell main-content">
    <LoginBackdrop photo={site?.loginPhoto} loadImage={loadImage} />
    <div className="auth-body">
      <div className="auth-options"><LanguageSelector /><ThemeSelector /></div>
      <div className="auth-content">
        <Link to="/" className="wordmark auth-brand">
          <span className="auth-brand-icon"><Languages size={23} aria-hidden="true" /></span>
          <span>{siteTitle(site?.name, i18n.language)}</span>
        </Link>
        <p className="muted auth-subtitle">{i18n.language?.startsWith("zh") ? brand.chineseSubtitle : brand.englishSubtitle}</p>
        {children}
      </div>
    </div>
  </main>;
}
