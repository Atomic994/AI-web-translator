import { useId, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Check, ChevronDown, Search, X } from "lucide-react";
import { Popover } from "radix-ui";
import { useTranslation } from "react-i18next";
import { LANGUAGES } from "@/constants/languages";

type Side = "source" | "target";
interface Props {
  source: string;
  target: string;
  onSourceChange: (code: string) => void;
  onTargetChange: (code: string) => void;
  recentSource?: string[];
  recentTarget?: string[];
  disabled?: boolean;
  quick?: boolean;
  swap?: { onClick: () => void; disabled?: boolean };
}

const normalize = (value: string) => value.normalize("NFKD").replace(/\p{Mark}/gu, "").toLowerCase();

export default function LanguagePairPicker({ source, target, onSourceChange, onTargetChange, recentSource = [], recentTarget = [], disabled, quick, swap }: Props) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const bar = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(true);
  const [side, setSide] = useState<Side | null>(null);
  const [keyword, setKeyword] = useState("");
  const open = side !== null && !disabled;
  const query = normalize(keyword.trim());
  const text = (key: string) => t(`v3.languagePicker.${key}`);
  const languageNames = useMemo(() => LANGUAGES.map(language => ({
    code: language.code,
    label: t(language.i18nKey, { defaultValue: language.nativeName }),
    aliases: [language.nativeName, language.code, language.promptName, ...language.searchTerms],
  })).sort((a, b) => a.label.localeCompare(b.label, i18n.language)), [t, i18n.language]);
  const automatic = { code: "auto", label: text("detect"), aliases: ["auto", "自动检测", "detect language"] };
  const selected = side === "source" ? source : target;
  const recentCodes = [...new Set(side === "source" ? recentSource : recentTarget)].slice(0, 3);
  const recent = query ? [] : recentCodes.flatMap(code => {
    const item = languageNames.find(language => language.code === code);
    return item ? [item] : [];
  });
  const available = side === "source" ? [automatic, ...languageNames] : languageNames;
  const filtered = available.filter(language => query
    ? [language.label, ...language.aliases].some(value => normalize(value).includes(query))
    : !recent.some(item => item.code === language.code));

  function focusPanel() {
    if (window.matchMedia("(pointer: coarse)").matches) heading.current?.focus({ preventScroll: true });
    else input.current?.focus({ preventScroll: true });
  }

  function choose(code: string) {
    if (side === "source") onSourceChange(code);
    if (side === "target") onTargetChange(code);
    setSide(null);
  }
  function pickerButton(next: Side, code: string) {
    const label = code === "auto" ? automatic.label : languageNames.find(language => language.code === code)?.label ?? code;
    return <button type="button" className="language-trigger" aria-label={`${text(next)}: ${label}`}
      aria-haspopup="dialog" aria-expanded={open && side === next} aria-controls={open && side === next ? id : undefined}
      data-picker-side={next} disabled={disabled} onClick={event => {
        trigger.current = event.currentTarget;
        restoreFocus.current = true;
        setKeyword("");
        setSide(side === next ? null : next);
        if (side && side !== next) {
          results.current?.scrollTo(0, 0);
          focusPanel();
        }
      }}>
      <span><small>{text(next)}</small><strong>{label}</strong></span>
      <ChevronDown size={17} aria-hidden="true" />
    </button>;
  }
  function languageSide(next: Side, code: string, recent: string[]) {
    const shortcuts = [...new Set([...(next === "source" ? ["auto"] : []), ...recent, "en", "zh-CN"])]
      .filter(item => item !== code).slice(0, 2);
    return <div className="language-side">
      {pickerButton(next, code)}
      {quick && <div className="language-shortcuts">
        {shortcuts.map(item => <button key={item} type="button" disabled={disabled} className="quiet"
          onClick={() => { setSide(null); (next === "source" ? onSourceChange : onTargetChange)(item); }}>
          {item === "auto" ? automatic.label : languageNames.find(language => language.code === item)?.label}
        </button>)}
      </div>}
    </div>;
  }
  const languageOptions = (options: typeof languageNames) => options.map(item => <button type="button" key={item.code}
    aria-pressed={selected === item.code} onClick={() => choose(item.code)}>
    <Check size={16} aria-hidden="true" />
    <span>{item.label}</span>
  </button>);

  return <Popover.Root open={open} onOpenChange={next => { if (!next) setSide(null); }}>
    <Popover.Anchor asChild>
      <div ref={bar} className="language-pair-bar" role="group" aria-label={text("pair")}>
        {languageSide("source", source, recentSource)}
        {swap && <button type="button" className="quiet language-swap" onClick={swap.onClick} disabled={swap.disabled || disabled}
          aria-label={text("swap")} title={text(swap.disabled ? "swapUnavailable" : "swap")}><ArrowLeftRight size={19} aria-hidden="true" /></button>}
        {languageSide("target", target, recentTarget)}
      </div>
    </Popover.Anchor>
    <Popover.Portal>
      <Popover.Content id={id} className="language-picker" aria-labelledby={`${id}-title`} align="start" sideOffset={6} collisionPadding={10}
        onOpenAutoFocus={event => { event.preventDefault(); focusPanel(); }}
        onCloseAutoFocus={event => { event.preventDefault(); if (restoreFocus.current) trigger.current?.focus(); }}
        onInteractOutside={event => {
          const target = event.detail.originalEvent.target;
          if (target instanceof Element && bar.current?.contains(target) && target.closest("[data-picker-side]")) event.preventDefault();
          else restoreFocus.current = false;
        }}
        onKeyDown={event => { if (event.key === "Escape") event.stopPropagation(); }}>
        <div className="language-picker-heading">
          <h2 ref={heading} tabIndex={-1} id={`${id}-title`}>{text(side === "source" ? "chooseSource" : "chooseTarget")}</h2>
          <Popover.Close className="language-picker-close" aria-label={text("close")}><X size={19} aria-hidden="true" /></Popover.Close>
        </div>
        <div className="language-picker-search">
          <Search size={18} aria-hidden="true" />
          <input ref={input} type="search" aria-label={text("search")} placeholder={text("search")} value={keyword}
            onChange={event => { setKeyword(event.target.value); results.current?.scrollTo(0, 0); }}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "ArrowDown") {
                event.preventDefault();
                results.current?.querySelector("button")?.focus();
              } else if (event.key === "Enter" && query && filtered[0]) {
                event.preventDefault();
                choose(filtered[0].code);
              }
            }} />
        </div>
        <div className="language-picker-results" ref={results}>
          {!!recent.length && <section>
            <h3>{text("recent")}</h3>
            <div className="language-options">{languageOptions(recent)}</div>
          </section>}
          {!query && <h3>{text("all")}</h3>}
          {filtered.length ? <div className="language-options">{languageOptions(filtered)}</div> : <p role="status">{text("empty")}</p>}
        </div>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>;
}
