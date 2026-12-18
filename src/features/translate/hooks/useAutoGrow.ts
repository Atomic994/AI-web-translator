import { useCallback, useLayoutEffect, useRef } from "react";

export function useAutoGrow(value: string, active = true) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const resize = useCallback(() => {
    const input = ref.current;
    if (!input) return;
    const flex = input.style.flex;
    input.style.flex = "0 0 auto";
    input.style.height = "auto";
    const style = window.getComputedStyle(input);
    const border = (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0);
    const maxHeight = style.maxHeight === "none" ? Number.POSITIVE_INFINITY : parseFloat(style.maxHeight);
    const content = input.scrollHeight + border;
    const height = Number.isFinite(maxHeight) ? Math.min(content, maxHeight) : content;
    input.style.flex = flex;
    input.style.height = `${height}px`;
    input.style.overflowY = content > height + 1 ? "auto" : "hidden";
  }, []);

  useLayoutEffect(() => {
    if (active) resize();
  }, [active, resize, value]);

  useLayoutEffect(() => {
    const input = ref.current;
    if (!active || !input) return;
    resize();
    let width = input.clientWidth;
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
      if (input.clientWidth === width) return;
      width = input.clientWidth;
      resize();
    });
    observer?.observe(input);
    const relayout = () => {
      if (ref.current === input) resize();
    };
    window.addEventListener("resize", relayout);
    void document.fonts?.ready.then(relayout);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", relayout);
    };
  }, [active, resize]);

  return ref;
}
