// Makes the phone's back button or swipe close the open panel, then step back
// through the screens, instead of leaving the app. Browser only.
//
// The browser history holds one entry per step that can be undone: every open
// panel (see useBackLayer) and every earlier screen in the UI store.

import { useEffect } from "react";
import { useUI } from "@/store/ui";

let layers = 0;
let depth = 0;
let rewinding: ReturnType<typeof setTimeout> | null = null;
let pending: ReturnType<typeof setTimeout> | null = null;
let installed = false;

const wanted = () => layers + useUI.getState().history.length;

function sync() {
  if (rewinding) return;
  const want = wanted();
  while (depth < want) history.pushState({ studie: ++depth }, "");
  if (depth > want) {
    rewinding = setTimeout(() => (rewinding = null), 600); // in case no popstate arrives
    history.go(want - depth);
  }
}

/** Waits a moment so that closing a panel and opening a screen count as one step. */
function schedule() {
  if (!installed) return;
  if (pending) clearTimeout(pending);
  pending = setTimeout(sync, 60);
}

function onPop(e: PopStateEvent) {
  const at = Number((e.state as { studie?: number } | null)?.studie ?? 0);
  const byUser = !rewinding;
  if (rewinding) clearTimeout(rewinding);
  rewinding = null;
  const back = at < depth;
  depth = at;
  if (byUser && back) {
    // Escape already closes the topmost menu, panel or dialog, in the right order.
    if (layers || document.querySelector("[data-radix-popper-content-wrapper]")) {
      (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    } else useUI.getState().back();
  }
  schedule();
}

export function installBackButton() {
  if (installed) return;
  installed = true;
  history.replaceState({ studie: 0 }, "");
  window.addEventListener("popstate", onPop);
  useUI.subscribe((s, prev) => s.history !== prev.history && schedule());
}

/** Call from anything that covers the screen and closes with Escape, while it is open. */
export function useBackLayer() {
  useEffect(() => {
    layers++;
    schedule();
    return () => {
      layers--;
      schedule();
    };
  }, []);
}

export function BackLayer() {
  useBackLayer();
  return null;
}
