// Application data store. Everything is loaded from SQLite on startup and kept
// in memory; every mutation is written through to the database immediately
// (automatic saving). On a write failure the store reloads from disk so the UI
// never shows data that was not persisted.

import { create } from "zustand";
import { addMinutes, format } from "date-fns";
import * as repo from "@/data/repo";
import type { TableKey } from "@/data/schema";
import { DEFAULT_SETTINGS, COURSE_COLORS } from "@/lib/constants";
import { buildRevisionPlan, nextOccurrence } from "@/lib/planning";
import type {
  AppNotification,
  Assignment,
  CalendarEvent,
  Course,
  EntityType,
  Exam,
  ExamTopic,
  FocusSession,
  Milestone,
  Note,
  NoteTag,
  Project,
  Resource,
  Settings,
  Subtask,
  Tag,
  Task,
  TaskDependency,
  TaskStatus,
  TaskTag,
  TaskTemplate,
  ThemeConfig,
  WeeklyReview,
} from "@/lib/types";
import { isOpen } from "@/lib/priority";
import { isDone } from "@/lib/stats";
import { nowISO, plural, todayKey, uid } from "@/lib/utils";
import { toast, useUI } from "./ui";

export interface DataState {
  ready: boolean;
  error: string | null;
  settings: Settings;
  courses: Course[];
  tasks: Task[];
  assignments: Assignment[];
  subtasks: Subtask[];
  dependencies: TaskDependency[];
  projects: Project[];
  milestones: Milestone[];
  exams: Exam[];
  examTopics: ExamTopic[];
  notes: Note[];
  resources: Resource[];
  focusSessions: FocusSession[];
  events: CalendarEvent[];
  tags: Tag[];
  taskTags: TaskTag[];
  noteTags: NoteTag[];
  notifications: AppNotification[];
  themeConfigs: ThemeConfig[];
  templates: TaskTemplate[];
  reviews: WeeklyReview[];
}

type Collections = Omit<DataState, "ready" | "error" | "settings">;

const EMPTY: Collections = {
  courses: [], tasks: [], assignments: [], subtasks: [], dependencies: [], projects: [], milestones: [], exams: [],
  examTopics: [], notes: [], resources: [], focusSessions: [], events: [], tags: [], taskTags: [], noteTags: [],
  notifications: [], themeConfigs: [], templates: [], reviews: [],
};

export const useData = create<DataState>(() => ({ ready: false, error: null, settings: DEFAULT_SETTINGS, ...EMPTY }));

const get = () => useData.getState();
const set = (p: Partial<DataState>) => useData.setState(p);

function mergeSettings(saved: Partial<Settings> | null): Settings {
  const s = saved ?? {};
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    pomodoro: { ...DEFAULT_SETTINGS.pomodoro, ...(s.pomodoro ?? {}) },
    weights: { ...DEFAULT_SETTINGS.weights, ...(s.weights ?? {}) },
    reminders: { ...DEFAULT_SETTINGS.reminders, ...(s.reminders ?? {}) },
  };
}

async function loadCollections(): Promise<Collections> {
  const [
    courses, tasks, assignments, subtasks, dependencies, projects, milestones, exams, examTopics, notes, resources,
    focusSessions, events, tags, taskTags, noteTags, notifications, themeConfigs, templates, reviews,
  ] = await Promise.all([
    repo.selectAll<Course>("courses"),
    repo.selectAll<Task>("tasks"),
    repo.selectAll<Assignment>("assignments"),
    repo.selectAll<Subtask>("subtasks"),
    repo.selectAll<TaskDependency>("dependencies"),
    repo.selectAll<Project>("projects"),
    repo.selectAll<Milestone>("milestones"),
    repo.selectAll<Exam>("exams"),
    repo.selectAll<ExamTopic>("examTopics"),
    repo.selectAll<Note>("notes"),
    repo.selectAll<Resource>("resources"),
    repo.selectAll<FocusSession>("focusSessions"),
    repo.selectAll<CalendarEvent>("events"),
    repo.selectAll<Tag>("tags"),
    repo.selectAll<TaskTag>("taskTags"),
    repo.selectAll<NoteTag>("noteTags"),
    repo.selectAll<AppNotification>("notifications"),
    repo.selectAll<ThemeConfig>("themeConfigs"),
    repo.selectAll<TaskTemplate>("templates"),
    repo.selectAll<WeeklyReview>("reviews"),
  ]);
  return {
    courses, tasks, assignments, subtasks, dependencies, projects, milestones, exams, examTopics, notes, resources,
    focusSessions, events, tags, taskTags, noteTags, notifications, themeConfigs, templates, reviews,
  };
}

let opening: Promise<void> | null = null;

/** Opens the database and loads everything. Concurrent calls share one attempt. */
export function initData(driver?: Parameters<typeof repo.openDatabase>[0]): Promise<void> {
  opening ??= open(driver).finally(() => (opening = null));
  return opening;
}

async function open(driver?: Parameters<typeof repo.openDatabase>[0]) {
  try {
    await repo.openDatabase(driver);
    const [collections, saved] = await Promise.all([loadCollections(), repo.getPref<Partial<Settings>>("settings")]);
    set({ ...collections, settings: mergeSettings(saved), ready: true, error: null });
  } catch (e) {
    console.error(e);
    set({ error: e instanceof Error ? e.message : String(e), ready: false });
  }
}

export async function reload() {
  const [collections, saved] = await Promise.all([loadCollections(), repo.getPref<Partial<Settings>>("settings")]);
  set({ ...collections, settings: mergeSettings(saved) });
}

/** Runs a DB write; on failure informs the user and resyncs from disk. */
async function write(fn: () => Promise<unknown>, failMsg = "Couldn't save your change") {
  try {
    await fn();
  } catch (e) {
    console.error(e);
    toast({ title: failMsg, description: e instanceof Error ? e.message : String(e), tone: "error" });
    await reload().catch(() => undefined);
    throw e;
  }
}
const quiet = (p: Promise<unknown>) => p.catch(() => undefined);

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export function updateSettings(patch: Partial<Settings>) {
  const next = mergeSettings({ ...get().settings, ...patch });
  set({ settings: next });
  return quiet(write(() => repo.setPref("settings", next), "Couldn't save settings"));
}

/** Changes part of the current look. A saved theme that is in use stays as it was saved, and becomes an unsaved variation. */
export function restyle(patch: Partial<Settings>) {
  const s = get().settings;
  const saved = get().themeConfigs.find((t) => t.id === s.customThemeId);
  if (!saved) return updateSettings(patch);
  const o = saved.overrides;
  return updateSettings({ themeId: saved.base, accent: o.accent ?? null, headingFont: o.headingFont ?? null, bodyFont: o.bodyFont ?? null, radius: o.radius ?? s.radius, wallpaper: o.wallpaper ?? s.wallpaper, mode: s.mode === "system" ? "system" : saved.mode, customThemeId: null, ...patch });
}

export function trackRecent(type: EntityType, id: string) {
  const s = get().settings;
  const recent = [{ type, id, at: nowISO() }, ...s.recent.filter((r) => !(r.type === type && r.id === id))].slice(0, 12);
  return updateSettings({ recent });
}

// ---------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------

export async function addCourse(input: Partial<Course> & { name: string }): Promise<Course> {
  const used = new Set(get().courses.map((c) => c.color));
  const course: Course = {
    id: uid(), code: "", instructor: "", semester: "", description: "", credits: null, archived: false,
    color: COURSE_COLORS.find((c) => !used.has(c)) ?? COURSE_COLORS[get().courses.length % COURSE_COLORS.length],
    createdAt: nowISO(), updatedAt: nowISO(), ...input,
  };
  set({ courses: [...get().courses, course] });
  await write(() => repo.insert("courses", course));
  return course;
}

export async function updateCourse(id: string, patch: Partial<Course>) {
  const p = { ...patch, updatedAt: nowISO() };
  set({ courses: get().courses.map((c) => (c.id === id ? { ...c, ...p } : c)) });
  await write(() => repo.update("courses", id, p));
}

export async function deleteCourse(id: string) {
  await write(() => repo.remove("courses", { id }));
  await reload();
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

export function newTask(input: Partial<Task> = {}): Task {
  const ts = nowISO();
  const { id, ...rest } = input;
  input = rest;
  return {
    id: id || uid(), title: "Untitled task", description: "", type: "other", courseId: null, projectId: null, milestoneId: null,
    dueDate: null, dueTime: null, importance: 3, difficulty: 3, boost: 0,
    estimatedMinutes: get().settings.defaultTaskMinutes, actualMinutes: 0, progress: 0, status: "not_started",
    prevStatus: null, manualPriority: null, notes: "", pinned: false, recurrence: "none", plannedFor: null,
    sortOrder: Date.now(), completedAt: null, archivedAt: null, createdAt: ts, updatedAt: ts, ...input,
  } as Task;
}

export async function addTask(
  input: Partial<Task> & { title: string },
  extras: { subtasks?: string[]; tagIds?: string[]; assignment?: Partial<Assignment> | boolean } = {},
): Promise<Task> {
  const task = newTask(input);
  task.title = task.title.trim().slice(0, 300) || "Untitled task";
  const subs: Subtask[] = (extras.subtasks ?? []).filter(Boolean).map((t, i) => ({ id: uid(), taskId: task.id, title: t, done: false, sortOrder: i }));
  const tts: TaskTag[] = (extras.tagIds ?? []).map((tagId) => ({ taskId: task.id, tagId }));
  const asg: Assignment | null = extras.assignment
    ? { submittedAt: null, submissionMethod: "", gradeWeight: null, researchNotes: "", ...(typeof extras.assignment === "object" ? extras.assignment : {}), taskId: task.id }
    : null;
  set({
    tasks: [...get().tasks, task],
    subtasks: [...get().subtasks, ...subs],
    taskTags: [...get().taskTags, ...tts],
    assignments: asg ? [...get().assignments, asg] : get().assignments,
  });
  await write(() =>
    repo.saveMany([
      ["tasks", task],
      ...subs.map((s): [TableKey, object] => ["subtasks", s]),
      ...tts.map((t): [TableKey, object] => ["taskTags", t]),
      ...(asg ? [["assignments", asg] as [TableKey, object]] : []),
    ]),
  );
  return task;
}

/** Saves a change to a task. Returns the next occurrence when finishing a repeating task creates one. */
export async function updateTask(id: string, patch: Partial<Task>): Promise<Task | undefined> {
  const before = get().tasks.find((t) => t.id === id);
  if (!before) return;
  let next: Task | undefined;
  // Finished work that was archived is still finished: bringing it back changes nothing about when.
  const wasDone = isDone(before);
  const p: Partial<Task> = { ...patch, updatedAt: nowISO() };

  if (patch.status && patch.status !== before.status) {
    if (patch.status === "completed") {
      p.completedAt = (wasDone && before.completedAt) || nowISO();
      p.progress = 100;
      if (before.status !== "archived") p.prevStatus = before.status;
    } else if (wasDone && patch.status !== "archived") {
      p.completedAt = null;
      if (patch.progress === undefined && before.progress === 100) p.progress = reopenedProgress(id);
    }
    if (patch.status === "archived") {
      p.archivedAt = nowISO();
      p.prevStatus = before.status;
    } else if (before.status === "archived") {
      p.archivedAt = null;
    }
    if (patch.status === "in_progress" && before.progress === 0 && patch.progress === undefined) p.progress = 5;
  }
  if (patch.progress !== undefined && patch.status === undefined) {
    if (patch.progress >= 100 && before.status !== "completed") {
      p.status = "completed";
      p.completedAt = nowISO();
      p.prevStatus = before.status;
    } else if (patch.progress < 100 && before.status === "completed") {
      p.status = "in_progress";
      p.completedAt = null;
    } else if (patch.progress > 0 && before.status === "not_started") {
      p.status = "in_progress";
    }
  }

  set({ tasks: get().tasks.map((t) => (t.id === id ? { ...t, ...p } : t)) });
  await write(() => repo.update("tasks", id, p));

  // Recurring tasks: spawn the next occurrence when completed.
  const after = { ...before, ...p };
  if (p.status === "completed" && !wasDone && before.recurrence !== "none" && before.dueDate) {
    // Finishing late skips the dates that have already gone by.
    const nextDue = nextOccurrence(before.dueDate, before.recurrence, todayKey());
    // Reopening a task and finishing it again must not add a second copy.
    const exists = get().tasks.some((t) => t.id !== id && isOpen(t) && t.title === before.title && t.recurrence === before.recurrence && t.courseId === before.courseId && t.dueDate === nextDue);
    if (nextDue && !exists) {
      const subs = get().subtasks.filter((s) => s.taskId === id).map((s) => s.title);
      const tagIds = get().taskTags.filter((t) => t.taskId === id).map((t) => t.tagId);
      const asg = get().assignments.find((a) => a.taskId === id);
      next = await addTask(
        {
          ...after, id: undefined as never, dueDate: nextDue, status: "not_started", progress: 0, actualMinutes: 0,
          completedAt: null, archivedAt: null, prevStatus: null, plannedFor: null, createdAt: nowISO(), updatedAt: nowISO(),
        },
        { subtasks: subs, tagIds, assignment: asg ? { ...asg, submittedAt: null, researchNotes: "" } : undefined },
      );
      toast({ title: "Next occurrence scheduled", description: `“${before.title}” is due again ${format(new Date(nextDue + "T00:00"), "EEE d MMM")}.` });
    }
  }
  if (p.status === "completed" && !wasDone && before.projectId) checkProjectCompletion(before.projectId);
  return next;
}

/** A reopened task goes back to what its steps say, or to nearly done. */
function reopenedProgress(id: string) {
  const subs = get().subtasks.filter((s) => s.taskId === id);
  const open = subs.filter((s) => !s.done).length;
  return open ? Math.round(((subs.length - open) / subs.length) * 100) : 90;
}

/** Runs a change on some tasks and offers to put them back exactly as they were. */
async function undoable(ids: string[], title: string, patch: (t: Task) => Partial<Task>, description?: string) {
  const before = get().tasks.filter((t) => ids.includes(t.id));
  const created: Task[] = [];
  for (const t of before) {
    const next = await updateTask(t.id, patch(t));
    if (next) created.push(next);
  }
  toast({
    title,
    description,
    tone: "success",
    action: {
      label: "Undo",
      onClick: async () => {
        const back = new Map(before.map((t) => [t.id, t]));
        const drop = new Set(created.map((t) => t.id));
        await quiet(write(async () => {
          for (const id of drop) await repo.remove("tasks", { id });
          for (const t of before) await repo.update("tasks", t.id, t);
        }, "Couldn't undo"));
        if (drop.size) await reload();
        else set({ tasks: get().tasks.map((t) => back.get(t.id) ?? t) });
      },
    },
  });
}

export function setTaskStatus(id: string, status: TaskStatus) {
  return updateTask(id, { status });
}

export function toggleTaskComplete(id: string) {
  const t = get().tasks.find((x) => x.id === id);
  if (!t) return;
  if (t.status !== "completed") return undoable([id], "Task completed", () => ({ status: "completed" }), t.title);
  return updateTask(id, { status: t.prevStatus && t.prevStatus !== "completed" && t.prevStatus !== "archived" ? t.prevStatus : "in_progress" });
}

export async function duplicateTask(id: string) {
  const t = get().tasks.find((x) => x.id === id);
  if (!t) return;
  const subs = get().subtasks.filter((s) => s.taskId === id).sort((a, b) => a.sortOrder - b.sortOrder).map((s) => s.title);
  const tagIds = get().taskTags.filter((x) => x.taskId === id).map((x) => x.tagId);
  const asg = get().assignments.find((a) => a.taskId === id);
  const copy = await addTask(
    {
      ...t, id: undefined as never, title: `${t.title} (copy)`, status: "not_started", progress: 0, actualMinutes: 0,
      completedAt: null, archivedAt: null, prevStatus: null, createdAt: nowISO(), updatedAt: nowISO(),
    },
    { subtasks: subs, tagIds, assignment: asg ? { ...asg, submittedAt: null } : undefined },
  );
  toast({ title: "Task duplicated", description: copy.title, tone: "success" });
  return copy;
}

export function archiveTask(id: string) {
  return undoable([id], "Task archived", () => ({ status: "archived" }), get().tasks.find((t) => t.id === id)?.title);
}

export function unarchiveTask(id: string) {
  const t = get().tasks.find((x) => x.id === id);
  const prev = t?.prevStatus && t.prevStatus !== "archived" ? t.prevStatus : "not_started";
  return updateTask(id, { status: prev });
}

interface TaskBundle {
  task: Task;
  subtasks: Subtask[];
  taskTags: TaskTag[];
  assignment?: Assignment;
  resources: Resource[];
  dependencies: TaskDependency[];
  events: CalendarEvent[];
  noteIds: string[];
  sessionIds: string[];
}

function bundleFor(id: string): TaskBundle | null {
  const s = get();
  const task = s.tasks.find((t) => t.id === id);
  if (!task) return null;
  return {
    task,
    subtasks: s.subtasks.filter((x) => x.taskId === id),
    taskTags: s.taskTags.filter((x) => x.taskId === id),
    assignment: s.assignments.find((a) => a.taskId === id),
    resources: s.resources.filter((r) => r.taskId === id),
    dependencies: s.dependencies.filter((d) => d.taskId === id || d.dependsOnId === id),
    events: s.events.filter((e) => e.taskId === id),
    noteIds: s.notes.filter((n) => n.taskId === id).map((n) => n.id),
    sessionIds: s.focusSessions.filter((f) => f.taskId === id).map((f) => f.id),
  };
}

async function restoreBundle(b: TaskBundle) {
  await repo.saveMany([
    ["tasks", b.task],
    ...b.subtasks.map((s): [TableKey, object] => ["subtasks", s]),
    ...(b.assignment ? [["assignments", b.assignment] as [TableKey, object]] : []),
    ...b.resources.map((r): [TableKey, object] => ["resources", r]),
  ], "INSERT OR REPLACE");
  for (const t of b.taskTags) await quiet(repo.upsert("taskTags", t));
  for (const d of b.dependencies) await quiet(repo.upsert("dependencies", d));
  for (const e of b.events) await repo.upsert("events", e);
  for (const id of b.noteIds) await repo.update("notes", id, { taskId: b.task.id });
  for (const id of b.sessionIds) await repo.update("focusSessions", id, { taskId: b.task.id });
}

/** Deletes tasks with an Undo affordance. */
export async function deleteTasks(ids: string[]) {
  const bundles = ids.map(bundleFor).filter(Boolean) as TaskBundle[];
  if (!bundles.length) return;
  await write(async () => {
    for (const id of ids) await repo.remove("tasks", { id });
  });
  await reload();
  toast({
    title: bundles.length === 1 ? "Task deleted" : `${bundles.length} tasks deleted`,
    description: bundles.length === 1 ? bundles[0].task.title : undefined,
    action: {
      label: "Undo",
      onClick: async () => {
        await write(async () => {
          for (const b of bundles) await restoreBundle(b);
        }, "Couldn't restore");
        await reload();
        toast({ title: "Restored", tone: "success" });
      },
    },
  });
}

export const deleteTask = (id: string) => deleteTasks([id]);

export async function bulkUpdateTasks(ids: string[], patch: Partial<Task>) {
  await undoable(ids, `Updated ${plural(ids.length, "task")}`, () => patch);
}

// Subtasks ------------------------------------------------------------------

function syncProgressFromSubtasks(taskId: string) {
  const subs = get().subtasks.filter((s) => s.taskId === taskId);
  const task = get().tasks.find((t) => t.id === taskId);
  if (!subs.length || !task || task.status === "archived") return;
  const pct = Math.round((subs.filter((s) => s.done).length / subs.length) * 100);
  if (pct !== task.progress) return updateTask(taskId, { progress: pct });
}

export async function addSubtask(taskId: string, title: string) {
  const sub: Subtask = { id: uid(), taskId, title: title.trim().slice(0, 300), done: false, sortOrder: Date.now() };
  if (!sub.title) return;
  set({ subtasks: [...get().subtasks, sub] });
  await write(() => repo.insert("subtasks", sub));
  await syncProgressFromSubtasks(taskId);
}

export async function updateSubtask(id: string, patch: Partial<Subtask>) {
  const sub = get().subtasks.find((s) => s.id === id);
  if (!sub) return;
  set({ subtasks: get().subtasks.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  await write(() => repo.update("subtasks", id, patch));
  if (patch.done !== undefined) await syncProgressFromSubtasks(sub.taskId);
}

export async function deleteSubtask(id: string) {
  const sub = get().subtasks.find((s) => s.id === id);
  set({ subtasks: get().subtasks.filter((s) => s.id !== id) });
  await write(() => repo.remove("subtasks", { id }));
  if (sub) await syncProgressFromSubtasks(sub.taskId);
}

export async function reorderSubtasks(taskId: string, orderedIds: string[]) {
  const map = new Map(orderedIds.map((id, i) => [id, i]));
  set({ subtasks: get().subtasks.map((s) => (s.taskId === taskId && map.has(s.id) ? { ...s, sortOrder: map.get(s.id)! } : s)) });
  await write(async () => {
    for (const [id, i] of map) await repo.update("subtasks", id, { sortOrder: i });
  });
}

// Dependencies ----------------------------------------------------------------

function wouldCycle(taskId: string, dependsOnId: string) {
  const deps = get().dependencies;
  const stack = [dependsOnId];
  const seen = new Set<string>();
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === taskId) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    deps.filter((d) => d.taskId === cur).forEach((d) => stack.push(d.dependsOnId));
  }
  return false;
}

export async function addDependency(taskId: string, dependsOnId: string) {
  if (taskId === dependsOnId) return;
  if (get().dependencies.some((d) => d.taskId === taskId && d.dependsOnId === dependsOnId)) return;
  if (wouldCycle(taskId, dependsOnId)) {
    toast({ title: "That would create a loop", description: "A task can't (indirectly) depend on itself.", tone: "error" });
    return;
  }
  const dep = { taskId, dependsOnId };
  set({ dependencies: [...get().dependencies, dep] });
  await write(() => repo.insert("dependencies", dep));
}

export async function removeDependency(taskId: string, dependsOnId: string) {
  set({ dependencies: get().dependencies.filter((d) => !(d.taskId === taskId && d.dependsOnId === dependsOnId)) });
  await write(() => repo.remove("dependencies", { taskId, dependsOnId }));
}

// Assignments ------------------------------------------------------------------

export async function upsertAssignment(taskId: string, patch: Partial<Assignment>) {
  const existing = get().assignments.find((a) => a.taskId === taskId);
  const next: Assignment = { taskId, submittedAt: null, submissionMethod: "", gradeWeight: null, researchNotes: "", ...existing, ...patch };
  set({ assignments: existing ? get().assignments.map((a) => (a.taskId === taskId ? next : a)) : [...get().assignments, next] });
  await write(() => repo.upsert("assignments", next));
}

export async function submitAssignment(taskId: string, submitted = true) {
  await upsertAssignment(taskId, { submittedAt: submitted ? nowISO() : null });
  if (submitted) {
    await updateTask(taskId, { status: "completed" });
    const t = get().tasks.find((x) => x.id === taskId);
    useUI.getState().celebrate(`Submitted: ${t?.title ?? "assignment"}`);
  } else {
    await updateTask(taskId, { status: "in_progress" });
  }
}

// Tags ------------------------------------------------------------------------

export async function createTag(name: string, color = "#8A8178"): Promise<Tag | null> {
  const clean = name.trim().replace(/^#/, "").slice(0, 40);
  if (!clean) return null;
  const existing = get().tags.find((t) => t.name.toLowerCase() === clean.toLowerCase());
  if (existing) return existing;
  const tag: Tag = { id: uid(), name: clean, color };
  set({ tags: [...get().tags, tag] });
  await write(() => repo.insert("tags", tag));
  return tag;
}

export async function updateTag(id: string, patch: Partial<Tag>) {
  set({ tags: get().tags.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
  await write(() => repo.update("tags", id, patch));
}

export async function deleteTag(id: string) {
  await write(() => repo.remove("tags", { id }));
  await reload();
}

export async function setTaskTags(taskId: string, tagIds: string[]) {
  const current = get().taskTags.filter((t) => t.taskId === taskId).map((t) => t.tagId);
  const add = tagIds.filter((t) => !current.includes(t));
  const del = current.filter((t) => !tagIds.includes(t));
  set({ taskTags: [...get().taskTags.filter((t) => !(t.taskId === taskId && del.includes(t.tagId))), ...add.map((tagId) => ({ taskId, tagId }))] });
  await write(async () => {
    for (const tagId of add) await repo.insert("taskTags", { taskId, tagId });
    for (const tagId of del) await repo.remove("taskTags", { taskId, tagId });
  });
}

export async function setNoteTags(noteId: string, tagIds: string[]) {
  const current = get().noteTags.filter((t) => t.noteId === noteId).map((t) => t.tagId);
  const add = tagIds.filter((t) => !current.includes(t));
  const del = current.filter((t) => !tagIds.includes(t));
  set({ noteTags: [...get().noteTags.filter((t) => !(t.noteId === noteId && del.includes(t.tagId))), ...add.map((tagId) => ({ noteId, tagId }))] });
  await write(async () => {
    for (const tagId of add) await repo.insert("noteTags", { noteId, tagId });
    for (const tagId of del) await repo.remove("noteTags", { noteId, tagId });
  });
}

// ---------------------------------------------------------------------------
// Projects & milestones
// ---------------------------------------------------------------------------

export async function addProject(input: Partial<Project> & { name: string }): Promise<Project> {
  const ts = nowISO();
  const p: Project = {
    id: uid(), description: "", courseId: null, startDate: format(new Date(), "yyyy-MM-dd"), dueDate: null, status: "active",
    priority: "medium", notes: "", completedAt: null, createdAt: ts, updatedAt: ts, ...input,
  };
  set({ projects: [...get().projects, p] });
  await write(() => repo.insert("projects", p));
  return p;
}

export async function updateProject(id: string, patch: Partial<Project>) {
  const before = get().projects.find((p) => p.id === id);
  const p: Partial<Project> = { ...patch, updatedAt: nowISO() };
  if (patch.status === "completed" && before?.status !== "completed") p.completedAt = nowISO();
  if (patch.status && patch.status !== "completed") p.completedAt = null;
  set({ projects: get().projects.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  await write(() => repo.update("projects", id, p));
  if (patch.status === "completed" && before?.status !== "completed") useUI.getState().celebrate(`Project complete: ${before?.name}`);
}

export async function deleteProject(id: string) {
  await write(() => repo.remove("projects", { id }));
  await reload();
}

function checkProjectCompletion(projectId: string) {
  const p = get().projects.find((x) => x.id === projectId);
  if (!p || p.status === "completed") return;
  const tasks = get().tasks.filter((t) => t.projectId === projectId && t.status !== "archived");
  const ms = get().milestones.filter((m) => m.projectId === projectId);
  if (tasks.length && tasks.every((t) => t.status === "completed") && ms.every((m) => m.done)) {
    toast({
      title: "Every task in this project is done",
      description: p.name,
      tone: "success",
      action: { label: "Mark project complete", onClick: () => void updateProject(projectId, { status: "completed" }) },
    });
  }
}

export async function addMilestone(projectId: string, title: string, dueDate: string | null = null) {
  const m: Milestone = { id: uid(), projectId, title: title.trim().slice(0, 200), dueDate, done: false, completedAt: null, sortOrder: Date.now() };
  if (!m.title) return;
  set({ milestones: [...get().milestones, m] });
  await write(() => repo.insert("milestones", m));
  return m;
}

export async function updateMilestone(id: string, patch: Partial<Milestone>) {
  const before = get().milestones.find((m) => m.id === id);
  const p = { ...patch };
  if (patch.done !== undefined) p.completedAt = patch.done ? nowISO() : null;
  set({ milestones: get().milestones.map((m) => (m.id === id ? { ...m, ...p } : m)) });
  await write(() => repo.update("milestones", id, p));
  if (patch.done && before && !before.done) {
    useUI.getState().celebrate(`Milestone reached: ${before.title}`);
    checkProjectCompletion(before.projectId);
  }
}

export async function deleteMilestone(id: string) {
  await write(() => repo.remove("milestones", { id }));
  await reload();
}

// ---------------------------------------------------------------------------
// Exams & topics
// ---------------------------------------------------------------------------

export async function addExam(input: Partial<Exam> & { name: string; date: string }, topics: string[] = []): Promise<Exam> {
  const ts = nowISO();
  const e: Exam = {
    id: uid(), courseId: null, time: null, durationMinutes: 120, location: "", format: "written", importance: 4,
    prepStatus: "not_started", notes: "", archived: false, createdAt: ts, updatedAt: ts, ...input,
  };
  const ts2: ExamTopic[] = topics.filter(Boolean).map((t, i) => ({ id: uid(), examId: e.id, title: t, done: false, confidence: 0, sortOrder: i }));
  set({ exams: [...get().exams, e], examTopics: [...get().examTopics, ...ts2] });
  await write(() => repo.saveMany([["exams", e], ...ts2.map((t): [TableKey, object] => ["examTopics", t])]));
  return e;
}

export async function updateExam(id: string, patch: Partial<Exam>) {
  const p = { ...patch, updatedAt: nowISO() };
  set({ exams: get().exams.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  await write(() => repo.update("exams", id, p));
}

export async function deleteExam(id: string) {
  await write(() => repo.remove("exams", { id }));
  await reload();
}

function syncPrepStatus(examId: string) {
  const topics = get().examTopics.filter((t) => t.examId === examId);
  const exam = get().exams.find((e) => e.id === examId);
  if (!exam || !topics.length) return;
  const done = topics.filter((t) => t.done).length;
  const status = done === 0 ? (exam.prepStatus === "not_started" ? "not_started" : exam.prepStatus) : done === topics.length ? "ready" : "in_progress";
  if (status !== exam.prepStatus && !(exam.prepStatus === "reviewing" && status === "in_progress")) return updateExam(examId, { prepStatus: status });
}

export async function addExamTopic(examId: string, title: string) {
  const t: ExamTopic = { id: uid(), examId, title: title.trim().slice(0, 200), done: false, confidence: 0, sortOrder: Date.now() };
  if (!t.title) return;
  set({ examTopics: [...get().examTopics, t] });
  await write(() => repo.insert("examTopics", t));
  await syncPrepStatus(examId);
}

export async function updateExamTopic(id: string, patch: Partial<ExamTopic>) {
  const t = get().examTopics.find((x) => x.id === id);
  set({ examTopics: get().examTopics.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  await write(() => repo.update("examTopics", id, patch));
  if (t && patch.done !== undefined) await syncPrepStatus(t.examId);
}

export async function deleteExamTopic(id: string) {
  const t = get().examTopics.find((x) => x.id === id);
  set({ examTopics: get().examTopics.filter((x) => x.id !== id) });
  await write(() => repo.remove("examTopics", { id }));
  if (t) await syncPrepStatus(t.examId);
}

/** Writes a revision plan for an exam into the calendar as study sessions. */
export async function scheduleRevisionPlan(examId: string, startHour = 17, minutesPerTopic = 45) {
  const exam = get().exams.find((e) => e.id === examId);
  if (!exam) return 0;
  const topics = get().examTopics.filter((t) => t.examId === examId);
  const plan = buildRevisionPlan(exam, topics);
  // Replace previous auto-generated revision sessions for this exam that are in the future.
  const now = new Date();
  const old = get().events.filter((e) => e.examId === examId && e.kind === "study" && new Date(e.start) >= now);
  await write(async () => {
    for (const e of old) await repo.remove("events", { id: e.id });
  });
  let count = 0;
  for (const slot of plan) {
    const start = new Date(`${slot.date}T${String(startHour).padStart(2, "0")}:00`);
    const startAt = start < now ? addMinutes(now, 15 - (now.getMinutes() % 15)) : start;
    const end = addMinutes(startAt, Math.max(30, slot.topics.length * minutesPerTopic));
    await addEvent({
      title: `Revise: ${slot.topics.map((t) => t.title).join(", ")}`,
      kind: "study",
      start: startAt.toISOString(),
      end: end.toISOString(),
      courseId: exam.courseId,
      examId: exam.id,
      notes: `Revision for ${exam.name}`,
    });
    count++;
  }
  return count;
}

// ---------------------------------------------------------------------------
// Notes & resources
// ---------------------------------------------------------------------------

export async function addNote(input: Partial<Note> = {}): Promise<Note> {
  const ts = nowISO();
  const n: Note = { id: uid(), title: "", body: "", courseId: null, taskId: null, projectId: null, examId: null, pinned: false, createdAt: ts, updatedAt: ts, ...input };
  set({ notes: [...get().notes, n] });
  await write(() => repo.insert("notes", n));
  return n;
}

export async function updateNote(id: string, patch: Partial<Note>) {
  const p = { ...patch, updatedAt: nowISO() };
  set({ notes: get().notes.map((n) => (n.id === id ? { ...n, ...p } : n)) });
  await write(() => repo.update("notes", id, p));
}

export async function deleteNote(id: string) {
  const note = get().notes.find((n) => n.id === id);
  const tags = get().noteTags.filter((t) => t.noteId === id);
  await write(() => repo.remove("notes", { id }));
  await reload();
  if (note)
    toast({
      title: "Note deleted",
      description: note.title || "Untitled note",
      action: {
        label: "Undo",
        onClick: async () => {
          await repo.upsert("notes", note);
          for (const t of tags) await quiet(repo.upsert("noteTags", t));
          await reload();
        },
      },
    });
}

export async function addResource(input: Partial<Resource> & { title: string }): Promise<Resource> {
  const r: Resource = { id: uid(), kind: "link", url: "", filePath: "", courseId: null, taskId: null, projectId: null, notes: "", createdAt: nowISO(), ...input };
  set({ resources: [...get().resources, r] });
  await write(() => repo.insert("resources", r));
  return r;
}

export async function updateResource(id: string, patch: Partial<Resource>) {
  set({ resources: get().resources.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  await write(() => repo.update("resources", id, patch));
}

export async function deleteResource(id: string) {
  set({ resources: get().resources.filter((r) => r.id !== id) });
  await write(() => repo.remove("resources", { id }));
}

// ---------------------------------------------------------------------------
// Focus sessions
// ---------------------------------------------------------------------------

export async function recordFocusSession(input: Omit<FocusSession, "id">) {
  if (input.durationSeconds < 60) return null; // ignore accidental sub-minute sessions
  const f: FocusSession = { id: uid(), ...input };
  set({ focusSessions: [...get().focusSessions, f] });
  await write(() => repo.insert("focusSessions", f));
  if (f.taskId) {
    const t = get().tasks.find((x) => x.id === f.taskId);
    if (t) await updateTask(t.id, { actualMinutes: t.actualMinutes + Math.round(f.durationSeconds / 60) });
  }
  return f;
}

export async function deleteFocusSession(id: string) {
  set({ focusSessions: get().focusSessions.filter((f) => f.id !== id) });
  await write(() => repo.remove("focusSessions", { id }));
}

// ---------------------------------------------------------------------------
// Calendar events
// ---------------------------------------------------------------------------

export async function addEvent(input: Partial<CalendarEvent> & { title: string; start: string; end: string }) {
  const ts = nowISO();
  const e: CalendarEvent = { id: uid(), kind: "personal", allDay: false, courseId: null, examId: null, taskId: null, notes: "", createdAt: ts, updatedAt: ts, ...input };
  set({ events: [...get().events, e] });
  await write(() => repo.insert("events", e));
  return e;
}

export async function updateEvent(id: string, patch: Partial<CalendarEvent>) {
  const p = { ...patch, updatedAt: nowISO() };
  set({ events: get().events.map((e) => (e.id === id ? { ...e, ...p } : e)) });
  await write(() => repo.update("events", id, p));
}

export async function deleteEvent(id: string) {
  const ev = get().events.find((e) => e.id === id);
  set({ events: get().events.filter((e) => e.id !== id) });
  await write(() => repo.remove("events", { id }));
  if (ev)
    toast({
      title: "Event deleted",
      description: ev.title,
      action: { label: "Undo", onClick: async () => { await repo.upsert("events", ev); await reload(); } },
    });
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export async function pushNotification(n: Omit<AppNotification, "id" | "createdAt" | "read">): Promise<AppNotification | null> {
  if (get().notifications.some((x) => x.dedupeKey === n.dedupeKey)) return null;
  const full: AppNotification = { ...n, id: uid(), createdAt: nowISO(), read: false };
  set({ notifications: [...get().notifications, full] });
  try {
    await repo.insert("notifications", full);
  } catch {
    return null; // unique dedupe key hit from another window/session
  }
  return full;
}

export async function markNotificationRead(id: string, read = true) {
  set({ notifications: get().notifications.map((n) => (n.id === id ? { ...n, read } : n)) });
  await write(() => repo.update("notifications", id, { read }));
}

export async function markAllNotificationsRead() {
  const unread = get().notifications.filter((n) => !n.read);
  set({ notifications: get().notifications.map((n) => ({ ...n, read: true })) });
  await write(async () => {
    for (const n of unread) await repo.update("notifications", n.id, { read: true });
  });
}

export async function clearNotifications() {
  const ids = get().notifications.map((n) => n.id);
  // Keep dedupe keys so cleared reminders are not re-sent: mark as read and hide by clearing the body.
  set({ notifications: [] });
  await write(async () => {
    for (const id of ids) await repo.update("notifications", id, { read: true, title: "", body: "" });
  });
  await reload();
}

// ---------------------------------------------------------------------------
// Themes, templates, reviews
// ---------------------------------------------------------------------------

export async function saveThemeConfig(input: Omit<ThemeConfig, "id" | "createdAt">) {
  const t: ThemeConfig = { ...input, id: uid(), createdAt: nowISO() };
  set({ themeConfigs: [...get().themeConfigs, t] });
  await write(() => repo.insert("themeConfigs", t));
  return t;
}

export async function deleteThemeConfig(id: string) {
  set({ themeConfigs: get().themeConfigs.filter((t) => t.id !== id) });
  await write(() => repo.remove("themeConfigs", { id }));
  if (get().settings.customThemeId === id) await updateSettings({ customThemeId: null });
}

export async function saveTemplate(name: string, taskId: string) {
  const t = get().tasks.find((x) => x.id === taskId);
  if (!t) return;
  const subtasks = get().subtasks.filter((s) => s.taskId === taskId).sort((a, b) => a.sortOrder - b.sortOrder).map((s) => s.title);
  const payload = {
    title: t.title, description: t.description, type: t.type, courseId: t.courseId, importance: t.importance,
    difficulty: t.difficulty, estimatedMinutes: t.estimatedMinutes, recurrence: t.recurrence, subtasks,
  };
  const tpl: TaskTemplate = { id: uid(), name: name.trim() || t.title, payload, createdAt: nowISO() };
  set({ templates: [...get().templates, tpl] });
  await write(() => repo.insert("templates", tpl));
  toast({ title: "Template saved", description: tpl.name, tone: "success" });
}

export async function deleteTemplate(id: string) {
  set({ templates: get().templates.filter((t) => t.id !== id) });
  await write(() => repo.remove("templates", { id }));
}

export async function saveReview(weekStart: string, patch: Partial<WeeklyReview>) {
  const existing = get().reviews.find((r) => r.weekStart === weekStart);
  const ts = nowISO();
  const r: WeeklyReview = existing
    ? { ...existing, ...patch, updatedAt: ts }
    : { id: uid(), weekStart, wins: "", challenges: "", focusNext: "", createdAt: ts, updatedAt: ts, ...patch };
  set({ reviews: existing ? get().reviews.map((x) => (x.id === r.id ? r : x)) : [...get().reviews, r] });
  await write(() => repo.upsert("reviews", r));
}
