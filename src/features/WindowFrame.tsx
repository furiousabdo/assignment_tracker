// Window buttons for the frameless Windows build. macOS keeps its native title
// bar, and the browser preview has none, so this renders nothing there.
//
// `--controls-w` tells the rest of the interface how much room the buttons take
// in the top right corner. It is 0 whenever they are hidden.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Window } from "@tauri-apps/api/window";
import { isTauri } from "@/data/driver";
import { cn } from "@/lib/utils";
import { useResolvedTheme } from "@/theme/useTheme";

const GLYPHS = {
  minimize: "M2 6.5h8",
  maximize: "M3.5 2.5h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1Z",
  restore: "M4.5 3.5v-.3a1 1 0 0 1 1-1h3.3a1 1 0 0 1 1 1v3.3a1 1 0 0 1-1 1h-.3M3.2 4.5h3.3a1 1 0 0 1 1 1v3.3a1 1 0 0 1-1 1H3.2a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1Z",
  close: "m2.7 2.7 6.6 6.6m0-6.6-6.6 6.6",
};

function ControlButton({ glyph, label, danger, onClick }: { glyph: keyof typeof GLYPHS; label: string; danger?: boolean; onClick: () => void }) {
  // The button reaches the window's edge so it is easy to hit; only the inner
  // square lights up. Like native window buttons, it is not a tab stop.
  return (
    <button type="button" tabIndex={-1} aria-label={label} title={label} onClick={onClick} className="group flex h-full flex-1 cursor-default items-center justify-center">
      <span className={cn("flex size-8 items-center justify-center rounded-md transition-colors duration-100", danger ? "group-hover:bg-danger group-hover:text-card" : "group-hover:bg-hover group-hover:text-fg")}>
        <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={GLYPHS[glyph]} />
        </svg>
      </span>
    </button>
  );
}

export function WindowFrame() {
  const [win, setWin] = useState<Window | null>(null);
  const [maximized, setMaximized] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [focused, setFocused] = useState(true);
  const { bg, border } = useResolvedTheme().palette;

  useEffect(() => {
    if (!isTauri()) return;
    let live = true;
    const stop: (() => void)[] = [];
    const keep = (off: () => void) => (live ? void stop.push(off) : off());
    void (async () => {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const w = getCurrentWindow();
      if (await w.isDecorated()) return;
      const sync = async () => {
        const [max, full] = await Promise.all([w.isMaximized(), w.isFullscreen()]);
        if (!live) return;
        setMaximized(max);
        setFullscreen(full);
      };
      await sync();
      if (!live) return;
      setWin(w);
      keep(await w.onResized(() => void sync()));
      keep(await w.onFocusChanged((e) => setFocused(e.payload)));
    })().catch((e) => console.error("[studie] window frame failed", e));
    return () => {
      live = false;
      stop.forEach((off) => off());
    };
  }, []);

  const visible = !!win && !fullscreen;

  useEffect(() => {
    document.documentElement.style.setProperty("--controls-w", visible ? "8.1rem" : "0px");
  }, [visible]);

  // The thin outline Windows draws, and the colour behind the page while resizing.
  useEffect(() => {
    if (!win) return;
    void win.setBackgroundColor(bg).catch(() => {});
    void import("@tauri-apps/api/core").then(({ invoke }) => invoke("set_window_border", { color: border })).catch(() => {});
  }, [win, bg, border]);

  if (!win || !visible) return null;
  return createPortal(
    <>
      <div className="window-drag" data-tauri-drag-region data-window-frame />
      <div data-window-frame className={cn("pointer-events-auto fixed top-0 right-0 z-[60] flex h-[4.2rem] w-(--controls-w) pr-1.5 text-muted transition-opacity", !focused && "opacity-50")}>
        <ControlButton glyph="minimize" label="Minimize" onClick={() => void win.minimize()} />
        <ControlButton glyph={maximized ? "restore" : "maximize"} label={maximized ? "Restore" : "Maximize"} onClick={() => void win.toggleMaximize()} />
        <ControlButton glyph="close" label="Close" danger onClick={() => void win.close()} />
      </div>
    </>,
    document.body,
  );
}

/** For dialogs: using the window buttons, or moving the window, must not dismiss them. */
export function keepOpenForWindowFrame(e: { detail: { originalEvent: Event }; preventDefault: () => void }) {
  const target = e.detail.originalEvent.target;
  if (target instanceof Element && target.closest("[data-window-frame]")) e.preventDefault();
}
