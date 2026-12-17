import type { ReactNode } from "react";
import * as Popover from "@radix-ui/react-popover";
import { CircleHelp } from "lucide-react";
import { useTranslation } from "react-i18next";
import { label as uiLabel } from "@/i18n/ui";

function defaultLabel(language?: string) {
  void language;
  return uiLabel("查看详细说明", "Show details");
}

export function HelpButton({ label, children, className = "" }: {
  label?: string;
  children: ReactNode;
  className?: string;
}) {
  const { i18n } = useTranslation();
  const ariaLabel = label ?? defaultLabel(i18n.language);
  const dir = i18n.dir() === "rtl" ? "rtl" : "ltr";
  return <Popover.Root>
    <Popover.Trigger asChild>
      <button type="button" className={`help-hint-trigger ${className}`.trim()} aria-label={ariaLabel}>
        <CircleHelp className="directional" size={16} aria-hidden="true" />
      </button>
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content dir={dir} className="help-hint-content" side="bottom" align="start" sideOffset={6} collisionPadding={12}>
        <div className="help-hint-detail">{children}</div>
        <Popover.Arrow className="help-hint-arrow" width={12} height={6} />
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>;
}

export function HelpHint({ summary, children, label, className = "" }: {
  summary: ReactNode;
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  return <span className={`help-hint ${className}`.trim()}>
    <HelpButton label={label}>
      <p className="help-hint-lead">{summary}</p>
      {children}
    </HelpButton>
  </span>;
}
