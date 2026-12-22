// Planning helpers: recurrence, exam preparation advice, revision plans.

import { addDays, addMonths, addWeeks, differenceInCalendarDays, format, isWeekend } from "date-fns";
import type { Exam, ExamTopic, Recurrence } from "./types";
import { parseDay, plural } from "./utils";

/** The date after `day`. With `from`, the first one that is not before it. */
export function nextOccurrence(day: string, rule: Recurrence, from?: string): string | null {
  let next = step(day, rule, 1);
  // Counted from the first date, so a task due on the 31st doesn't drift through short months.
  for (let n = 2; next && from && next < from && n < 5000; n++) next = step(day, rule, n);
  return next;
}

function step(day: string, rule: Recurrence, times: number): string | null {
  const d = parseDay(day);
  if (!d || rule === "none") return null;
  let n: Date;
  switch (rule) {
    case "daily":
      n = addDays(d, times);
      break;
    case "weekdays":
      n = d;
      for (let i = 0; i < times; i++) do n = addDays(n, 1); while (isWeekend(n));
      break;
    case "weekly":
      n = addWeeks(d, times);
      break;
    case "biweekly":
      n = addWeeks(d, 2 * times);
      break;
    case "monthly":
      n = addMonths(d, times);
      break;
    default:
      return null;
  }
  return format(n, "yyyy-MM-dd");
}

export interface ExamAdvice {
  daysLeft: number;
  remaining: number;
  total: number;
  progress: number;
  tone: "calm" | "steady" | "urgent" | "past" | "done";
  message: string;
  perDay: number | null;
}

/**
 * Exam preparation advice derived purely from stored data. Never invents
 * progress: if the user has not added topics we say so.
 */
export function examAdvice(exam: Exam, topics: ExamTopic[], courseName?: string, now = new Date()): ExamAdvice {
  const day = parseDay(exam.date);
  const daysLeft = day ? differenceInCalendarDays(day, now) : 0;
  const total = topics.length;
  const done = topics.filter((t) => t.done).length;
  const remaining = total - done;
  const progress = total ? Math.round((done / total) * 100) : exam.prepStatus === "ready" ? 100 : 0;
  const name = courseName ? `${courseName} exam` : exam.name;
  const when = daysLeft === 0 ? "today" : daysLeft === 1 ? "tomorrow" : `in ${daysLeft} days`;

  if (daysLeft < 0) {
    return { daysLeft, remaining, total, progress, tone: "past", message: `${exam.name} took place ${plural(-daysLeft, "day")} ago.`, perDay: null };
  }
  if (total === 0) {
    return {
      daysLeft,
      remaining,
      total,
      progress,
      tone: daysLeft <= 3 ? "urgent" : "calm",
      message: `Your ${name} is ${when}. Add the topics you need to cover to get a revision plan.`,
      perDay: null,
    };
  }
  if (remaining === 0) {
    return { daysLeft, remaining, total, progress, tone: "done", message: `All ${total} topics for your ${name} are covered. Use the remaining time for practice and review.`, perDay: 0 };
  }
  const studyDays = Math.max(1, daysLeft);
  const perDay = Math.ceil(remaining / studyDays);
  const tone: ExamAdvice["tone"] = daysLeft <= 3 || perDay >= 3 ? "urgent" : perDay >= 2 || daysLeft <= 7 ? "steady" : "calm";
  const lead = daysLeft === 0 ? `Your ${name} is today.` : `You have ${plural(daysLeft, "day")} until your ${name}.`;
  const topicsLine = `${remaining === 1 ? "One topic remains" : `${numberWord(remaining)} topics remain`} incomplete.`;
  const pace = daysLeft === 0 ? "Focus on a quick review of the highest-weight topics." : studyDays >= remaining * 2 ? `One topic every ${Math.floor(studyDays / remaining)} days keeps you on track.` : `Cover about ${plural(perDay, "topic")} a day to be ready in time.`;
  return { daysLeft, remaining, total, progress, tone, message: `${lead} ${topicsLine} ${pace}`, perDay };
}

function numberWord(n: number) {
  const words = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
  return n <= 10 ? words[n] : String(n);
}

export interface RevisionSlot {
  date: string;
  topics: ExamTopic[];
}

/**
 * Spread the incomplete topics over the days before the exam, leaving the
 * final day for review. Lower confidence topics are scheduled first.
 */
export function buildRevisionPlan(exam: Exam, topics: ExamTopic[], now = new Date()): RevisionSlot[] {
  const examDay = parseDay(exam.date);
  if (!examDay) return [];
  const open = topics.filter((t) => !t.done).sort((a, b) => a.confidence - b.confidence || a.sortOrder - b.sortOrder);
  const daysLeft = differenceInCalendarDays(examDay, now);
  if (daysLeft <= 0 || open.length === 0) return [];
  const studyDays = Math.max(1, daysLeft - 1 > 0 ? daysLeft - 1 : 1);
  const slots: RevisionSlot[] = [];
  const perDay = Math.ceil(open.length / studyDays);
  const gap = Math.max(1, Math.floor(studyDays / Math.ceil(open.length / perDay)));
  for (let i = 0; i < studyDays && open.length; i += gap) {
    const chunk = open.splice(0, perDay);
    slots.push({ date: format(addDays(now, i), "yyyy-MM-dd"), topics: chunk });
  }
  return slots;
}
