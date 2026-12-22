// Derived data. Pure functions + memoised hooks over the data store.

import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { computePriority, isOpen, type PriorityResult } from "@/lib/priority";
import type { Course, Milestone, PriorityWeights, Project, Subtask, Task, TaskDependency, TaskTag } from "@/lib/types";
import { useClock } from "./clock";
import { useData, type DataState } from "./data";

/**
 * Remembers the latest result for one set of inputs. Lists show hundreds of rows
 * that all need the same maps, so the rows share one calculation, not one each.
 */
function shared<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  let last: { args: A; result: R } | null = null;
  return (...args) => {
    if (!last || args.some((a, i) => !Object.is(a, last!.args[i]))) last = { args, result: fn(...args) };
    return last.result;
  };
}

const courseMap = shared((courses: Course[]) => new Map(courses.map((c) => [c.id, c])));
export function useCourseMap(): Map<string, Course> {
  return courseMap(useData((s) => s.courses));
}

// Recalculated every minute, so urgency stays fresh.
const priorities = shared((tasks: Task[], weights: PriorityWeights, minute: number) => {
  const now = new Date(Math.max(minute * 60_000, Date.now()));
  return new Map(tasks.map((t) => [t.id, computePriority(t, weights, now)]));
});
export function usePriorities(): Map<string, PriorityResult> {
  const minute = useClock((s) => s.minute);
  const tasks = useData((s) => s.tasks);
  const weights = useData((s) => s.settings.weights);
  return priorities(tasks, weights, minute);
}

export function blockedTaskIds(tasks: Task[], deps: TaskDependency[]): Set<string> {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const blocked = new Set<string>();
  for (const d of deps) {
    const pre = byId.get(d.dependsOnId);
    if (pre && pre.status !== "completed" && pre.status !== "archived") blocked.add(d.taskId);
  }
  return blocked;
}

const blockedIds = shared(blockedTaskIds);
export function useBlocked(): Set<string> {
  const tasks = useData((s) => s.tasks);
  const deps = useData((s) => s.dependencies);
  return blockedIds(tasks, deps);
}

export function projectProgress(project: Project, tasks: Task[], subtasks: Subtask[], milestones: Milestone[]): {
  progress: number;
  done: number;
  total: number;
  milestonesDone: number;
  milestonesTotal: number;
} {
  const pts = tasks.filter((t) => t.projectId === project.id && t.status !== "archived");
  const ms = milestones.filter((m) => m.projectId === project.id);
  // Each task counts by its own progress (which itself derives from its subtasks).
  let sum = 0;
  for (const t of pts) {
    const subs = subtasks.filter((s) => s.taskId === t.id);
    const p = t.status === "completed" ? 100 : subs.length ? (subs.filter((s) => s.done).length / subs.length) * 100 : t.progress;
    sum += p;
  }
  const taskPart = pts.length ? sum / pts.length : null;
  const msPart = ms.length ? (ms.filter((m) => m.done).length / ms.length) * 100 : null;
  let progress = 0;
  if (taskPart !== null && msPart !== null) progress = taskPart * 0.75 + msPart * 0.25;
  else if (taskPart !== null) progress = taskPart;
  else if (msPart !== null) progress = msPart;
  if (project.status === "completed") progress = 100;
  return {
    progress: Math.round(progress),
    done: pts.filter((t) => t.status === "completed").length,
    total: pts.length,
    milestonesDone: ms.filter((m) => m.done).length,
    milestonesTotal: ms.length,
  };
}

export function useProjectProgress(project: Project | undefined) {
  const { tasks, subtasks, milestones } = useData(useShallow((s) => ({ tasks: s.tasks, subtasks: s.subtasks, milestones: s.milestones })));
  return useMemo(
    () => (project ? projectProgress(project, tasks, subtasks, milestones) : { progress: 0, done: 0, total: 0, milestonesDone: 0, milestonesTotal: 0 }),
    [project, tasks, subtasks, milestones],
  );
}

export const openTasks = (s: DataState) => s.tasks.filter(isOpen);

export function useOpenTasks() {
  const tasks = useData((s) => s.tasks);
  return useMemo(() => tasks.filter(isOpen), [tasks]);
}

const tagsByTask = shared((taskTags: TaskTag[]) => {
  const m = new Map<string, string[]>();
  for (const { taskId, tagId } of taskTags) {
    const ids = m.get(taskId);
    if (ids) ids.push(tagId);
    else m.set(taskId, [tagId]);
  }
  return m;
});
export function useTagsByTask(): Map<string, string[]> {
  return tagsByTask(useData((s) => s.taskTags));
}

const subtaskCounts = shared((subtasks: Subtask[]) => {
  const m = new Map<string, { done: number; total: number }>();
  for (const s of subtasks) {
    const c = m.get(s.taskId) ?? { done: 0, total: 0 };
    c.total++;
    if (s.done) c.done++;
    m.set(s.taskId, c);
  }
  return m;
});
export function useSubtaskCounts(): Map<string, { done: number; total: number }> {
  return subtaskCounts(useData((s) => s.subtasks));
}
