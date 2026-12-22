// Table metadata used to map between camelCase domain objects and snake_case
// SQLite rows. Only columns listed here are ever written (an allow-list that
// also guards against SQL injection through object keys).

import type { SqlValue } from "./driver";

type ColType = "text" | "int" | "real" | "bool" | "json";

export interface TableDef {
  table: string;
  pk: string[];
  cols: Record<string, ColType>;
}

const T = (table: string, pk: string[], cols: Record<string, ColType>): TableDef => ({ table, pk, cols });

export const TABLES = {
  courses: T("courses", ["id"], {
    id: "text", name: "text", code: "text", instructor: "text", semester: "text", color: "text",
    description: "text", credits: "real", archived: "bool", createdAt: "text", updatedAt: "text",
  }),
  tasks: T("tasks", ["id"], {
    id: "text", title: "text", description: "text", type: "text", courseId: "text", projectId: "text",
    milestoneId: "text", dueDate: "text", dueTime: "text", importance: "int", difficulty: "int", boost: "int",
    estimatedMinutes: "int", actualMinutes: "int", progress: "int", status: "text", prevStatus: "text",
    manualPriority: "text", notes: "text", pinned: "bool", recurrence: "text", plannedFor: "text",
    sortOrder: "int", completedAt: "text", archivedAt: "text", createdAt: "text", updatedAt: "text",
  }),
  assignments: T("assignments", ["taskId"], {
    taskId: "text", submittedAt: "text", submissionMethod: "text", gradeWeight: "real", researchNotes: "text",
  }),
  subtasks: T("subtasks", ["id"], { id: "text", taskId: "text", title: "text", done: "bool", sortOrder: "int" }),
  dependencies: T("task_dependencies", ["taskId", "dependsOnId"], { taskId: "text", dependsOnId: "text" }),
  projects: T("projects", ["id"], {
    id: "text", name: "text", description: "text", courseId: "text", startDate: "text", dueDate: "text",
    status: "text", priority: "text", notes: "text", completedAt: "text", createdAt: "text", updatedAt: "text",
  }),
  milestones: T("project_milestones", ["id"], {
    id: "text", projectId: "text", title: "text", dueDate: "text", done: "bool", completedAt: "text", sortOrder: "int",
  }),
  exams: T("exams", ["id"], {
    id: "text", name: "text", courseId: "text", date: "text", time: "text", durationMinutes: "int",
    location: "text", format: "text", importance: "int", prepStatus: "text", notes: "text", archived: "bool",
    createdAt: "text", updatedAt: "text",
  }),
  examTopics: T("exam_topics", ["id"], { id: "text", examId: "text", title: "text", done: "bool", confidence: "int", sortOrder: "int" }),
  notes: T("notes", ["id"], {
    id: "text", title: "text", body: "text", courseId: "text", taskId: "text", projectId: "text", examId: "text",
    pinned: "bool", createdAt: "text", updatedAt: "text",
  }),
  resources: T("resources", ["id"], {
    id: "text", kind: "text", title: "text", url: "text", filePath: "text", courseId: "text", taskId: "text",
    projectId: "text", notes: "text", createdAt: "text",
  }),
  focusSessions: T("focus_sessions", ["id"], {
    id: "text", taskId: "text", projectId: "text", courseId: "text", startedAt: "text", endedAt: "text",
    durationSeconds: "int", completed: "bool",
  }),
  events: T("calendar_events", ["id"], {
    id: "text", title: "text", kind: "text", start: "text", end: "text", allDay: "bool", courseId: "text",
    examId: "text", taskId: "text", notes: "text", createdAt: "text", updatedAt: "text",
  }),
  tags: T("tags", ["id"], { id: "text", name: "text", color: "text" }),
  taskTags: T("task_tags", ["taskId", "tagId"], { taskId: "text", tagId: "text" }),
  noteTags: T("note_tags", ["noteId", "tagId"], { noteId: "text", tagId: "text" }),
  notifications: T("notifications", ["id"], {
    id: "text", kind: "text", title: "text", body: "text", entityType: "text", entityId: "text", fireAt: "text",
    createdAt: "text", read: "bool", dedupeKey: "text",
  }),
  themeConfigs: T("theme_configs", ["id"], { id: "text", name: "text", base: "text", mode: "text", overrides: "json", createdAt: "text" }),
  templates: T("task_templates", ["id"], { id: "text", name: "text", payload: "json", createdAt: "text" }),
  reviews: T("weekly_reviews", ["id"], {
    id: "text", weekStart: "text", wins: "text", challenges: "text", focusNext: "text", createdAt: "text", updatedAt: "text",
  }),
} as const;

export type TableKey = keyof typeof TABLES;

/** Order in which tables are restored (parents before children). */
export const RESTORE_ORDER: TableKey[] = [
  "courses", "projects", "milestones", "tasks", "assignments", "subtasks", "dependencies", "exams", "examTopics",
  "notes", "resources", "focusSessions", "events", "tags", "taskTags", "noteTags", "notifications", "themeConfigs",
  "templates", "reviews",
];

export const snake = (s: string) => s.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase());

export function toRow(def: TableDef, obj: Record<string, unknown>): { cols: string[]; values: SqlValue[] } {
  const cols: string[] = [];
  const values: SqlValue[] = [];
  for (const [key, type] of Object.entries(def.cols)) {
    if (!(key in obj)) continue;
    cols.push(snake(key));
    values.push(encode(obj[key], type));
  }
  return { cols, values };
}

export function encode(v: unknown, type: ColType): SqlValue {
  if (v === undefined || v === null) return null;
  switch (type) {
    case "bool":
      return v ? 1 : 0;
    case "int":
      return Number.isFinite(Number(v)) ? Math.round(Number(v)) : null;
    case "real":
      return Number.isFinite(Number(v)) ? Number(v) : null;
    case "json":
      return JSON.stringify(v);
    default:
      return String(v);
  }
}

export function fromRow<T>(def: TableDef, row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [key, type] of Object.entries(def.cols)) {
    const v = row[snake(key)];
    if (v === null || v === undefined) {
      out[key] = type === "bool" ? false : null;
      continue;
    }
    switch (type) {
      case "bool":
        out[key] = v === 1 || v === true || v === "1";
        break;
      case "int":
      case "real":
        out[key] = Number(v);
        break;
      case "json":
        try {
          out[key] = typeof v === "string" ? JSON.parse(v) : v;
        } catch {
          out[key] = {};
        }
        break;
      default:
        out[key] = String(v);
    }
  }
  return out as T;
}
