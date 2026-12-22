import { version } from "../../package.json";
import type {
  EventKind,
  ExamFormat,
  PrepStatus,
  PriorityLabel,
  ProjectStatus,
  Recurrence,
  ResourceKind,
  Settings,
  TaskStatus,
  TaskType,
} from "./types";

export const APP_VERSION: string = version;

export const TASK_TYPES: { value: TaskType; label: string; short: string }[] = [
  { value: "assignment", label: "Assignment", short: "Assignment" },
  { value: "essay", label: "Essay", short: "Essay" },
  { value: "research", label: "Research", short: "Research" },
  { value: "presentation", label: "Presentation", short: "Presentation" },
  { value: "exam_prep", label: "Exam preparation", short: "Exam prep" },
  { value: "reading", label: "Reading", short: "Reading" },
  { value: "group_project", label: "Group project", short: "Group" },
  { value: "personal", label: "Personal task", short: "Personal" },
  { value: "other", label: "Other", short: "Other" },
];
export const ASSIGNMENT_TYPES: TaskType[] = ["assignment", "essay", "research", "presentation", "group_project", "reading", "other"];
export const taskTypeLabel = (t: TaskType) => TASK_TYPES.find((x) => x.value === t)?.label ?? t;

export const TASK_STATUSES: { value: TaskStatus; label: string }[] = [
  { value: "not_started", label: "Not started" },
  { value: "in_progress", label: "In progress" },
  { value: "under_review", label: "Under review" },
  { value: "completed", label: "Completed" },
  { value: "archived", label: "Archived" },
];
export const statusLabel = (s: TaskStatus) => TASK_STATUSES.find((x) => x.value === s)?.label ?? s;
export const BOARD_STATUSES: TaskStatus[] = ["not_started", "in_progress", "under_review", "completed"];

export const PRIORITIES: { value: PriorityLabel; label: string }[] = [
  { value: "critical", label: "Critical" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];
export const priorityLabel = (p: PriorityLabel) => PRIORITIES.find((x) => x.value === p)?.label ?? p;

export const PROJECT_STATUSES: { value: ProjectStatus; label: string }[] = [
  { value: "planning", label: "Planning" },
  { value: "active", label: "Active" },
  { value: "on_hold", label: "On hold" },
  { value: "completed", label: "Completed" },
  { value: "archived", label: "Archived" },
];

export const EXAM_FORMATS: { value: ExamFormat; label: string }[] = [
  { value: "written", label: "Written" },
  { value: "multiple_choice", label: "Multiple choice" },
  { value: "oral", label: "Oral" },
  { value: "practical", label: "Practical" },
  { value: "online", label: "Online" },
  { value: "open_book", label: "Open book" },
  { value: "portfolio_review", label: "Portfolio review" },
  { value: "presentation", label: "Presentation / crit" },
  { value: "other", label: "Other" },
];

export const PREP_STATUSES: { value: PrepStatus; label: string }[] = [
  { value: "not_started", label: "Not started" },
  { value: "in_progress", label: "Studying" },
  { value: "reviewing", label: "Reviewing" },
  { value: "ready", label: "Ready" },
];

export const RECURRENCES: { value: Recurrence; label: string }[] = [
  { value: "none", label: "Does not repeat" },
  { value: "daily", label: "Every day" },
  { value: "weekdays", label: "Every weekday" },
  { value: "weekly", label: "Every week" },
  { value: "biweekly", label: "Every two weeks" },
  { value: "monthly", label: "Every month" },
];

export const EVENT_KINDS: { value: EventKind; label: string }[] = [
  { value: "study", label: "Study session" },
  { value: "class", label: "Class" },
  { value: "personal", label: "Personal" },
  { value: "other", label: "Other" },
];

export const RESOURCE_KINDS: { value: ResourceKind; label: string }[] = [
  { value: "link", label: "Link" },
  { value: "reference", label: "Research reference" },
  { value: "pdf", label: "PDF" },
  { value: "material", label: "Course material" },
  { value: "file", label: "File" },
];

/** Curated course palette: muted, editorial, distinguishable in all themes. */
export const COURSE_COLORS = [
  "#B4835A", // caramel
  "#7D8F69", // sage
  "#7B6FA8", // violet
  "#B56576", // rose
  "#5D8AA8", // steel blue
  "#C49A3C", // ochre
  "#6B9080", // eucalyptus
  "#9C6B98", // orchid
  "#8C5A4A", // terracotta
  "#4F6D7A", // slate teal
  "#A3A15B", // olive
  "#C27C6B", // clay
];

export const COLOR_NAMES = ["Caramel", "Sage", "Violet", "Rose", "Steel blue", "Ochre", "Eucalyptus", "Orchid", "Terracotta", "Slate teal", "Olive", "Clay"];

export const TYPE_COLORS: Record<TaskType, string> = {
  assignment: "#B4835A",
  essay: "#9C6B98",
  research: "#5D8AA8",
  presentation: "#C49A3C",
  exam_prep: "#B56576",
  reading: "#7D8F69",
  group_project: "#7B6FA8",
  personal: "#6B9080",
  other: "#8A8178",
};

export const QUOTES: { text: string; by: string }[] = [
  { text: "We are what we repeatedly do. Excellence, then, is not an act, but a habit.", by: "Will Durant" },
  { text: "Less, but better.", by: "Dieter Rams" },
  { text: "The details are not the details. They make the design.", by: "Charles Eames" },
  { text: "Done is better than perfect.", by: "Sheryl Sandberg" },
  { text: "You do not rise to the level of your goals. You fall to the level of your systems.", by: "James Clear" },
  { text: "Study hard what interests you the most in the most undisciplined, irreverent and original manner possible.", by: "Richard Feynman" },
  { text: "Small deeds done are better than great deeds planned.", by: "Peter Marshall" },
  { text: "Focus is a matter of deciding what things you're not going to do.", by: "John Carmack" },
];

export const ALL_TASK_COLUMNS = [
  { id: "course", label: "Course" },
  { id: "type", label: "Type" },
  { id: "due", label: "Due" },
  { id: "priority", label: "Priority" },
  { id: "estimate", label: "Estimate" },
  { id: "status", label: "Status" },
  { id: "progress", label: "Progress" },
  { id: "difficulty", label: "Difficulty" },
  { id: "tags", label: "Tags" },
] as const;

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false,
  name: "",
  themeId: "vanilla",
  mode: "light",
  customThemeId: null,
  accent: null,
  headingFont: null,
  bodyFont: null,
  fontScale: 1,
  density: "comfortable",
  radius: 10,
  wallpaper: "none",
  weeklyGoalHours: 12,
  pomodoro: {
    focus: 25,
    short: 5,
    long: 15,
    longEvery: 4,
    autoStartBreaks: false,
    autoStartFocus: false,
    sound: true,
    notify: true,
  },
  weights: { urgency: 35, importance: 25, workload: 15, time: 10, boost: 15 },
  reminders: {
    enabled: true,
    desktop: true,
    taskOffsets: [1440, 120],
    examOffsets: [4320, 1440],
    milestoneOffsets: [1440],
    focusOffsets: [10],
  },
  showQuote: true,
  weekStartsOn: 1,
  sidebarCollapsed: false,
  taskColumns: ["course", "due", "priority", "estimate", "status", "progress"],
  taskView: "list",
  defaultTaskMinutes: 60,
  recent: [],
};

export const REMINDER_CHOICES: { value: number; label: string }[] = [
  { value: 10, label: "10 minutes before" },
  { value: 30, label: "30 minutes before" },
  { value: 60, label: "1 hour before" },
  { value: 120, label: "2 hours before" },
  { value: 360, label: "6 hours before" },
  { value: 1440, label: "1 day before" },
  { value: 2880, label: "2 days before" },
  { value: 4320, label: "3 days before" },
  { value: 10080, label: "1 week before" },
];
