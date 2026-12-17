import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowLeftRight, Check, ChevronDown, Search } from "lucide-react";
import { Popover } from "radix-ui";
import { useTranslation } from "react-i18next";
import { chineseWritingCodes, LANGUAGES, sortLanguageOptions, translationLanguages } from "@/constants/languages";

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

const normalize = (value: string) => value.normalize("NFKD").replace(/\p{Mark}/gu, "")
  .replace(/[\s_-]+/gu, " ").trim().toLowerCase();
const noRecent: string[] = [];
const shortcuts = { source: ["auto", "en", "zh-CN"], target: ["en", "zh-CN", "es"] };
const availableCodes = new Set(translationLanguages.map(language => language.code));

function searchRank(terms: string[], query: string) {
  if (terms.includes(query)) return 0;
  if (terms.some(value => value.startsWith(query))) return 1;
  return terms.some(value => value.includes(query)) ? 2 : -1;
}

export default function LanguagePairPicker({ source, target, onSourceChange, onTargetChange, recentSource = noRecent, recentTarget = noRecent, disabled, quick, swap }: Props) {
  const { t, i18n } = useTranslation();
  const dir = i18n.dir() === "rtl" ? "rtl" : "ltr";
  const id = useId();
  const bar = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const triggerSide = useRef<Side>(null);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(true);
  const previous = useRef({ source, target });
  const [side, setSide] = useState<Side | null>(null);
  const [keyword, setKeyword] = useState("");
  const open = side !== null && !disabled;
  const query = normalize(keyword);
  const text = (key: string) => t(`v3.languagePicker.${key}`);
  const languageNames = useMemo(() => sortLanguageOptions(LANGUAGES.map(language => {
    const label = t(language.i18nKey, { defaultValue: language.nativeName });
    return { code: language.code, label,
      terms: [label, language.nativeName, language.code, language.promptName, ...language.searchTerms].map(normalize) };
  }), i18n.language), [t, i18n.language]);
  const automatic = { code: "auto", label: text("detect"), terms: [text("detect"), "auto", "自动检测", "detect language"].map(normalize) };
  const labelFor = (code: string) => code === "auto" ? automatic.label : languageNames.find(language => language.code === code)?.label ?? code;
  const selected = side === "source" ? source : target;
  const selectable = languageNames.filter(language => availableCodes.has(language.code));
  const available = side === "source" ? [automatic, ...selectable] : selectable;
  const recentCodes = side === "source" ? recentSource : recentTarget;
  const recent = query ? [] : [...new Set(recentCodes)]
    .filter(code => !chineseWritingCodes.includes(code))
    .map(code => selectable.find(language => language.code === code)).filter(language => language !== undefined);
  const filtered = query ? available.map(language => ({ language, rank: searchRank(language.terms, query) }))
    .filter(result => result.rank >= 0).sort((a, b) => a.rank - b.rank).map(result => result.language)
    : available.filter(language => !recent.includes(language));
  const chineseStart = query ? -1 : filtered.findIndex(language => language.code === chineseWritingCodes[0]);
  const chineseEnd = chineseStart + chineseWritingCodes.length;

  useLayoutEffect(() => {
    const sides = Array.from(bar.current?.querySelectorAll<HTMLDivElement>(".language-side") ?? []);
    const changed = { source: source !== previous.current.source, target: target !== previous.current.target };
    previous.current = { source, target };

    function measure(group: HTMLDivElement, animate: boolean) {
      const button = group.querySelector<HTMLButtonElement>(".language-trigger");
      const line = group.querySelector<HTMLElement>(".language-indicator");
      if (!button || !line) return;
      const groupRect = group.getBoundingClientRect();
      const target = button.getBoundingClientRect();
      const rtl = getComputedStyle(group).direction === "rtl";
      const anchor = rtl ? groupRect.right : groupRect.left;
      const coordinate = (rect: DOMRect) => rtl ? rect.right - anchor : rect.left - anchor;
      const x = `${coordinate(target)}px`;
      const width = `${target.width}px`;
      if (!animate && group.style.getPropertyValue("--language-indicator-x") === x &&
          group.style.getPropertyValue("--language-indicator-width") === width) return;

      const from = line.getBoundingClientRect();
      for (const animation of line.getAnimations()) animation.cancel();
      group.style.setProperty("--language-indicator-x", x);
      group.style.setProperty("--language-indicator-width", width);
      if (!animate || !from.width || !target.width || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const rest = { transform: `translateX(${x}) scaleX(1)` };
      const timing = { duration: 360, easing: "cubic-bezier(.22, .65, .29, 1)" };
      if (Math.abs(from.left - target.left) < 1 && Math.abs(from.width - target.width) < 1) {
        // On narrow screens every language occupies the same button.
        line.animate([
          { transform: `translateX(${x}) scaleX(.36)` },
          rest,
        ], timing);
      } else {
        line.animate([
          { transform: `translateX(${coordinate(from)}px) scaleX(${from.width / target.width})` },
          rest,
        ], timing);
      }
    }
    const resize = new ResizeObserver(() => { for (const group of sides) measure(group, false); });
    for (const group of sides) {
      measure(group, changed[group.dataset.languageSide as Side]);
      resize.observe(group);
      for (const button of group.querySelectorAll("button")) resize.observe(button);
    }
    return () => resize.disconnect();
  }, [source, target, recentSource, recentTarget, quick, i18n.language]);

  function focusPanel() {
    if (window.matchMedia("(pointer: coarse)").matches) heading.current?.focus({ preventScroll: true });
    else input.current?.focus({ preventScroll: true });
  }

  function choose(code: string) {
    if (side === "source") onSourceChange(code);
    if (side === "target") onTargetChange(code);
    setSide(null);
  }
  function pickerAttributes(next: Side) {
    return {
      "aria-haspopup": "dialog" as const,
      "aria-expanded": open && side === next,
      "aria-controls": open && side === next ? id : undefined,
      "data-picker-side": next,
      disabled,
      onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
        trigger.current = event.currentTarget;
        triggerSide.current = next;
        restoreFocus.current = true;
        setKeyword("");
        setSide(side === next ? null : next);
        if (side && side !== next) {
          results.current?.scrollTo(0, 0);
          focusPanel();
        }
      },
    };
  }
  function languageSide(next: Side, code: string, recent: string[]) {
    const pinned = shortcuts[next];
    const extra = pinned.includes(code) ? recent.find(item => availableCodes.has(item) && !pinned.includes(item)) : code;
    const items = quick ? [...pinned, ...(extra ? [extra] : [])] : [code];
    return <div className="language-side" data-language-side={next}>
      {items.map(item => {
        const label = labelFor(item);
        if (item === code) return <button key={item} type="button" className="language-trigger"
          aria-label={`${text(next)}: ${label}`} title={label} {...pickerAttributes(next)}>
          <span>{label}</span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>;
        return <button key={item} type="button" disabled={disabled} className="language-shortcut"
          title={label} onClick={() => { setSide(null); (next === "source" ? onSourceChange : onTargetChange)(item); }}>
          {label}
        </button>;
      })}
      {quick && <button type="button" className="language-more" aria-label={text(next === "source" ? "chooseSource" : "chooseTarget")}
        {...pickerAttributes(next)}><ChevronDown size={17} aria-hidden="true" /></button>}
      <span className="language-indicator-track" aria-hidden="true">
        <span className="language-indicator" />
      </span>
    </div>;
  }
  const languageOptions = (options: typeof languageNames) => options.map(item => <button type="button" key={item.code}
    aria-pressed={selected === item.code} onClick={() => choose(item.code)}>
    <Check size={16} aria-hidden="true" />
    <span>{item.label}</span>
  </button>);

  return <Popover.Root open={open} onOpenChange={next => { if (!next) setSide(null); }}>
    <Popover.Anchor asChild>
      <div ref={bar} className="language-pair-bar" data-quick={!!quick} role="group" aria-label={text("pair")}>
        {languageSide("source", source, recentSource)}
        {swap && <button type="button" className="quiet language-swap" onClick={swap.onClick} disabled={swap.disabled || disabled}
          aria-label={text("swap")} title={text(swap.disabled ? "swapUnavailable" : "swap")}><ArrowLeftRight size={19} aria-hidden="true" /></button>}
        {languageSide("target", target, recentTarget)}
      </div>
    </Popover.Anchor>
    <Popover.Portal>
      <Popover.Content id={id} dir={dir} className="language-picker" aria-labelledby={`${id}-title`} align="start" sideOffset={0} collisionPadding={8}
        onOpenAutoFocus={event => { event.preventDefault(); focusPanel(); }}
        onCloseAutoFocus={event => {
          event.preventDefault();
          if (!restoreFocus.current) return;
          const opener = trigger.current;
          if (opener?.isConnected && opener.hasAttribute("data-picker-side")) opener.focus();
          else bar.current?.querySelector<HTMLButtonElement>(`.language-trigger[data-picker-side="${triggerSide.current}"]`)?.focus();
        }}
        onInteractOutside={event => {
          const target = event.detail.originalEvent.target;
          if (target instanceof Element && bar.current?.contains(target) && target.closest("[data-picker-side]")) event.preventDefault();
          else restoreFocus.current = false;
        }}
        onKeyDown={event => { if (event.key === "Escape") event.stopPropagation(); }}>
        <div className="language-picker-heading">
          <Popover.Close className="language-picker-close" aria-label={text("close")}><ArrowLeft className="directional" size={19} aria-hidden="true" /></Popover.Close>
          <label className="language-picker-search">
            <Search size={17} aria-hidden="true" />
            <input ref={input} type="search" aria-label={text("search")} placeholder={text("search")} value={keyword}
              onChange={event => { setKeyword(event.target.value); results.current?.scrollTo(0, 0); }}
              onKeyDown={event => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  results.current?.querySelector("button")?.focus();
                } else if (event.key === "Enter" && query && filtered[0]) {
                  event.preventDefault();
                  choose(filtered[0].code);
                }
              }} />
          </label>
          <h2 ref={heading} tabIndex={-1} id={`${id}-title`}>{text(side === "source" ? "chooseSource" : "chooseTarget")}</h2>
        </div>
        <div className="language-picker-results" ref={results} onKeyDown={event => {
          if (!(event.target instanceof HTMLButtonElement) || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
          event.preventDefault();
          const options = Array.from(event.currentTarget.querySelectorAll("button"));
          const offset = event.key === "ArrowDown" ? 1 : -1;
          const index = options.indexOf(event.target) + offset;
          (index === -1 ? input.current : options[index])?.focus();
        }}>
          {!!recent.length && <section className="language-picker-recent">
            <h3>{text("recent")}</h3>
            <div className="language-options" data-filtered="true">{languageOptions(recent)}</div>
          </section>}
          {!query && <h3 className="sr-only">{text("all")}</h3>}
          {filtered.length ? <div className="language-options" data-filtered={!!query}>
            {chineseStart < 0 ? languageOptions(filtered) : <>
              {languageOptions(filtered.slice(0, chineseStart))}
              <div className="language-options-group">{languageOptions(filtered.slice(chineseStart, chineseEnd))}</div>
              {languageOptions(filtered.slice(chineseEnd))}
            </>}
          </div> : <p role="status">{text("empty")}</p>}
        </div>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>;
}
