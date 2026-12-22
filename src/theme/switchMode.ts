import { flushSync } from "react-dom";
import { restyle } from "@/store/data";
import type { Settings } from "@/lib/types";

const matches = (query: string) => window.matchMedia?.(query).matches ?? false;

/**
 * Changes between light and dark. The new look spreads out in a circle from
 * `from`, the control that was pressed, or from the middle of the window when
 * that control is no longer on screen.
 */
export function switchMode(mode: Settings["mode"], from?: Element | null) {
  const apply = () => void restyle({ mode });
  const root = document.documentElement;
  const next = mode === "system" ? (matches("(prefers-color-scheme: dark)") ? "dark" : "light") : mode;
  if (next === root.dataset.mode || !document.startViewTransition || matches("(prefers-reduced-motion: reduce)")) return apply();

  const box = from?.getBoundingClientRect();
  const x = box?.width ? box.left + box.width / 2 : innerWidth / 2;
  const y = box?.width ? box.top + box.height / 2 : innerHeight / 2;
  root.style.setProperty("--reveal-x", `${x}px`);
  root.style.setProperty("--reveal-y", `${y}px`);
  root.style.setProperty("--reveal-r", `${Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)))}px`);
  root.dataset.reveal = "";

  const reveal = document.startViewTransition(() => flushSync(apply));
  current = reveal;
  // Pressing again part way through, or hiding the window, skips the rest.
  reveal.ready.catch(() => {});
  void reveal.finished.finally(() => {
    if (current === reveal) delete root.dataset.reveal;
  });
}

let current: ViewTransition | null = null;
