// Statistics derived only from stored data.

import { addDays, addWeeks, differenceInCalendarDays, eachDayOfInterval, endOfWeek, format, startOfDay, startOfWeek, subDays } from "date-fns";
import { isOpen } from "./priority";
import type { Exam, FocusSession, Milestone, Project, Task } from "./types";
import { parseDay, taskDueAt, todayKey } from "./utils";

export type WeekStart = 0 | 1;
export const weekRange = (d: Date, weekStartsOn: WeekStart) => ({ start: startOfWeek(d, { weekStartsOn }), end: endOfWeek(d, { weekStartsOn }) });
const within = (iso: string | null, a: Date, b: Date) => {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return t >= a.getTime() && t <= b.getTime();
};

/** Completed, including work that was archived after completion. */
export const isDone = (t: Task) => t.status === "completed" || (t.status === "archived" && t.prevStatus === "completed");
export const isOverdue = (t: Task, now = new Date()) => isOpen(t) && !!t.dueDate && taskDueAt(t)! < now;
export const completedBetween = (tasks: Task[], a: Date, b: Date) => tasks.filter((t) => isDone(t) && within(t.completedAt, a, b));
export const sessionsBetween = (s: FocusSession[], a: Date, b: Date) => s.filter((f) => within(f.startedAt, a, b));
export const sumSeconds = (s: FocusSession[]) => s.reduce((n, f) => n + f.durationSeconds, 0);

export function completionRate(tasks: Task[]) {
  const counted = tasks.filter((t) => isOpen(t) || isDone(t));
  return counted.length ? Math.round((counted.filter(isDone).length / counted.length) * 100) : null;
}

/** Consecutive days with focus time. Today only counts once it has some, but never breaks the streak early. */
export function focusStreak(sessions: FocusSession[], now = new Date()) {
  const days = new Set(sessions.map((s) => todayKey(new Date(s.startedAt))));
  let d = startOfDay(now);
  if (!days.has(todayKey(d))) d = subDays(d, 1);
  let n = 0;
  while (days.has(todayKey(d))) {
    n++;
    d = subDays(d, 1);
  }
  return n;
}

export function byDay(tasks: Task[], sessions: FocusSession[], start: Date, end: Date) {
  const done = new Map<string, number>();
  for (const t of tasks) if (isDone(t) && t.completedAt) bump(done, todayKey(new Date(t.completedAt)), 1);
  const secs = new Map<string, number>();
  for (const s of sessions) bump(secs, todayKey(new Date(s.startedAt)), s.durationSeconds);
  return eachDayOfInterval({ start, end }).map((d) => {
    const k = todayKey(d);
    return { key: k, date: d, label: format(d, "EEE"), completed: done.get(k) ?? 0, minutes: Math.round((secs.get(k) ?? 0) / 60) };
  });
}

export function byWeek(tasks: Task[], sessions: FocusSession[], weeks: number, weekStartsOn: WeekStart, now = new Date()) {
  const first = addWeeks(startOfWeek(now, { weekStartsOn }), -(weeks - 1));
  return Array.from({ length: weeks }, (_, i) => {
    const start = addWeeks(first, i);
    const end = endOfWeek(start, { weekStartsOn });
    const due = tasks.filter((t) => t.dueDate && t.dueDate >= todayKey(start) && t.dueDate <= todayKey(end < now ? end : now) && (isOpen(t) || isDone(t)));
    return {
      key: todayKey(start),
      label: format(start, "d MMM"),
      completed: completedBetween(tasks, start, end).length,
      hours: +(sumSeconds(sessionsBetween(sessions, start, end)) / 3600).toFixed(1),
      due: due.length,
      dueDone: due.filter(isDone).length,
    };
  });
}

function bump<K>(m: Map<K, number>, k: K, n: number) {
  m.set(k, (m.get(k) ?? 0) + n);
}

export interface UpcomingItem {
  id: string;
  type: "task" | "project" | "milestone" | "exam";
  targetId: string;
  title: string;
  date: string;
  time: string | null;
  courseId: string | null;
  daysLeft: number;
}

export function upcoming(s: { tasks: Task[]; projects: Project[]; milestones: Milestone[]; exams: Exam[] }, days = 21, now = new Date()): UpcomingItem[] {
  const out: UpcomingItem[] = [];
  const push = (i: Omit<UpcomingItem, "daysLeft" | "date"> & { date: string | null }) => {
    const d = parseDay(i.date);
    if (!d) return;
    const daysLeft = differenceInCalendarDays(d, now);
    if (daysLeft >= 0 && daysLeft <= days) out.push({ ...i, date: i.date!, daysLeft });
  };
  for (const t of s.tasks) if (isOpen(t)) push({ id: `t${t.id}`, type: "task", targetId: t.id, title: t.title, date: t.dueDate, time: t.dueTime, courseId: t.courseId });
  const live = new Map(s.projects.filter((p) => p.status !== "completed" && p.status !== "archived").map((p) => [p.id, p]));
  for (const p of live.values()) push({ id: `p${p.id}`, type: "project", targetId: p.id, title: p.name, date: p.dueDate, time: null, courseId: p.courseId });
  for (const m of s.milestones) {
    const p = live.get(m.projectId);
    if (p && !m.done) push({ id: `m${m.id}`, type: "milestone", targetId: p.id, title: `${m.title}, ${p.name}`, date: m.dueDate, time: null, courseId: p.courseId });
  }
  for (const e of s.exams) if (!e.archived) push({ id: `e${e.id}`, type: "exam", targetId: e.id, title: e.name, date: e.date, time: e.time, courseId: e.courseId });
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "99").localeCompare(b.time ?? "99"));
}

export const lastNDays = (n: number, now = new Date()) => ({ start: startOfDay(addDays(now, -(n - 1))), end: now });
