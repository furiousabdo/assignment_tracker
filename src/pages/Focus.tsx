import { useEffect, useMemo, useState } from "react";
import { startOfDay } from "date-fns";
import { Maximize2, Minimize2, Pause, Play, RotateCcw, SkipForward, Trash2, Volume2, VolumeX } from "lucide-react";
import { Figure } from "@/components/charts";
import { Button, Dot, Field, IconButton, Input, PageHeader, Progress, SectionTitle, Segmented, Select, Switch } from "@/components/ui";
import { AMBIENTS, setAmbientVolume, startAmbient, stopAmbient, type Ambient } from "@/lib/audio";
import { setFullscreen } from "@/lib/native";
import { isTauri } from "@/data/driver";
import { useBackLayer } from "@/lib/back";
import { isOpen } from "@/lib/priority";
import { focusStreak, sessionsBetween, sumSeconds, weekRange } from "@/lib/stats";
import type { Settings } from "@/lib/types";
import { clamp, cn, formatMinutes, fromNow } from "@/lib/utils";
import { usePhone } from "@/lib/phone";
import { deleteFocusSession, updateSettings, useData } from "@/store/data";
import { useCourseMap } from "@/store/selectors";
import { pauseTimer, PHASE_LABEL, resetTimer, setPhase, skipTimer, startTimer, syncDurations, useTimer, type Phase } from "@/store/timer";
import { confirmAction, toast, useUI } from "@/store/ui";

const clock = (ms: number) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

/** Sixty ticks around a dial; elapsed time fills them. */
function Dial({ size }: { size: number }) {
  const t = useTimer();
  const p = 1 - t.remainingMs / t.totalMs;
  const lit = t.status === "idle" ? 0 : p * 120;
  return (
    <div role="timer" aria-label={`${PHASE_LABEL[t.phase]}, ${clock(t.remainingMs)} left`} className="relative mx-auto" style={{ width: size, height: size }}>
      <svg viewBox="0 0 400 400" className="absolute inset-0" aria-hidden>
        {Array.from({ length: 120 }, (_, i) => {
          const major = i % 10 === 0;
          const on = i < lit;
          return <line key={i} x1="200" x2="200" y1={major ? 10 : 15} y2={on || major ? 34 : 28} transform={`rotate(${i * 3} 200 200)`} stroke={on ? "var(--accent)" : "var(--border-strong)"} strokeWidth={on ? 3 : 1.6} strokeLinecap="round" className="transition-[stroke] duration-500" />;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <p className="text-[1rem] text-muted">{PHASE_LABEL[t.phase]}</p>
        <p className="font-display leading-none tabular [font-feature-settings:'lnum','tnum']" style={{ fontSize: size * 0.235 }}>{clock(t.remainingMs)}</p>
        <p className="mt-3 h-5 text-[0.85rem] text-subtle">{t.status === "paused" ? "Paused" : ""}</p>
      </div>
    </div>
  );
}

function Controls({ large }: { large?: boolean }) {
  const t = useTimer();
  return (
    <div className="flex items-center justify-center gap-3">
      <IconButton icon={RotateCcw} label="Reset. Discards this interval" className="size-11 phone:size-12" disabled={t.status === "idle"} onClick={() => void (async () => { const lost = t.phase === "focus" && t.totalMs - t.remainingMs > 5 * 60000; if (!lost || (await confirmAction({ title: "Reset this session?", description: "The time so far won't be saved. Use Skip to end early and keep it.", confirmLabel: "Reset" }))) resetTimer(); })()} />
      <Button variant="primary" size="lg" icon={t.status === "running" ? Pause : Play} className={cn("min-w-36", large && "h-13 text-[1.05rem]")} onClick={() => (t.status === "running" ? pauseTimer() : startTimer())}>{t.status === "running" ? "Pause" : t.status === "paused" ? "Resume" : "Start"}</Button>
      <IconButton icon={SkipForward} label={t.phase === "focus" ? "End early and take a break" : "Skip the break"} className="size-11 phone:size-12" onClick={() => void skipTimer()} />
    </div>
  );
}

let ambientMemory: { kind: Ambient | null; volume: number } = { kind: null, volume: 0.35 };

function AmbientControls() {
  const [kind, setKind] = useState(ambientMemory.kind);
  const [volume, setVolume] = useState(ambientMemory.volume);
  const pick = (k: Ambient) => {
    const next = kind === k ? null : k;
    if (next && !startAmbient(next, volume)) return void toast({ title: "Sound isn't available", description: "This device has no audio output STUDIÉ can use.", tone: "error" });
    if (!next) stopAmbient();
    setKind(next);
    ambientMemory = { kind: next, volume };
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {AMBIENTS.map((a) => <Button key={a.value} size="sm" aria-pressed={kind === a.value} variant={kind === a.value ? "primary" : "secondary"} onClick={() => pick(a.value)}>{a.label}</Button>)}
      </div>
      <div className="mt-3 flex items-center gap-3 text-muted">
        {kind ? <Volume2 size={16} /> : <VolumeX size={16} />}
        <input type="range" aria-label="Ambient volume" min={0} max={1} step={0.05} style={{ "--v": `${volume * 100}%` } as React.CSSProperties} value={volume} onChange={(e) => { const v = Number(e.target.value); setVolume(v); setAmbientVolume(v); ambientMemory = { kind, volume: v }; }} className="w-full" />
      </div>
    </div>
  );
}

function LinkPicker() {
  const { tasks, projects } = useData();
  const t = useTimer();
  const courses = useCourseMap();
  const value = t.taskId ? `t:${t.taskId}` : t.projectId ? `p:${t.projectId}` : null;
  const options = [
    ...tasks.filter((x) => isOpen(x) || x.id === t.taskId).sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9")).map((x) => ({ value: `t:${x.id}`, label: x.title, color: courses.get(x.courseId ?? "")?.color })),
    ...projects.filter((p) => (p.status !== "archived" && p.status !== "completed") || p.id === t.projectId).map((p) => ({ value: `p:${p.id}`, label: `Project: ${p.name}`, color: courses.get(p.courseId ?? "")?.color })),
  ];
  return <Select label="Working on" noneLabel="Nothing in particular" value={options.some((o) => o.value === value) ? value : null} options={options} onChange={(v) => useTimer.setState({ taskId: v?.startsWith("t:") ? v.slice(2) : null, projectId: v?.startsWith("p:") ? v.slice(2) : null })} />;
}

export function Focus() {
  const { focusSessions, settings, tasks, projects } = useData();
  const t = useTimer();
  const courses = useCourseMap();
  const setFocusMode = useUI((s) => s.setFocusMode);
  const focusMode = useUI((s) => s.focusMode);
  const phone = usePhone();
  const p = settings.pomodoro;
  const setP = (patch: Partial<Settings["pomodoro"]>) => void updateSettings({ pomodoro: { ...p, ...patch } }).then(syncDurations);
  const now = new Date();
  const wk = weekRange(now, settings.weekStartsOn);
  const today = focusSessions.filter((f) => new Date(f.startedAt) >= startOfDay(now));
  const week = sessionsBetween(focusSessions, wk.start, wk.end);
  const perCourse = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of focusSessions) m.set(f.courseId ?? "", (m.get(f.courseId ?? "") ?? 0) + f.durationSeconds);
    return [...m].map(([id, secs]) => ({ id, secs, c: courses.get(id) })).sort((a, b) => b.secs - a.secs);
  }, [focusSessions, courses]);
  const recent = [...focusSessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 6);
  const inCycle = t.round % Math.max(1, p.longEvery);

  useEffect(() => { syncDurations(); }, []);
  useSpace(!focusMode);

  return (
    <div>
      <PageHeader title="Focus Studio" actions={<Button icon={Maximize2} onClick={() => setFocusMode(true)}>Full screen</Button>} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <section aria-label="Timer" className="surface px-8 py-10 phone:px-4 phone:py-6">
          <div className="text-center"><Segmented<Phase> label="Interval" value={t.phase} onChange={(x) => void (async () => { if (t.status !== "idle" && !(await confirmAction({ title: "Switch interval?", description: "The current one will stop without being saved.", confirmLabel: "Switch" }))) return; setPhase(x); })()} options={[{ value: "focus", label: "Focus" }, { value: "short", label: "Short break" }, { value: "long", label: "Long break" }]} /></div>
          <div className="py-8 phone:py-6"><Dial size={phone ? Math.min(290, window.innerWidth - 88) : 330} /></div>
          <Controls />
          <p role="img" className="mt-6 flex items-center justify-center gap-2" aria-label={`${inCycle} of ${p.longEvery} sessions before a long break`}>{Array.from({ length: p.longEvery }, (_, i) => <span key={i} className={cn("size-2 rounded-full", i < inCycle ? "bg-accent" : "bg-border-strong")} />)}</p>
          <div className="mx-auto mt-7 max-w-md"><Field label="Working on"><LinkPicker /></Field></div>
        </section>
        <aside className="space-y-9">
          <section><SectionTitle>Ambient sound</SectionTitle><AmbientControls /></section>
          <section>
            <SectionTitle>Rhythm</SectionTitle>
            <div className="grid grid-cols-2 gap-3">
              {([["focus", "Focus", 180], ["short", "Short break", 60], ["long", "Long break", 90], ["longEvery", "Sessions per cycle", 8]] as const).map(([k, label, max]) => <Field key={k} label={label}><Minutes value={p[k]} max={max} onSave={(n) => setP({ [k]: n })} /></Field>)}
            </div>
            {!isTauri() && <p className="mt-2.5 text-[0.82rem] leading-relaxed text-muted">The screen stays on while you focus here. If you lock it or switch apps, the time still counts, but the chime waits until you come back.</p>}
            {t.status !== "idle" && <p className="mt-2 text-[0.78rem] text-subtle">Changes apply from the next interval.</p>}
            <div className="mt-4 space-y-3 text-[0.89rem]">
              {([["autoStartBreaks", "Start breaks automatically"], ["autoStartFocus", "Start focus automatically"], ["sound", "Chime at the end"], ["notify", isTauri() ? "Desktop notification" : "Notification at the end"]] as const).map(([k, label]) => <div key={k} className="flex items-center justify-between">{label}<Switch label={label} checked={p[k]} onChange={(v) => setP({ [k]: v })} /></div>)}
            </div>
          </section>
        </aside>
      </div>
      <div className="figures mt-11 mb-9">
        <Figure value={formatMinutes(sumSeconds(today) / 60)} label="Today" /><Figure value={formatMinutes(sumSeconds(week) / 60)} label="This week" sub={`Goal ${settings.weeklyGoalHours}h`} /><Figure value={formatMinutes(sumSeconds(focusSessions) / 60)} label="All time" /><Figure value={focusSessions.filter((f) => f.completed).length} label="Completed sessions" /><Figure value={focusStreak(focusSessions)} label="Day streak" />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-2">
        <section><SectionTitle>Time per course</SectionTitle>{perCourse.length ? <ul className="space-y-3.5">{perCourse.map((x) => <li key={x.id}><p className="mb-1.5 flex justify-between text-[0.88rem]"><span className="flex items-center gap-2"><Dot color={x.c?.color ?? "var(--subtle)"} />{x.c?.name ?? "No course"}</span><span className="text-muted tabular">{formatMinutes(x.secs / 60)}</span></p><Progress value={(x.secs / perCourse[0].secs) * 100} color={x.c?.color ?? "var(--subtle)"} label={x.c?.name ?? "No course"} /></li>)}</ul> : <p className="text-[0.89rem] text-muted">Link a session to a task or project and its course adds up here.</p>}</section>
        <section><SectionTitle>Recent sessions</SectionTitle>{recent.length ? <ul>{recent.map((f) => <li key={f.id} className="flex items-center gap-3 border-b border-border py-1.5 text-[0.89rem] last:border-0"><Dot color={courses.get(f.courseId ?? "")?.color ?? "var(--subtle)"} /><span className="min-w-0 flex-1 truncate">{tasks.find((x) => x.id === f.taskId)?.title ?? projects.find((x) => x.id === f.projectId)?.name ?? courses.get(f.courseId ?? "")?.name ?? "Open focus"}</span><span className="text-muted tabular">{formatMinutes(f.durationSeconds / 60)}</span><span className="w-24 text-right text-[0.8rem] text-subtle">{fromNow(f.startedAt)}</span><IconButton icon={Trash2} size={14} label="Delete session" onClick={() => void deleteFocusSession(f.id)} /></li>)}</ul> : <p className="text-[0.89rem] text-muted">Your first session will be listed here. Anything over a minute counts.</p>}</section>
      </div>
    </div>
  );
}

function Minutes({ value, max, onSave }: { value: number; max: number; onSave: (n: number) => void }) {
  const [v, setV] = useState(String(value));
  useEffect(() => setV(String(value)), [value]);
  const commit = () => { const n = clamp(Math.round(Number(v)) || value, 1, max); setV(String(n)); if (n !== value) onSave(n); };
  return <Input type="number" min={1} max={max} value={v} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} />;
}

function useSpace(active = true) {
  useEffect(() => {
    if (!active) return;
    const fn = (e: KeyboardEvent) => {
      if (e.key !== " " || (e.target as HTMLElement).closest?.("input, textarea, button, select, [role=dialog]:not([data-focus-mode]), [role=combobox]")) return;
      e.preventDefault();
      if (useTimer.getState().status === "running") pauseTimer(); else startTimer();
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [active]);
}

/** Full-window, distraction-free timer. */
export function FocusMode() {
  const exit = useUI((s) => s.setFocusMode);
  const t = useTimer();
  const { tasks, projects } = useData();
  const name = tasks.find((x) => x.id === t.taskId)?.title ?? projects.find((x) => x.id === t.projectId)?.name;
  useSpace();
  useBackLayer();
  useEffect(() => {
    void setFullscreen(true);
    const key = (e: KeyboardEvent) => e.key === "Escape" && !useUI.getState().confirm && exit(false);
    const fs = () => { if (!document.fullscreenElement) exit(false); };
    window.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", fs);
    return () => { window.removeEventListener("keydown", key); document.removeEventListener("fullscreenchange", fs); void setFullscreen(false); };
  }, [exit]);
  return (
    <div role="dialog" aria-label="Focus mode" data-focus-mode data-tauri-drag-region className="overlay fixed inset-0 z-[45] flex flex-col items-center justify-center bg-bg" style={{ backgroundImage: "radial-gradient(60vmin 60vmin at 50% 46%, var(--glow), transparent)" }}>
      <IconButton icon={Minimize2} label="Leave full screen (Esc)" className="absolute top-[max(1.5rem,env(safe-area-inset-top))] right-[calc(1.5rem+var(--controls-w))] size-10" tipSide="left" onClick={() => exit(false)} />
      <p className="mb-8 h-8 phone:mb-4 max-w-[70vw] truncate font-display text-[1.4rem] text-muted">{name ?? ""}</p>
      <Dial size={Math.min(460, window.innerHeight * 0.52, window.innerWidth * 0.84)} />
      <div className="mt-10 phone:mt-6"><Controls large /></div>
    </div>
  );
}
