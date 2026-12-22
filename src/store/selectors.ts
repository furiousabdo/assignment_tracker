// Derived data. Pure functions + memoised hooks over the data store.

import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { computePriority, isOpen, type PriorityResult } from "@/lib/priority";
import type { Course, Milestone, Project, Subtask, Task, TaskDependency } from "@/lib/types";
import { useData, type DataState } from "./data";

export function useCourseMap(): Map<string, Course> {
  const courses = useData((s) => s.courses);
  return useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
}

export function usePriorities(): Map<string, PriorityResult> {
  const { tasks, weights } = useData(useShallow((s) => ({ tasks: s.tasks, weights: s.settings.weights })));
  // Recompute at most once a minute so urgency stays fresh.
  const minute = Math.floor(Date.now() / 60000);
  return useMemo(() => {
    const now = new Date();
    return new Map(tasks.map((t) => [t.id, computePriority(t, weights, now)]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, weights, minute]);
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

export function useBlocked(): Set<string> {
  const { tasks, deps } = useData(useShallow((s) => ({ tasks: s.tasks, deps: s.dependencies })));
  return useMemo(() => blockedTaskIds(tasks, deps), [tasks, deps]);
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

export function useTagsByTask(): Map<string, string[]> {
  const taskTags = useData((s) => s.taskTags);
  return useMemo(() => {
    const m = new Map<string, string[]>();
    for (const tt of taskTags) m.set(tt.taskId, [...(m.get(tt.taskId) ?? []), tt.tagId]);
    return m;
  }, [taskTags]);
}

export function useSubtaskCounts(): Map<string, { done: number; total: number }> {
  const subtasks = useData((s) => s.subtasks);
  return useMemo(() => {
    const m = new Map<string, { done: number; total: number }>();
    for (const s of subtasks) {
      const c = m.get(s.taskId) ?? { done: 0, total: 0 };
      c.total++;
      if (s.done) c.done++;
      m.set(s.taskId, c);
    }
    return m;
  }, [subtasks]);
}
