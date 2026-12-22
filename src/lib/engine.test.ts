import { describe, expect, it } from "vitest";
import { addDays, addHours, format } from "date-fns";
import { DEFAULT_SETTINGS } from "./constants";
import { csvCell } from "./csv";
import { buildRevisionPlan, examAdvice, nextOccurrence } from "./planning";
import { computePriority, normaliseWeights, recommendNext } from "./priority";
import { focusStreak } from "./stats";
import type { Exam, ExamTopic, FocusSession, Task } from "./types";
import { isSafeFilePath, isValidUrl, normaliseUrl } from "./utils";
import { dueReminders } from "@/store/reminders";

const now = new Date(2026, 5, 10, 12, 0);
const day = (n: number) => format(addDays(now, n), "yyyy-MM-dd");
const task = (p: Partial<Task> = {}): Task => ({
  id: "t", title: "T", description: "", type: "assignment", courseId: null, projectId: null, milestoneId: null, dueDate: null, dueTime: null,
  importance: 3, difficulty: 3, boost: 0, estimatedMinutes: 60, actualMinutes: 0, progress: 0, status: "not_started", prevStatus: null, manualPriority: null,
  notes: "", pinned: false, recurrence: "none", plannedFor: null, sortOrder: 0, completedAt: null, archivedAt: null, createdAt: "", updatedAt: "", ...p,
});
const score = (p: Partial<Task>) => computePriority(task(p), undefined, now).score;

describe("priority engine", () => {
  it("rises as the deadline approaches, highest when overdue", () => {
    const s = [30, 14, 7, 3, 1, 0, -1].map((n) => score({ dueDate: day(n) }));
    expect(s).toEqual([...s].sort((a, b) => a - b));
    expect(s.at(-1)).toBeGreaterThan(s[0] + 20);
  });
  it("stays within 0..100 and reaches both ends of the labels", () => {
    expect(computePriority(task({ dueDate: day(-3), importance: 5, difficulty: 5, estimatedMinutes: 600, boost: 100 }), undefined, now)).toMatchObject({ score: 100, label: "critical" });
    expect(computePriority(task({ importance: 1, difficulty: 1, estimatedMinutes: 10 }), undefined, now).label).toBe("low");
  });
  it("never lets a task without a deadline become critical", () => {
    expect(computePriority(task({ importance: 5, difficulty: 5, estimatedMinutes: 900, boost: 100 }), undefined, now).label).not.toBe("critical");
  });
  it("explains itself", () => {
    const p = computePriority(task({ dueDate: day(1), dueTime: "13:00", importance: 4, estimatedMinutes: 300 }), undefined, now);
    expect(p.explanation).toContain("due tomorrow");
    expect(p.explanation).toContain("high importance");
    expect(p.explanation).toContain("5h");
  });
  it("keeps the calculated label visible under a manual override", () => {
    const p = computePriority(task({ manualPriority: "critical" }), undefined, now);
    expect(p).toMatchObject({ label: "critical", manual: true });
    expect(p.autoLabel).not.toBe("critical");
    expect(p.explanation).toMatch(/^Manually set/);
  });
  it("normalises custom weights and survives all-zero", () => {
    const w = normaliseWeights({ urgency: 10, importance: 10, workload: 0, time: 0, boost: 0 });
    expect(w.urgency).toBe(50);
    expect(normaliseWeights({ urgency: 0, importance: 0, workload: 0, time: 0, boost: 0 }).urgency).toBe(35);
  });
});

describe("recommendations", () => {
  it("skips finished and blocked work", () => {
    const list = [task({ id: "a", status: "completed" }), task({ id: "b", dueDate: day(0) }), task({ id: "c" })];
    expect(recommendNext(list, { availableMinutes: 60, blocked: new Set(["b"]), now }).map((r) => r.task.id)).toEqual(["c"]);
  });
  it("prefers something that fits when time is short", () => {
    const list = [task({ id: "long", dueDate: day(6), estimatedMinutes: 400, difficulty: 5 }), task({ id: "short", dueDate: day(6), estimatedMinutes: 20, difficulty: 2 })];
    expect(recommendNext(list, { availableMinutes: 25, now })[0].task.id).toBe("short");
  });
  it("never suggests more time than there is", () => {
    expect(recommendNext([task({ estimatedMinutes: 300 })], { availableMinutes: 30, now })[0].sessionMinutes).toBe(30);
  });
});

describe("planning", () => {
  const exam = (date: string) => ({ id: "e", name: "History", date, prepStatus: "not_started" }) as Exam;
  const topics = (n: number, done = 0): ExamTopic[] => Array.from({ length: n }, (_, i) => ({ id: `${i}`, examId: "e", title: `T${i}`, done: i < done, confidence: 0, sortOrder: i }));
  it("advances recurrences", () => {
    expect(nextOccurrence("2026-06-12", "weekdays")).toBe("2026-06-15");
    expect(nextOccurrence("2026-01-31", "monthly")).toBe("2026-02-28");
    expect(nextOccurrence("2026-06-12", "none")).toBeNull();
  });
  it("describes the time and topics left", () => {
    expect(examAdvice(exam(day(12)), topics(5, 2), "History", now).message).toContain("You have 12 days until your History exam. Three topics remain incomplete.");
  });
  it("does not invent progress without topics", () => {
    expect(examAdvice(exam(day(5)), [], undefined, now)).toMatchObject({ progress: 0, total: 0, perDay: null });
  });
  it("plans every open topic once, before the exam", () => {
    const plan = buildRevisionPlan(exam(day(4)), topics(7, 1), now);
    expect(plan.flatMap((p) => p.topics)).toHaveLength(6);
    expect(plan.every((p) => p.date < day(3))).toBe(true);
  });
  it("counts a streak that hasn't been extended today", () => {
    const f = (n: number) => ({ startedAt: addDays(now, n).toISOString() }) as FocusSession;
    expect(focusStreak([f(-1), f(-2), f(-4)], now)).toBe(2);
  });
});

describe("reminders", () => {
  const base = { exams: [], milestones: [], projects: [], events: [], settings: DEFAULT_SETTINGS };
  const soon = addHours(now, 1);
  const due = { dueDate: format(soon, "yyyy-MM-dd"), dueTime: format(soon, "HH:mm") };
  it("creates only the nearest passed reminder", () => {
    expect(dueReminders({ ...base, tasks: [task(due)] }, now)).toMatchObject([{ body: "Due in 1 hour" }]);
  });
  it("stays silent for completed tasks and when disabled", () => {
    expect(dueReminders({ ...base, tasks: [task({ ...due, status: "completed" })] }, now)).toEqual([]);
    const off = { ...DEFAULT_SETTINGS, reminders: { ...DEFAULT_SETTINGS.reminders, enabled: false } };
    expect(dueReminders({ ...base, settings: off, tasks: [task(due)] }, now)).toEqual([]);
  });
});

describe("input safety", () => {
  it("accepts only web links", () => {
    expect(isValidUrl("javascript:alert(1)")).toBe(false);
    expect(isValidUrl("file:///etc/passwd")).toBe(false);
    expect(normaliseUrl("moma.org/x")).toBe("https://moma.org/x");
  });
  it("rejects relative and traversing file paths", () => {
    expect(isSafeFilePath("C:\\Users\\me\\a.pdf")).toBe(true);
    expect(isSafeFilePath("/home/me/../../etc/passwd")).toBe(false);
    expect(isSafeFilePath("a.pdf")).toBe(false);
  });
  it("neutralises spreadsheet formulas", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
  });
});
