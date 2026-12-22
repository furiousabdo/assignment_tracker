import { beforeEach, describe, expect, it, vi } from "vitest";

const saved = { phase: "focus", status: "running", totalMs: 1_500_000, remainingMs: 600_000, endAt: 0, startedAt: "2026-03-10T10:00:00.000Z", round: 1, taskId: null, projectId: null };

async function open(desktop: boolean, state: object) {
  vi.resetModules();
  const store = new Map([["studie-timer", JSON.stringify(state)]]);
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
  vi.stubGlobal("window", desktop ? { __TAURI_INTERNALS__: {} } : {});
  const t = await import("./timer");
  const stop = t.restoreTimer();
  return { t, store, stop };
}

describe("reopening the app during a focus session", () => {
  beforeEach(() => void vi.unstubAllGlobals());
  it("comes back paused on a computer, with the time that was left", async () => {
    const { t, stop } = await open(true, { ...saved, endAt: Date.now() - 3_600_000 });
    expect(t.useTimer.getState()).toMatchObject({ status: "paused", remainingMs: 600_000, startedAt: saved.startedAt });
    stop();
  });
  it("keeps running on a phone", async () => {
    const { t, stop } = await open(false, { ...saved, endAt: Date.now() + 300_000 });
    expect(t.useTimer.getState().status).toBe("running");
    expect(t.useTimer.getState().remainingMs).toBeLessThanOrEqual(300_000);
    stop();
    t.resetTimer();
  });
  it("notes the time left while running on a computer", async () => {
    const { t, store, stop } = await open(true, { ...saved, status: "paused" });
    t.startTimer();
    expect(JSON.parse(store.get("studie-timer")!).status).toBe("running");
    t.resetTimer();
    expect(store.has("studie-timer")).toBe(false);
    stop();
  });
});
