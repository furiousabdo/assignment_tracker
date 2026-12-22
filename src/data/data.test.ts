import { beforeEach, describe, expect, it } from "vitest";
import initSqlJs from "sql.js";
import * as d from "@/store/data";
import { useUI } from "@/store/ui";
import { daysOf } from "@/features/PhoneMonth";
import { todayKey } from "@/lib/utils";
import { wrapSqlJs } from "./driver";
import { migrate } from "./migrations";
import * as repo from "./repo";

const s = () => d.useData.getState();

beforeEach(async () => {
  const SQL = await initSqlJs();
  await d.initData(wrapSqlJs(new SQL.Database(), "memory"));
  useUI.setState({ toasts: [] });
});

describe("database", () => {
  it("migrates once and enforces foreign keys", async () => {
    await migrate(repo.db());
    expect(await repo.db().select("SELECT version FROM schema_migrations")).toHaveLength(2);
    await expect(repo.insert("subtasks", { id: "x", taskId: "nope", title: "a", done: false, sortOrder: 0 })).rejects.toThrow();
  });
  it("persists what the store holds", async () => {
    const c = await d.addCourse({ name: "Studio" });
    const t = await d.addTask({ title: "Plan", courseId: c.id, pinned: true }, { subtasks: ["a", "b"], assignment: true });
    const before = JSON.stringify(s().tasks);
    await d.reload();
    expect(JSON.stringify(s().tasks)).toBe(before);
    expect(s().subtasks.filter((x) => x.taskId === t.id)).toHaveLength(2);
    expect(s().assignments[0].taskId).toBe(t.id);
  });
  it("keeps work when a course is deleted, removes tasks with their project", async () => {
    const c = await d.addCourse({ name: "C" });
    const p = await d.addProject({ name: "P", courseId: c.id });
    await d.addTask({ title: "in course", courseId: c.id });
    await d.addTask({ title: "in project", projectId: p.id });
    await d.deleteCourse(c.id);
    expect(s().tasks.map((t) => t.courseId)).toEqual([null, null]);
    await d.deleteProject(p.id);
    expect(s().tasks.map((t) => t.title)).toEqual(["in course"]);
  });
});

describe("tasks", () => {
  it("undoes a delete completely", async () => {
    const a = await d.addTask({ title: "A" }, { subtasks: ["one"], assignment: true });
    const b = await d.addTask({ title: "B" });
    await d.addDependency(b.id, a.id);
    const n = await d.addNote({ title: "N", taskId: a.id });
    await d.deleteTask(a.id);
    expect(s().tasks).toHaveLength(1);
    expect(s().subtasks).toHaveLength(0);
    await (useUI.getState().toasts.at(-1)!.action!.onClick() as unknown as Promise<void>);
    expect(s().tasks).toHaveLength(2);
    expect([s().subtasks.length, s().assignments.length, s().dependencies.length]).toEqual([1, 1, 1]);
    expect(s().notes.find((x) => x.id === n.id)!.taskId).toBe(a.id);
  });
  it("refuses circular dependencies", async () => {
    const [a, b, c] = [await d.addTask({ title: "A" }), await d.addTask({ title: "B" }), await d.addTask({ title: "C" })];
    await d.addDependency(a.id, b.id);
    await d.addDependency(b.id, c.id);
    await d.addDependency(c.id, a.id);
    expect(s().dependencies).toHaveLength(2);
  });
  it("derives progress from steps and reopens when a step is unticked", async () => {
    const t = await d.addTask({ title: "T" }, { subtasks: ["a", "b"] });
    const [x, y] = s().subtasks;
    await d.updateSubtask(x.id, { done: true });
    expect(s().tasks[0]).toMatchObject({ progress: 50, status: "in_progress" });
    await d.updateSubtask(y.id, { done: true });
    expect(s().tasks[0]).toMatchObject({ progress: 100, status: "completed" });
    await d.updateSubtask(y.id, { done: false });
    expect(s().tasks.find((q) => q.id === t.id)).toMatchObject({ progress: 50, status: "in_progress", completedAt: null });
  });
  it("creates the next occurrence of a recurring task once", async () => {
    const t = await d.addTask({ title: "Weekly", dueDate: "2126-06-12", recurrence: "weekly" }, { subtasks: ["x"], assignment: true });
    await d.updateTask(t.id, { status: "completed" });
    const next = s().tasks.filter((x) => x.id !== t.id);
    expect(next).toMatchObject([{ dueDate: "2126-06-19", status: "not_started", recurrence: "weekly" }]);
    expect(s().assignments.some((a) => a.taskId === next[0].id && !a.submittedAt)).toBe(true);
  });
  it("doesn't repeat a task twice when it is reopened, archived or restored", async () => {
    const t = await d.addTask({ title: "Weekly", dueDate: "2126-06-12", recurrence: "weekly" });
    await d.updateTask(t.id, { status: "completed" });
    await d.toggleTaskComplete(t.id);
    await d.toggleTaskComplete(t.id);
    await d.archiveTask(t.id);
    await d.unarchiveTask(t.id);
    expect(s().tasks.filter((x) => x.id !== t.id)).toHaveLength(1);
  });
  it("schedules the next date in the future when a repeating task is finished late", async () => {
    const t = await d.addTask({ title: "Weekly", dueDate: "2020-01-06", recurrence: "weekly" });
    await d.updateTask(t.id, { status: "completed" });
    const next = s().tasks.find((x) => x.id !== t.id)!;
    expect(next.dueDate! >= todayKey()).toBe(true);
    expect(new Date(`${next.dueDate}T12:00`).getDay()).toBe(1);
  });
  it("undoes finishing a repeating task, including the copy it made", async () => {
    const t = await d.addTask({ title: "Weekly", dueDate: "2126-06-12", recurrence: "weekly", progress: 40, status: "under_review" });
    await d.toggleTaskComplete(t.id);
    expect(s().tasks).toHaveLength(2);
    await (useUI.getState().toasts.at(-1)!.action!.onClick() as unknown as Promise<void>);
    expect(s().tasks).toMatchObject([{ id: t.id, status: "under_review", progress: 40, completedAt: null }]);
    await d.reload();
    expect(s().tasks).toMatchObject([{ id: t.id, status: "under_review", progress: 40, completedAt: null }]);
  });
  it("undoes a bulk change", async () => {
    const [a, b] = [await d.addTask({ title: "A", dueDate: "2126-01-01" }), await d.addTask({ title: "B" })];
    await d.bulkUpdateTasks([a.id, b.id], { dueDate: "2126-02-02" });
    await (useUI.getState().toasts.at(-1)!.action!.onClick() as unknown as Promise<void>);
    expect(s().tasks.map((t) => t.dueDate)).toEqual(["2126-01-01", null]);
  });
  it("keeps the finish date when finished work leaves the archive", async () => {
    const t = await d.addTask({ title: "Old", status: "completed", completedAt: "2026-01-05T10:00:00.000Z", progress: 100 });
    await d.archiveTask(t.id);
    await d.unarchiveTask(t.id);
    expect(s().tasks[0]).toMatchObject({ status: "completed", completedAt: "2026-01-05T10:00:00.000Z" });
  });
  it("goes back to the earlier status when reopened", async () => {
    const t = await d.addTask({ title: "T", status: "under_review" });
    await d.toggleTaskComplete(t.id);
    await d.toggleTaskComplete(t.id);
    expect(s().tasks[0].status).toBe("under_review");
  });
  it("duplicates an assignment with its own submission record", async () => {
    const t = await d.addTask({ title: "Essay" }, { assignment: { gradeWeight: 20 } });
    const copy = await d.duplicateTask(t.id);
    expect(s().assignments.map((a) => [a.taskId, a.gradeWeight])).toEqual([[t.id, 20], [copy!.id, 20]]);
  });
  it("restores the previous status from the archive", async () => {
    const t = await d.addTask({ title: "T", status: "under_review" });
    await d.archiveTask(t.id);
    await d.unarchiveTask(t.id);
    expect(s().tasks[0].status).toBe("under_review");
  });
  it("adds focus time to the linked task and ignores accidental starts", async () => {
    const t = await d.addTask({ title: "T" });
    const f = { taskId: t.id, projectId: null, courseId: null, startedAt: new Date().toISOString(), endedAt: new Date().toISOString(), completed: true };
    await d.recordFocusSession({ ...f, durationSeconds: 1500 });
    await d.recordFocusSession({ ...f, durationSeconds: 20 });
    expect(s().focusSessions).toHaveLength(1);
    expect(s().tasks[0].actualMinutes).toBe(25);
  });
});

describe("export and restore", () => {
  it("round-trips everything", async () => {
    const c = await d.addCourse({ name: "C" });
    const t = await d.addTask({ title: "T", courseId: c.id }, { subtasks: ["a"] });
    const tag = await d.createTag("x");
    await d.setTaskTags(t.id, [tag!.id]);
    await d.addExam({ name: "E", date: "2026-07-01" }, ["topic"]);
    await d.updateSettings({ name: "Mina", themeId: "matcha" });
    const snap = JSON.parse(JSON.stringify(await repo.exportSnapshot()));
    await repo.clearAll();
    await d.reload();
    expect(s().tasks).toHaveLength(0);
    await repo.restoreSnapshot(snap);
    await d.reload();
    expect((await repo.exportSnapshot()).data).toEqual(snap.data);
    expect(s().settings).toMatchObject({ name: "Mina", themeId: "matcha" });
  });
  it("changes nothing when a backup is damaged", async () => {
    await d.addTask({ title: "Keep me" });
    const bad = await repo.exportSnapshot();
    bad.data.subtasks = [{ id: "s", taskId: "missing", title: "orphan", done: false, sortOrder: 0 }];
    await expect(repo.restoreSnapshot(bad)).rejects.toThrow();
    await d.reload();
    expect(s().tasks.map((t) => t.title)).toEqual(["Keep me"]);
    expect(() => repo.validateSnapshot({ hello: 1 })).toThrow(/not a STUDIÉ backup/);
    expect(() => repo.validateSnapshot({ ...bad, schemaVersion: 99 })).toThrow(/newer version/);
  });
});

describe("changing the look", () => {
  it("switches a saved theme between light and dark, and leaves the saved one alone", async () => {
    const t = await d.saveThemeConfig({ name: "Mine", base: "vanilla", mode: "light", overrides: { accent: "#336699", radius: 4 } });
    await d.updateSettings({ customThemeId: t.id, mode: "light" });
    await d.restyle({ mode: "dark" });
    expect(d.useData.getState().settings).toMatchObject({ mode: "dark", customThemeId: null, themeId: "vanilla", accent: "#336699", radius: 4 });
    expect(d.useData.getState().themeConfigs.find((x) => x.id === t.id)).toEqual(t);
  });
});

describe("calendar", () => {
  it("shows an event on every day it covers", () => {
    const at = (x: string) => new Date(`2026-03-${x}`);
    expect(daysOf({ start: at("10T22:00"), end: at("12T09:00"), allDay: false })).toEqual(["2026-03-10", "2026-03-11", "2026-03-12"]);
    expect(daysOf({ start: at("10T22:00"), end: at("11T00:00"), allDay: false })).toEqual(["2026-03-10"]);
    expect(daysOf({ start: at("10T00:00"), end: at("10T00:00"), allDay: true })).toEqual(["2026-03-10"]);
  });
});
