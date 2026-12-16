import type { FormEvent, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export default function SettingsEditor({
  titleId,
  title,
  description,
  icon: Icon,
  embedded = false,
  busy = false,
  saveLabel,
  savingLabel,
  cancelLabel,
  onCancel,
  onSubmit,
  children,
}: {
  titleId: string;
  title: string;
  description?: string;
  icon: LucideIcon;
  embedded?: boolean;
  busy?: boolean;
  saveLabel: string;
  savingLabel?: string;
  cancelLabel: string;
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
}) {
  return <form
    className={cn("settings-editor", embedded ? "settings-editor-inset" : "surface settings-card")}
    aria-labelledby={titleId}
    aria-busy={busy}
    onSubmit={onSubmit}
  >
    <header className="settings-editor-head">
      <span className="settings-editor-icon" aria-hidden="true"><Icon size={18} /></span>
      <div className="settings-editor-heading">
        <h3 id={titleId}>{title}</h3>
        {description && <p>{description}</p>}
      </div>
    </header>
    <div className="settings-editor-body">{children}</div>
    <footer className="settings-editor-actions">
      <button type="button" onClick={onCancel}>{cancelLabel}</button>
      <button type="submit" className="primary" disabled={busy}>
        {busy ? (savingLabel ?? saveLabel) : saveLabel}
      </button>
    </footer>
  </form>;
}
