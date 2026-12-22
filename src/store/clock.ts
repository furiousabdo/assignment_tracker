// The current minute and day, so anything that depends on the time stays right
// while the app is left open: overnight, or after a phone wakes up.

import { create } from "zustand";
import { todayKey } from "@/lib/utils";

const read = () => ({ minute: Math.floor(Date.now() / 60_000), day: todayKey() });

export const useClock = create<{ minute: number; day: string }>(read);

function tick() {
  const now = read();
  if (now.minute !== useClock.getState().minute) useClock.setState(now);
}

export function startClock() {
  tick();
  const id = setInterval(tick, 5_000);
  // Timers stop while a phone or laptop sleeps.
  const back = () => document.visibilityState === "visible" && tick();
  document.addEventListener("visibilitychange", back);
  window.addEventListener("focus", tick);
  return () => {
    clearInterval(id);
    document.removeEventListener("visibilitychange", back);
    window.removeEventListener("focus", tick);
  };
}
