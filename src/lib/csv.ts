import { TASK_STATUSES, taskTypeLabel } from "./constants";
import { computePriority } from "./priority";
import type { DataState } from "@/store/data";

/** Escapes a CSV cell and neutralises spreadsheet formulas in user text. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function tasksToCsv(s: Pick<DataState, "tasks" | "courses" | "projects" | "tags" | "taskTags" | "settings">): string {
  const course = new Map(s.courses.map((c) => [c.id, c.name]));
  const project = new Map(s.projects.map((p) => [p.id, p.name]));
  const tag = new Map(s.tags.map((t) => [t.id, t.name]));
  const head = ["Title", "Description", "Type", "Course", "Project", "Status", "Due date", "Due time", "Priority", "Priority score", "Priority set manually", "Importance", "Difficulty", "Estimated minutes", "Actual minutes", "Progress %", "Tags", "Notes", "Created", "Completed"];
  const rows = s.tasks.map((t) => {
    const p = computePriority(t, s.settings.weights);
    return [t.title, t.description, taskTypeLabel(t.type), course.get(t.courseId ?? "") ?? "", project.get(t.projectId ?? "") ?? "", TASK_STATUSES.find((x) => x.value === t.status)?.label ?? t.status, t.dueDate, t.dueTime, p.label, p.score, p.manual ? "yes" : "no", t.importance, t.difficulty, t.estimatedMinutes, t.actualMinutes, t.progress, s.taskTags.filter((x) => x.taskId === t.id).map((x) => tag.get(x.tagId)).join("; "), t.notes, t.createdAt, t.completedAt];
  });
  // The BOM makes Excel read accents correctly.
  return "\uFEFF" + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}
