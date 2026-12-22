// STUDIÉ priority engine.
//
// Every open task receives a 0–100 score from five weighted factors. Each
// factor is normalised to 0..1, multiplied by its weight (weights are
// re-normalised so they always sum to 100) and summed.
//
//   urgency     how close the deadline is (overdue = 1, none = low baseline)
//   importance  the task's 1–5 importance rating
//   workload    difficulty, scaled up by how much work remains
//   time        remaining estimated time (bigger jobs need an earlier start)
//   boost       a user-defined 0–100 importance boost
//
// Manual overrides replace the label (never the score) so users can always
// see what the engine thinks alongside their own decision.

import { differenceInMinutes } from "date-fns";
import type { PriorityLabel, PriorityWeights, Task } from "./types";
import { clamp, formatMinutes, listJoin, taskDueAt } from "./utils";

export interface PriorityFactor {
  key: keyof PriorityWeights;
  label: string;
  value: number; // 0..1 normalised factor
  weight: number; // effective weight 0..100
  points: number; // contribution to the score
}

export interface PriorityResult {
  score: number;
  label: PriorityLabel;
  autoLabel: PriorityLabel;
  manual: boolean;
  factors: PriorityFactor[];
  explanation: string;
  hoursUntilDue: number | null;
  overdue: boolean;
}

export const DEFAULT_WEIGHTS: PriorityWeights = { urgency: 35, importance: 25, workload: 15, time: 10, boost: 15 };

export function normaliseWeights(w: PriorityWeights): PriorityWeights {
  const total = w.urgency + w.importance + w.workload + w.time + w.boost;
  if (total <= 0) return { ...DEFAULT_WEIGHTS };
  const f = 100 / total;
  return {
    urgency: w.urgency * f,
    importance: w.importance * f,
    workload: w.workload * f,
    time: w.time * f,
    boost: w.boost * f,
  };
}

/** Urgency curve. Overdue tasks get full urgency, tasks without a deadline a small baseline. */
export function urgencyFromHours(hours: number | null): number {
  if (hours === null) return 0.12;
  if (hours <= 0) return 1;
  const days = hours / 24;
  if (days <= 1) return 0.97 - days * 0.12; // 0.97 → 0.85 within the next day
  // Smooth exponential decay: 2d ≈ 0.66, 3d ≈ 0.52, 7d ≈ 0.20, 14d ≈ 0.05
  return clamp(0.85 * Math.exp(-(days - 1) / 4.2), 0.03, 0.85);
}

export function labelFromScore(score: number): PriorityLabel {
  if (score >= 72) return "critical";
  if (score >= 52) return "high";
  if (score >= 32) return "medium";
  return "low";
}

export function remainingMinutes(t: Pick<Task, "estimatedMinutes" | "progress">) {
  return Math.max(0, Math.round((t.estimatedMinutes || 0) * (1 - clamp(t.progress || 0, 0, 100) / 100)));
}

function describeDue(hours: number | null): string | null {
  if (hours === null) return null;
  if (hours <= 0) {
    const daysLate = Math.ceil(-hours / 24);
    return daysLate <= 1 ? "it is overdue" : `it is ${daysLate} days overdue`;
  }
  if (hours < 6) return "it is due within hours";
  if (hours < 24) return "it is due today";
  if (hours < 48) return "it is due tomorrow";
  const d = Math.round(hours / 24);
  if (d <= 7) return `it is due in ${d} days`;
  return null;
}

export function computePriority(task: Task, weights: PriorityWeights = DEFAULT_WEIGHTS, now = new Date()): PriorityResult {
  const w = normaliseWeights(weights);
  const due = taskDueAt(task);
  const hours = due ? differenceInMinutes(due, now) / 60 : null;
  const remaining = remainingMinutes(task);

  const urgency = urgencyFromHours(hours);
  const importance = clamp((task.importance - 1) / 4, 0, 1);
  const remainingShare = task.estimatedMinutes > 0 ? remaining / task.estimatedMinutes : 1;
  const workload = clamp(((task.difficulty - 1) / 4) * (0.4 + 0.6 * remainingShare), 0, 1);
  const time = clamp(remaining / 360, 0, 1); // 6h+ of remaining work = max
  const boost = clamp(task.boost / 100, 0, 1);

  const factors: PriorityFactor[] = [
    { key: "urgency", label: "Deadline urgency", value: urgency, weight: w.urgency, points: urgency * w.urgency },
    { key: "importance", label: "Importance", value: importance, weight: w.importance, points: importance * w.importance },
    { key: "workload", label: "Difficulty & workload", value: workload, weight: w.workload, points: workload * w.workload },
    { key: "time", label: "Estimated time", value: time, weight: w.time, points: time * w.time },
    { key: "boost", label: "Your boost", value: boost, weight: w.boost, points: boost * w.boost },
  ];

  let score = factors.reduce((s, f) => s + f.points, 0);
  // Tasks without deadlines must not float to the very top on their own.
  if (hours === null) score = Math.min(score, 64);
  // Overdue work should never sink below "high".
  if (hours !== null && hours <= 0) score = Math.max(score, 60);
  score = Math.round(clamp(score, 0, 100));

  const autoLabel = labelFromScore(score);
  const manual = !!task.manualPriority;
  const label = task.manualPriority ?? autoLabel;

  // Build a human explanation from the strongest signals.
  const reasons: string[] = [];
  const dueText = describeDue(hours);
  if (dueText) reasons.push(dueText);
  if (task.importance >= 4) reasons.push(task.importance === 5 ? "it is marked as very important" : "it has high importance");
  if (task.difficulty >= 4) reasons.push("it is demanding");
  if (remaining >= 120) reasons.push(`it needs about ${formatMinutes(remaining)} more work`);
  if (task.boost >= 50) reasons.push("you boosted it");
  if (hours === null && !reasons.length) reasons.push("it has no deadline yet");

  const labelWord = { critical: "Critical", high: "High", medium: "Medium", low: "Low" }[autoLabel];
  let explanation = reasons.length
    ? `${labelWord} priority because ${listJoin(reasons)}.`
    : `${labelWord} priority: no pressing deadline and moderate importance.`;
  if (manual) {
    const m = { critical: "Critical", high: "High", medium: "Medium", low: "Low" }[label];
    explanation = `Manually set to ${m}. The engine scored it ${score} (${labelWord.toLowerCase()}) because ${reasons.length ? listJoin(reasons) : "nothing is pressing"}.`;
  }

  return { score, label, autoLabel, manual, factors, explanation, hoursUntilDue: hours, overdue: hours !== null && hours <= 0 };
}

export const PRIORITY_RANK: Record<PriorityLabel, number> = { critical: 4, high: 3, medium: 2, low: 1 };

export function isOpen(t: Task) {
  return t.status !== "completed" && t.status !== "archived";
}

// ---------------------------------------------------------------------------
// "What should I work on next?"
// ---------------------------------------------------------------------------

export interface Recommendation {
  task: Task;
  fit: number;
  priority: PriorityResult;
  sessionMinutes: number;
  headline: string;
  reasons: string[];
}

export function recommendNext(
  tasks: Task[],
  opts: {
    availableMinutes: number;
    weights?: PriorityWeights;
    blocked?: Set<string>;
    energy?: "low" | "normal" | "high";
    now?: Date;
  },
): Recommendation[] {
  const { availableMinutes, weights = DEFAULT_WEIGHTS, blocked = new Set(), energy = "normal", now = new Date() } = opts;
  const recs: Recommendation[] = [];

  for (const task of tasks) {
    if (!isOpen(task) || blocked.has(task.id)) continue;
    const p = computePriority(task, weights, now);
    const remaining = remainingMinutes(task) || Math.max(15, Math.round(task.estimatedMinutes * 0.25)) || 30;
    const reasons: string[] = [];
    let fit = p.score;

    if (remaining <= availableMinutes) {
      fit += 12;
      reasons.push(`It fits in your ${formatMinutes(availableMinutes)} window, so you can finish it.`);
    } else {
      const share = Math.round((availableMinutes / remaining) * 100);
      // Long tasks are still good candidates when the deadline is close.
      fit += p.hoursUntilDue !== null && p.hoursUntilDue < 72 ? 6 : -4;
      reasons.push(`This session covers about ${Math.min(share, 100)}% of the ${formatMinutes(remaining)} left.`);
    }

    if (task.status === "in_progress") {
      fit += 6;
      reasons.push("You've already started, so momentum is on your side.");
    }

    // Match difficulty to the time and energy available.
    if (task.difficulty >= 4 && availableMinutes < 40) {
      fit -= 10;
    } else if (task.difficulty >= 4 && energy === "low") {
      fit -= 8;
    } else if (task.difficulty <= 2 && energy === "low") {
      fit += 5;
      reasons.push("It's light work, a good match for low energy.");
    } else if (task.difficulty >= 4 && energy === "high" && availableMinutes >= 60) {
      fit += 6;
      reasons.push("You have the energy and time for deep work.");
    }

    if (p.overdue) reasons.unshift("It's overdue.");
    else if (p.hoursUntilDue !== null && p.hoursUntilDue < 48) reasons.unshift("The deadline is less than two days away.");

    const sessionMinutes = Math.min(availableMinutes, remaining);
    recs.push({
      task,
      fit,
      priority: p,
      sessionMinutes,
      headline:
        remaining <= availableMinutes
          ? `Finish “${task.title}” (about ${formatMinutes(remaining)}).`
          : `Spend ${formatMinutes(sessionMinutes)} on “${task.title}”.`,
      reasons,
    });
  }

  return recs.sort((a, b) => b.fit - a.fit);
}
