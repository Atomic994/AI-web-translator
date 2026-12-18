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
  onChange,
  test,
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
  onChange?: () => void;
  test?: { label: string; busyLabel: string; busy?: boolean; onTest: (form: HTMLFormElement) => void };
  children: ReactNode;
}) {
  return <form
    className={cn("settings-editor", embedded ? "settings-editor-inset" : "surface settings-card")}
    aria-labelledby={titleId}
    aria-busy={busy || Boolean(test?.busy)}
    onSubmit={onSubmit}
    onChange={onChange}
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
      {test && <button type="button" disabled={busy || test.busy} onClick={event => {
        const form = event.currentTarget.form;
        if (form) test.onTest(form);
      }}>{test.busy ? test.busyLabel : test.label}</button>}
      <button type="button" onClick={onCancel} disabled={busy || Boolean(test?.busy)}>{cancelLabel}</button>
      <button type="submit" className="primary" disabled={busy || Boolean(test?.busy)}>
        {busy ? (savingLabel ?? saveLabel) : saveLabel}
      </button>
    </footer>
  </form>;
}
