// Local reminder scheduler. Runs while STUDIÉ is open and checks once a minute.
// Each reminder has a dedupe key containing the due time and offset, so it
// fires once, and again only if the deadline moves.

import { sendDesktopNotification } from "@/lib/native";
import { isOpen } from "@/lib/priority";
import type { NotificationKind } from "@/lib/types";
import { parseDay, taskDueAt } from "@/lib/utils";
import { pushNotification, useData, type DataState } from "./data";

export interface DueReminder {
  kind: NotificationKind;
  title: string;
  body: string;
  entityType: string;
  entityId: string;
  fireAt: string;
  dedupeKey: string;
}

function until(at: Date, now: Date) {
  const min = Math.max(1, Math.round((at.getTime() - now.getTime()) / 60000));
  if (min < 60) return `in ${min} min`;
  const h = Math.round(min / 60);
  if (h < 36) return `in ${h} hour${h === 1 ? "" : "s"}`;
  return `in ${Math.round(h / 24)} days`;
}

/** Pure: which reminders should exist right now? */
export function dueReminders(s: Pick<DataState, "tasks" | "exams" | "milestones" | "projects" | "events" | "settings">, now = new Date()): DueReminder[] {
  const out: DueReminder[] = [];
  const r = s.settings.reminders;
  if (!r.enabled) return out;

  const consider = (at: Date | null, offsets: number[], kind: NotificationKind, entityType: string, entityId: string, title: string, verb: string) => {
    if (!at || at <= now) return;
    // After time away several offsets may have passed: only use the nearest one.
    const passed = offsets.filter((o) => at.getTime() - o * 60000 <= now.getTime());
    if (!passed.length) return;
    const offset = Math.min(...passed);
    out.push({
      kind, title, entityType, entityId,
      body: `${verb} ${until(at, now)}`,
      fireAt: new Date(at.getTime() - offset * 60000).toISOString(),
      dedupeKey: `${entityType}:${entityId}:${at.toISOString()}:${offset}`,
    });
  };

  for (const t of s.tasks) if (isOpen(t)) consider(taskDueAt(t), r.taskOffsets, "deadline", "task", t.id, t.title, "Due");
  for (const e of s.exams) if (!e.archived) consider(parseDay(e.date, e.time ?? "09:00"), r.examOffsets, "exam", "exam", e.id, e.name, "Exam");
  const live = new Set(s.projects.filter((p) => p.status !== "completed" && p.status !== "archived").map((p) => p.id));
  for (const m of s.milestones) {
    if (m.done || !live.has(m.projectId)) continue;
    const at = parseDay(m.dueDate, "23:59");
    consider(at, r.milestoneOffsets, "milestone", "project", m.projectId, m.title, "Milestone due");
  }
  for (const e of s.events) if (e.kind === "study" && !e.allDay) consider(new Date(e.start), r.focusOffsets, "focus", "event", e.id, e.title, "Starts");
  return out;
}

let running = false;
export async function checkReminders() {
  const s = useData.getState();
  if (!s.ready || running) return;
  running = true;
  try {
    for (const n of dueReminders(s)) {
      const created = await pushNotification(n);
      if (created && s.settings.reminders.desktop) await sendDesktopNotification(n.title, n.body);
    }
  } finally {
    running = false;
  }
}

export function startReminderLoop() {
  void checkReminders();
  const id = setInterval(() => void checkReminders(), 60_000);
  // Timers stop while a phone or laptop sleeps, so look again on waking.
  const back = () => document.visibilityState === "visible" && void checkReminders();
  document.addEventListener("visibilitychange", back);
  return () => {
    clearInterval(id);
    document.removeEventListener("visibilitychange", back);
  };
}
