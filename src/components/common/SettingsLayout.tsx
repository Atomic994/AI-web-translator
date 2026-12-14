import { useEffect, useRef, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, X, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useSession } from "@/features/auth/session";

export interface SettingsItem<K extends string> { id: K; name: string; icon: LucideIcon }

export default function SettingsLayout<K extends string>({ title, icon: Icon, items, current, detail, onSelect, onBack, heading, busy, area, children }:
  { title: string; icon: LucideIcon; items: SettingsItem<K>[]; current: K; detail: boolean;
    onSelect: (id: K) => void; onBack: () => void; heading?: string; busy?: boolean; area: "personal" | "admin"; children: ReactNode }) {
  const { t } = useTranslation();
  const { user } = useSession();
  const pane = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const previous = useRef({ detail, current });
  const categoryButtons = useRef(new Map<K, HTMLButtonElement>());
  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 767px)").matches;
    const leavingDetail = mobile && !detail && previous.current.detail;
    pane.current?.scrollTo(0, 0);
    if (mobile && detail) titleRef.current?.focus({ preventScroll: true });
    else if (leavingDetail) categoryButtons.current.get(previous.current.current)?.focus();
    previous.current = { detail, current };
    if ((mobile && !detail && !leavingDetail) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const panel = leavingDetail ? sidebar.current : content.current;
    const motion = panel?.animate([{ opacity: .55, transform: "translateY(5px)" }, { opacity: 1, transform: "translateY(0)" }],
      { duration: 180, easing: "ease-out" });
    return () => motion?.cancel();
  }, [current, detail, heading]);
  return <div className="settings-layout" data-detail={detail}>
    <div>
      <header className="settings-heading">
        <button type="button" className="settings-back" onClick={onBack}><ChevronLeft className="directional" size={17} />{t("v3.settings.back")}</button>
        <Icon size={20} aria-hidden="true" /><h1>{title}</h1>
        <Link className="settings-close" to="/" aria-label={t("v3.settings.close")}><X size={21} /></Link>
      </header>
      {user.role === "admin" && <nav className="settings-area-nav" aria-label={t("v3.navigation.settings")}>
        <Link to="/settings" aria-current={area === "personal" ? "page" : undefined}>{t("v3.workbench.personal")}</Link>
        <Link to="/admin" aria-current={area === "admin" ? "page" : undefined}>{t("v3.workbench.administration")}</Link>
      </nav>}
    </div>
    <div className="settings-body">
      <nav ref={sidebar} className="settings-sidebar" aria-label={title}>
        {items.map(({ id, name, icon: ItemIcon }) => <button type="button" key={id} ref={button => {
          if (button) categoryButtons.current.set(id, button);
          else categoryButtons.current.delete(id);
        }}
          className="settings-category" aria-current={id === current ? "page" : undefined} disabled={busy}
          onClick={() => onSelect(id)}><ItemIcon size={18} aria-hidden="true" />{name}<ChevronRight className="category-arrow directional" size={16} aria-hidden="true" /></button>)}
      </nav>
      <div ref={pane} className="settings-detail">
        <div ref={content} className="settings-content">
          <h2 ref={titleRef} tabIndex={-1}>{heading ?? items.find(item => item.id === current)?.name}</h2>
          {children}
        </div>
      </div>
    </div>
  </div>;
}

export function SettingsHelp({ label, children }: { label: string; children: ReactNode }) {
  return <details className="settings-help"><summary>{label}<ChevronDown size={16} aria-hidden="true" /></summary>{children}</details>;
}
