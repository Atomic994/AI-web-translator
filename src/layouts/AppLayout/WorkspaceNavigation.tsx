import { BookOpen, ChevronDown, FileText, History, Image, Languages, LogOut, Menu, Settings, SplitSquareHorizontal, Star, TextCursor, UserRound, X } from "lucide-react";
import BrandMark from "@/components/common/BrandMark";
import { Dialog, DropdownMenu } from "radix-ui";
import { Link, NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { Identity } from "../../../shared/contracts";

const modes = [
  { to: "/", label: "text", icon: TextCursor },
  { to: "/image", label: "image", icon: Image },
];
const extraModes = [
  { to: "/document", label: "document", icon: FileText },
  { to: "/compare", label: "compare", icon: SplitSquareHorizontal },
];
const library = [
  { to: "/history", label: "history", icon: History },
  { to: "/favorites", label: "favorites", icon: Star },
  { to: "/vocabulary", label: "learning", icon: BookOpen },
];
const learningRoutes = ["/vocabulary", "/actions", "/glossary"];

function navigationSection(path: string) {
  if ([...modes, ...extraModes].some(mode => mode.to === path)) return "translate";
  if (library.some(item => item.to === path) || learningRoutes.includes(path)) return "library";
}

export function WorkspaceHeader({ name, user, path, onLogout }: { name: string; user: Identity; path: string; onLogout: () => void }) {
  const { t } = useTranslation();
  const section = navigationSection(path);
  return <header className="app-header">
    <div className="shell workspace-header">
      <Link to="/" className="wordmark"><BrandMark size={28} /><span>{name}</span></Link>
      <nav className="workspace-primary-nav" aria-label={t("v3.navigation.site")}>
        <Link to="/" aria-current={section === "translate" ? "true" : undefined}>
          <Languages size={18} aria-hidden="true" />{t("v3.workbench.translate")}
        </Link>
        <Link to="/history" aria-current={section === "library" ? "true" : undefined}>
          <BookOpen size={18} aria-hidden="true" />{t("v3.workbench.library")}
        </Link>
      </nav>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className="account-trigger" aria-label={t("v3.workbench.accountMenu", { username: user.username })}>
          <span className="account-avatar"><UserRound size={17} aria-hidden="true" /></span>
          <span className="account-name">{user.username}</span>
          <ChevronDown size={15} aria-hidden="true" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content className="account-menu" align="end" sideOffset={7} collisionPadding={10}>
            <DropdownMenu.Label className="account-menu-label">
              <strong>{user.username}</strong>
              {user.role === "admin" && <span>{t("v3.workbench.administrator")}</span>}
            </DropdownMenu.Label>
            <DropdownMenu.Separator className="account-menu-divider" />
            <DropdownMenu.Item asChild className="account-menu-item">
              <Link to="/settings"><Settings size={17} aria-hidden="true" />{t("v3.navigation.settings")}</Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item className="account-menu-item" onSelect={onLogout}>
              <LogOut size={17} aria-hidden="true" />{t("v3.navigation.signOut")}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  </header>;
}

export function WorkspaceSectionNav({ path }: { path: string }) {
  const { t } = useTranslation();
  const section = navigationSection(path);
  if (!section) return null;
  const translating = section === "translate";
  return <nav className={`workspace-section-nav ${section}`} aria-label={t(`v3.workbench.${translating ? "modes" : "library"}`)}>
    {translating ? modes.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end>
      <Icon size={17} aria-hidden="true" />{t(`v3.workbench.${label}`)}
    </NavLink>) : library.map(({ to, label, icon: Icon }) => <Link key={to} to={to}
      aria-current={path === to ? "page" : label === "learning" && learningRoutes.includes(path) ? "true" : undefined}>
      <Icon size={17} aria-hidden="true" />{t(`v3.navigation.${label}`)}
    </Link>)}
    {translating && <Dialog.Root>
      <Dialog.Trigger className="workspace-more"><Menu size={17} aria-hidden="true" />{t("v3.workbench.more")}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="tools-overlay" />
        <Dialog.Content className="tools-sidebar" aria-describedby={undefined}>
          <div className="photo-review-title">
            <Dialog.Title>{t("v3.workbench.more")}</Dialog.Title>
            <Dialog.Close className="language-picker-close" aria-label={t("v3.workbench.closeTools")}><X size={20} /></Dialog.Close>
          </div>
          {extraModes.map(({ to, label, icon: Icon }) => <Dialog.Close key={to} asChild>
            <NavLink to={to}><Icon size={18} aria-hidden="true" />{t(`v3.workbench.${label}`)}</NavLink>
          </Dialog.Close>)}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>}
  </nav>;
}
