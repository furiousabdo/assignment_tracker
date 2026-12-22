// Phone layout. The desktop window can't get smaller than 940 x 640, so none of
// this applies to the desktop app. The same query is the `phone:` variant in
// src/styles/index.css: change both together.

import { useSyncExternalStore } from "react";

const QUERY = "(max-width: 767px), ((max-height: 500px) and (pointer: coarse))";
const media = () => window.matchMedia(QUERY);

export const isPhone = () => media().matches;

export function usePhone() {
  return useSyncExternalStore((fn) => {
    const m = media();
    m.addEventListener("change", fn);
    return () => m.removeEventListener("change", fn);
  }, isPhone);
}

/**
 * Publishes the visible height and the on-screen keyboard's height as CSS
 * variables. iOS draws the keyboard over the page instead of resizing it, so
 * panels anchored to the bottom need to know how far to move up.
 */
export function trackViewport() {
  const v = window.visualViewport;
  if (!v) return;
  const set = () => {
    const root = document.documentElement.style;
    // Pinch zoom also shrinks the visual viewport. That isn't a keyboard.
    const zoomed = v.scale > 1.01;
    root.setProperty("--vvh", `${zoomed ? window.innerHeight : v.height}px`);
    root.setProperty("--kb", `${zoomed ? 0 : Math.max(0, window.innerHeight - v.height - v.offsetTop)}px`);
  };
  set();
  v.addEventListener("resize", set);
  v.addEventListener("scroll", set);
}
