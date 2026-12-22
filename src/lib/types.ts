// Core domain types for STUDIÉ. Every persisted entity maps 1:1 to a SQLite
// table (camelCase here, snake_case in the database).

export type ID = string;

export type TaskType =
  | "assignment"
  | "essay"
  | "research"
  | "presentation"
  | "exam_prep"
  | "reading"
  | "group_project"
  | "personal"
  | "other";

export type TaskStatus = "not_started" | "in_progress" | "under_review" | "completed" | "archived";

export type PriorityLabel = "critical" | "high" | "medium" | "low";

export type Recurrence = "none" | "daily" | "weekdays" | "weekly" | "biweekly" | "monthly";

export interface Course {
  id: ID;
  name: string;
  code: string;
  instructor: string;
  semester: string;
  color: string;
  description: string;
  credits: number | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: ID;
  title: string;
  description: string;
  type: TaskType;
  courseId: ID | null;
  projectId: ID | null;
  milestoneId: ID | null;
  dueDate: string | null; // yyyy-MM-dd
  dueTime: string | null; // HH:mm
  importance: number; // 1..5
  difficulty: number; // 1..5
  boost: number; // 0..100 user-defined importance boost
  estimatedMinutes: number;
  actualMinutes: number;
  progress: number; // 0..100
  status: TaskStatus;
  prevStatus: TaskStatus | null;
  manualPriority: PriorityLabel | null;
  notes: string;
  pinned: boolean;
  recurrence: Recurrence;
  plannedFor: string | null; // yyyy-MM-dd (daily planning)
  sortOrder: number;
  completedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Assignment {
  taskId: ID;
  submittedAt: string | null;
  submissionMethod: string;
  gradeWeight: number | null;
  researchNotes: string;
}

export interface Subtask {
  id: ID;
  taskId: ID;
  title: string;
  done: boolean;
  sortOrder: number;
}

export interface TaskDependency {
  taskId: ID;
  dependsOnId: ID;
}

export type ProjectStatus = "planning" | "active" | "on_hold" | "completed" | "archived";

export interface Project {
  id: ID;
  name: string;
  description: string;
  courseId: ID | null;
  startDate: string | null;
  dueDate: string | null;
  status: ProjectStatus;
  priority: PriorityLabel;
  notes: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Milestone {
  id: ID;
  projectId: ID;
  title: string;
  dueDate: string | null;
  done: boolean;
  completedAt: string | null;
  sortOrder: number;
}

export type ExamFormat =
  | "written"
  | "multiple_choice"
  | "oral"
  | "practical"
  | "online"
  | "open_book"
  | "portfolio_review"
  | "presentation"
  | "other";

export type PrepStatus = "not_started" | "in_progress" | "reviewing" | "ready";

export interface Exam {
  id: ID;
  name: string;
  courseId: ID | null;
  date: string; // yyyy-MM-dd
  time: string | null; // HH:mm
  durationMinutes: number;
  location: string;
  format: ExamFormat;
  importance: number; // 1..5
  prepStatus: PrepStatus;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExamTopic {
  id: ID;
  examId: ID;
  title: string;
  done: boolean;
  confidence: number; // 0..3
  sortOrder: number;
}

export interface Note {
  id: ID;
  title: string;
  body: string;
  courseId: ID | null;
  taskId: ID | null;
  projectId: ID | null;
  examId: ID | null;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ResourceKind = "link" | "file" | "pdf" | "reference" | "material";

export interface Resource {
  id: ID;
  kind: ResourceKind;
  title: string;
  url: string;
  filePath: string;
  courseId: ID | null;
  taskId: ID | null;
  projectId: ID | null;
  notes: string;
  createdAt: string;
}

export interface FocusSession {
  id: ID;
  taskId: ID | null;
  projectId: ID | null;
  courseId: ID | null;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  completed: boolean;
}

export type EventKind = "personal" | "study" | "class" | "other";

export interface CalendarEvent {
  id: ID;
  title: string;
  kind: EventKind;
  start: string; // ISO
  end: string; // ISO
  allDay: boolean;
  courseId: ID | null;
  examId: ID | null;
  taskId: ID | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Tag {
  id: ID;
  name: string;
  color: string;
}

export interface TaskTag {
  taskId: ID;
  tagId: ID;
}

export interface NoteTag {
  noteId: ID;
  tagId: ID;
}

export type NotificationKind = "deadline" | "exam" | "milestone" | "focus" | "system";

export interface AppNotification {
  id: ID;
  kind: NotificationKind;
  title: string;
  body: string;
  entityType: string | null;
  entityId: ID | null;
  fireAt: string;
  createdAt: string;
  read: boolean;
  dedupeKey: string;
}

export interface ThemeConfig {
  id: ID;
  name: string;
  base: string;
  mode: "light" | "dark";
  overrides: ThemeOverrides;
  createdAt: string;
}

export interface ThemeOverrides {
  accent?: string | null;
  headingFont?: string | null;
  bodyFont?: string | null;
  radius?: number | null;
  wallpaper?: string | null;
}

export interface TaskTemplate {
  id: ID;
  name: string;
  payload: Partial<Task> & { subtasks?: string[] };
  createdAt: string;
}

export interface WeeklyReview {
  id: ID;
  weekStart: string;
  wins: string;
  challenges: string;
  focusNext: string;
  createdAt: string;
  updatedAt: string;
}

export interface PriorityWeights {
  urgency: number;
  importance: number;
  workload: number;
  time: number;
  boost: number;
}

export interface Settings {
  onboarded: boolean;
  name: string;
  themeId: string;
  mode: "light" | "dark" | "system";
  customThemeId: string | null;
  accent: string | null;
  headingFont: string | null;
  bodyFont: string | null;
  fontScale: number;
  density: "compact" | "comfortable" | "spacious";
  radius: number;
  wallpaper: string;
  weeklyGoalHours: number;
  pomodoro: {
    focus: number;
    short: number;
    long: number;
    longEvery: number;
    autoStartBreaks: boolean;
    autoStartFocus: boolean;
    sound: boolean;
    notify: boolean;
  };
  weights: PriorityWeights;
  reminders: {
    enabled: boolean;
    desktop: boolean;
    taskOffsets: number[]; // minutes before due
    examOffsets: number[];
    milestoneOffsets: number[];
    focusOffsets: number[];
  };
  showQuote: boolean;
  weekStartsOn: 0 | 1;
  sidebarCollapsed: boolean;
  taskColumns: string[];
  taskView: "list" | "board" | "priority" | "calendar" | "course";
  defaultTaskMinutes: number;
  recent: { type: EntityType; id: ID; at: string }[];
}

export type EntityType = "task" | "project" | "exam" | "course" | "note";
