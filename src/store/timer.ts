// Pomodoro timer. Lives outside React so it keeps running while the user moves
// around the app. Uses wall-clock timestamps, so throttled or sleeping windows
// never drift.

import { create } from "zustand";
import { playChime } from "@/lib/audio";
import { isTauri } from "@/data/driver";
import { sendDesktopNotification } from "@/lib/native";
import { recordFocusSession, useData } from "./data";
import { toast } from "./ui";

export type Phase = "focus" | "short" | "long";
export const PHASE_LABEL: Record<Phase, string> = { focus: "Focus", short: "Short break", long: "Long break" };

interface TimerState {
  phase: Phase;
  status: "idle" | "running" | "paused";
  totalMs: number;
  remainingMs: number;
  endAt: number;
  startedAt: string | null;
  round: number; // completed focus sessions in this cycle
  taskId: string | null;
  projectId: string | null;
}

const minutesFor = (phase: Phase) => useData.getState().settings.pomodoro[phase];

export const useTimer = create<TimerState>(() => ({
  phase: "focus",
  status: "idle",
  totalMs: 25 * 60000,
  remainingMs: 25 * 60000,
  endAt: 0,
  startedAt: null,
  round: 0,
  taskId: null,
  projectId: null,
}));

const get = () => useTimer.getState();
const set = (p: Partial<TimerState>) => useTimer.setState(p);

let interval: ReturnType<typeof setInterval> | null = null;

function tick() {
  const s = get();
  if (s.status !== "running") return;
  const left = s.endAt - Date.now();
  if (left <= 0) void finish();
  else set({ remainingMs: left });
}

export function setPhase(phase: Phase) {
  const ms = minutesFor(phase) * 60000;
  set({ phase, status: "idle", totalMs: ms, remainingMs: ms, startedAt: null });
}

/** Picks up edited durations while idle. */
export function syncDurations() {
  if (get().status === "idle") setPhase(get().phase);
}

export function startTimer(link?: { taskId?: string | null; projectId?: string | null }) {
  const s = get();
  if (link) set({ taskId: link.taskId ?? null, projectId: link.projectId ?? null });
  if (s.status === "running") return;
  set({ status: "running", endAt: Date.now() + s.remainingMs, startedAt: s.startedAt ?? new Date().toISOString() });
  interval ??= setInterval(tick, 250);
}

export function pauseTimer() {
  const s = get();
  if (s.status !== "running") return;
  set({ status: "paused", remainingMs: Math.max(0, s.endAt - Date.now()) });
}

export function resetTimer() {
  setPhase(get().phase);
}

async function record(completed: boolean) {
  const s = get();
  if (s.phase !== "focus" || !s.startedAt) return null;
  const left = s.status === "running" ? Math.max(0, s.endAt - Date.now()) : s.remainingMs;
  const seconds = Math.round((s.totalMs - (completed ? 0 : left)) / 1000);
  const data = useData.getState();
  const task = data.tasks.find((t) => t.id === s.taskId);
  const project = data.projects.find((p) => p.id === (s.projectId ?? task?.projectId));
  return recordFocusSession({
    taskId: task?.id ?? null,
    projectId: project?.id ?? null,
    courseId: task?.courseId ?? project?.courseId ?? null,
    startedAt: s.startedAt,
    // A phone that was asleep notices the end late.
    endedAt: new Date(completed ? Math.min(Date.now(), s.endAt) : Date.now()).toISOString(),
    durationSeconds: seconds,
    completed,
  }).catch(() => null);
}

function advance(finishedFocus: boolean) {
  const s = get();
  const p = useData.getState().settings.pomodoro;
  if (s.phase === "focus") {
    const round = finishedFocus ? s.round + 1 : s.round;
    set({ round });
    setPhase(finishedFocus && round % Math.max(1, p.longEvery) === 0 ? "long" : "short");
    return p.autoStartBreaks;
  }
  setPhase("focus");
  return p.autoStartFocus;
}

async function finish() {
  const { phase } = get();
  const saving = record(true); // reads state synchronously, before advance()
  const auto = advance(true);
  const p = useData.getState().settings.pomodoro;
  if (p.sound) playChime();
  const title = phase === "focus" ? "Focus session complete" : "Break's over";
  const body = phase === "focus" ? "Well done. Take a moment away from the screen." : "Ready for the next session?";
  toast({ title, description: body, tone: "success" });
  if (p.notify) void sendDesktopNotification(title, body);
  if (auto) startTimer();
  await saving;
}

/** Ends the current interval early. Focus time of a minute or more is kept. */
export async function skipTimer() {
  const saving = record(false);
  advance(false);
  const saved = await saving;
  if (saved) toast({ title: "Session ended early", description: `${Math.round(saved.durationSeconds / 60)} min of focus saved.` });
}

// Phones often close a web app while the screen is locked, so the browser version
// remembers the timer and lets it run on. On a computer, closing the window means
// you stopped, so the desktop app comes back paused where it was.

const SAVED = "studie-timer";

/** Restores the timer once the data is loaded. Finishes it if its time has passed. */
export function restoreTimer() {
  const desktop = isTauri();
  let savedAt = 0;
  const stop = useTimer.subscribe((s, prev) => {
    // Ticks only change the time left, which `endAt` already implies. The desktop app notes it every few seconds.
    const due = desktop && s.status === "running" && Date.now() - savedAt > 5000;
    if (!due && s.status === prev.status && s.endAt === prev.endAt && s.phase === prev.phase && s.taskId === prev.taskId && s.projectId === prev.projectId) return;
    savedAt = Date.now();
    try {
      if (s.status === "idle") localStorage.removeItem(SAVED);
      else localStorage.setItem(SAVED, JSON.stringify(s));
    } catch {
      /* Storage is full or blocked. The timer still runs while the app is open. */
    }
  });
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED) ?? "null") as TimerState | null;
    if (saved && saved.status !== "idle" && saved.phase in PHASE_LABEL && get().status === "idle") {
      if (desktop) saved.status = "paused";
      set(saved);
      if (saved.status === "running") {
        interval ??= setInterval(tick, 250);
        tick();
      }
    }
  } catch {
    localStorage.removeItem(SAVED);
  }
  return stop;
}
