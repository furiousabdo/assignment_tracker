import { useEffect, useMemo, useState } from "react";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import { Archive, Check, ChevronLeft, Ellipsis, Plus, Trash2 } from "lucide-react";
import { AutoText, Button, CheckCircle, Dot, EmptyState, Field, IconButton, Input, Menu, PageHeader, Ring, SectionTitle, Segmented, Select } from "@/components/ui";
import { CourseSelect, CourseTag, priorityColor, ResourceAdder, ResourceRow, TaskRow } from "@/features/task-parts";
import { createBackup } from "@/data/backup";
import { PRIORITIES, PROJECT_STATUSES, priorityLabel } from "@/lib/constants";
import { isOpen } from "@/lib/priority";
import type { Milestone, PriorityLabel, Project, ProjectStatus } from "@/lib/types";
import { cn, daysUntil, formatDay, parseDay, plural, relativeDue } from "@/lib/utils";
import { addMilestone, addNote, addTask, deleteMilestone, deleteProject, trackRecent, updateMilestone, updateProject, useData } from "@/store/data";
import { projectProgress, useProjectProgress } from "@/store/selectors";
import { confirmAction, useUI } from "@/store/ui";

export function Projects() {
  const id = useUI((s) => s.route.id);
  const project = useData((s) => s.projects.find((p) => p.id === id));
  return project ? <Detail key={project.id} project={project} /> : <Index />;
}

const statusText = (s: ProjectStatus) => PROJECT_STATUSES.find((x) => x.value === s)!.label;

function Index() {
  const { projects, tasks, subtasks, milestones } = useData();
  const { navigate, openQuickAdd } = useUI.getState();
  const [tab, setTab] = useState<"active" | "completed">("active");
  const shown = projects.filter((p) => (tab === "completed" ? p.status === "completed" : p.status !== "completed" && p.status !== "archived")).sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  return (
    <div>
      <PageHeader title="Projects" actions={<><Segmented label="Show" value={tab} onChange={setTab} options={[{ value: "active", label: "Active" }, { value: "completed", label: "Completed" }]} /><Button variant="primary" icon={Plus} onClick={() => openQuickAdd({ kind: "project" })}>New project</Button></>} />
      {shown.length ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
          {shown.map((p) => {
            const pr = projectProgress(p, tasks, subtasks, milestones);
            const next = milestones.filter((m) => m.projectId === p.id && !m.done).sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"))[0];
            const n = daysUntil(p.dueDate);
            return (
              <button key={p.id} type="button" onClick={() => navigate("projects", p.id)} className="surface pad group cursor-pointer text-left transition-colors hover:border-border-strong">
                <div className="flex items-start justify-between gap-5">
                  <div className="min-w-0">
                    <h2 className="font-display text-[calc(1.35rem*var(--display-scale))] leading-tight text-balance">{p.name}</h2>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.83rem] text-muted"><CourseTag courseId={p.courseId} /><span>{statusText(p.status)}</span><span className="inline-flex items-center gap-1.5"><Dot size={7} color={priorityColor(p.priority)} />{priorityLabel(p.priority)}</span></div>
                  </div>
                  <Ring value={pr.progress} size={54}><span className="text-[0.76rem] font-medium tabular">{pr.progress}%</span></Ring>
                </div>
                {p.description && <p className="mt-3 line-clamp-2 text-[0.89rem] leading-relaxed text-muted">{p.description}</p>}
                <div className="mt-4 flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-border pt-3 text-[0.83rem] text-muted">
                  <span>{next ? <>Next: <span className="text-fg">{next.title}</span>{next.dueDate && `, ${relativeDue(next.dueDate)}`}</> : plural(pr.total, "task")}</span>
                  {p.dueDate && <span className={cn(n !== null && n < 0 && p.status !== "completed" && "text-danger")}>Due {formatDay(p.dueDate, "d MMM")}</span>}
                </div>
              </button>
            );
          })}
        </div>
      ) : <EmptyState art="project" title={tab === "active" ? "No active projects" : "No completed projects yet"} description="Give a big piece of work its own page: milestones on a timeline, tasks that depend on each other, and progress that adds itself up." action={tab === "active" && <Button variant="primary" onClick={() => openQuickAdd({ kind: "project" })}>Start a project</Button>} />}
    </div>
  );
}

function Detail({ project: p }: { project: Project }) {
  const s = useData();
  const pr = useProjectProgress(p);
  const { navigate, openQuickAdd } = useUI.getState();
  const [title, setTitle] = useState("");
  const [mTitle, setMTitle] = useState("");
  const [mDate, setMDate] = useState("");
  const [showDone, setShowDone] = useState(false);
  useEffect(() => { void trackRecent("project", p.id); }, [p.id]);
  const set = (patch: Partial<Project>) => void updateProject(p.id, patch);
  const ms = useMemo(() => s.milestones.filter((m) => m.projectId === p.id).sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.sortOrder - b.sortOrder), [s.milestones, p.id]);
  const tasks = s.tasks.filter((t) => t.projectId === p.id && t.status !== "archived");
  const visible = tasks.filter((t) => showDone || isOpen(t));
  const groups = [...ms.map((m) => ({ id: m.id, label: m.title, rows: visible.filter((t) => t.milestoneId === m.id) })), { id: "", label: ms.length ? "Unscheduled" : "", rows: visible.filter((t) => !t.milestoneId || !ms.some((m) => m.id === t.milestoneId)) }].filter((g) => g.rows.length);
  const resources = s.resources.filter((r) => r.projectId === p.id);
  const notes = s.notes.filter((n) => n.projectId === p.id);
  const badDates = p.startDate && p.dueDate && p.dueDate < p.startDate;

  const remove = async () => {
    if (!(await confirmAction({ title: `Delete “${p.name}”?`, description: `This also deletes its ${plural(s.tasks.filter((t) => t.projectId === p.id).length, "task")} and ${plural(ms.length, "milestone")}. Notes are kept. A backup is saved first in Settings, Data and storage.`, confirmLabel: "Delete project", tone: "danger" }))) return;
    await createBackup(true);
    navigate("projects");
    await deleteProject(p.id);
  };

  return (
    <div>
      <Button variant="ghost" size="sm" icon={ChevronLeft} className="mb-3 -ml-3 phone:hidden" onClick={() => navigate("projects")}>Projects</Button>
      <header className="mb-8 flex items-start gap-8 phone:gap-3">
        <div className="min-w-0 flex-1">
          <AutoText multiline required rows={1} aria-label="Project name" value={p.name} onSave={(name) => set({ name: name.trim() })} className="-ml-2 min-h-0 resize-none border-transparent bg-transparent px-2 py-0.5 font-display text-[calc(2rem*var(--display-scale))] leading-tight [field-sizing:content] hover:border-border" />
          <AutoText multiline rows={1} aria-label="Description" placeholder="What is this project about?" value={p.description} onSave={(description) => set({ description })} className="mt-1 -ml-2 min-h-9 resize-none border-transparent bg-transparent px-2 py-1 text-[0.96rem] text-muted [field-sizing:content] hover:border-border" />
        </div>
        <div className="flex items-center gap-4 pt-1 phone:gap-0">
          <Ring value={pr.progress} size={76} stroke={6}><span className="text-[1.02rem] font-semibold tabular">{pr.progress}%</span></Ring>
          <Menu label="Project actions" trigger={<button type="button" aria-label="Project actions" className="inline-flex size-8 phone:size-11 phone:-mr-2 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-hover"><Ellipsis size={17} /></button>}
            items={[{ label: p.status === "completed" ? "Reopen project" : "Mark complete", icon: Check, onSelect: () => set({ status: p.status === "completed" ? "active" : "completed" }) }, { label: p.status === "archived" ? "Restore" : "Archive", icon: Archive, onSelect: () => set({ status: p.status === "archived" ? "active" : "archived" }) }, "separator", { label: "Delete project", icon: Trash2, danger: true, onSelect: () => void remove() }]} />
        </div>
      </header>

      <div className="mb-9 grid grid-cols-5 gap-4 max-[1180px]:grid-cols-3 phone:grid-cols-2 phone:gap-3">
        <Field label="Course"><CourseSelect value={p.courseId} onChange={(courseId) => set({ courseId })} /></Field>
        <Field label="Status"><Select<ProjectStatus> label="Status" value={p.status} onChange={(v) => v && set({ status: v })} options={PROJECT_STATUSES} /></Field>
        <Field label="Priority"><Select<PriorityLabel> label="Priority" value={p.priority} onChange={(v) => v && set({ priority: v })} options={PRIORITIES.map((x) => ({ ...x, color: priorityColor(x.value) }))} /></Field>
        <Field label="Start"><Input type="date" value={p.startDate ?? ""} onChange={(e) => set({ startDate: e.target.value || null })} /></Field>
        <Field label="Final deadline" hint={badDates ? "Earlier than the start date" : undefined}><Input type="date" aria-invalid={!!badDates} value={p.dueDate ?? ""} onChange={(e) => set({ dueDate: e.target.value || null })} /></Field>
      </div>

      <section className="mb-10">
        <SectionTitle>Milestones</SectionTitle>
        <Timeline project={p} milestones={ms} />
        <div className="surface mt-4 px-5 py-1.5">
          {ms.map((m) => (
            <div key={m.id} className="group flex items-center gap-3 border-b border-border py-1.5 last:border-0 phone:flex-wrap phone:gap-x-2 phone:gap-y-0">
              <CheckCircle checked={m.done} label={`Reached ${m.title}`} onChange={() => void updateMilestone(m.id, { done: !m.done })} />
              <AutoText required aria-label="Milestone" value={m.title} onSave={(t) => void updateMilestone(m.id, { title: t.trim() })} className={cn("border-transparent bg-transparent px-1.5 phone:w-auto phone:min-w-0 phone:flex-1", m.done && "text-subtle line-through")} />
              <Input type="date" aria-label={`Date of ${m.title}`} value={m.dueDate ?? ""} onChange={(e) => void updateMilestone(m.id, { dueDate: e.target.value || null })} className="w-40 border-transparent bg-transparent phone:order-last phone:ml-6 phone:h-9 phone:w-[calc(100%-1.5rem)] phone:px-1.5 phone:text-muted" />
              <IconButton icon={Trash2} size={14} label="Delete milestone" onClick={() => void deleteMilestone(m.id)} />
            </div>
          ))}
          <form className="flex gap-2.5 py-2 phone:flex-wrap" onSubmit={(e) => { e.preventDefault(); void addMilestone(p.id, mTitle, mDate || null); setMTitle(""); setMDate(""); }}>
            <Input aria-label="New milestone" placeholder="Add a milestone" value={mTitle} onChange={(e) => setMTitle(e.target.value)} />
            <Input type="date" aria-label="Milestone date" className="w-40 phone:w-auto phone:flex-1" value={mDate} onChange={(e) => setMDate(e.target.value)} />
            <Button type="submit" disabled={!mTitle.trim()}>Add</Button>
          </form>
        </div>
      </section>

      <section className="mb-10">
        <SectionTitle action={<div className="flex gap-1.5">{pr.done > 0 && <Button size="sm" variant="ghost" onClick={() => setShowDone(!showDone)}>{showDone ? "Hide" : "Show"} {pr.done} completed</Button>}<Button size="sm" icon={Plus} onClick={() => openQuickAdd({ kind: "task", projectId: p.id, courseId: p.courseId, type: "assignment" })}>Detailed task</Button></div>}>Tasks{pr.total > 0 && <span className="ml-2.5 font-sans text-[0.88rem] font-normal tracking-normal text-subtle tabular">{pr.done} of {pr.total}</span>}</SectionTitle>
        <div className="surface px-5 py-1.5">
          {groups.map((g) => (
            <div key={g.id}>{g.label && <p className="pt-3.5 pb-0.5 text-[0.82rem] font-medium text-muted">{g.label}</p>}{g.rows.map((t) => <TaskRow key={t.id} task={t} hideCourse />)}</div>
          ))}
          <form className="flex gap-2.5 py-2" onSubmit={(e) => { e.preventDefault(); if (title.trim()) void addTask({ title, projectId: p.id, courseId: p.courseId, type: "assignment", milestoneId: ms.find((m) => !m.done)?.id ?? null }); setTitle(""); }}>
            <Input aria-label="New task" placeholder={tasks.length ? "Add a task" : "What's the first small step?"} value={title} onChange={(e) => setTitle(e.target.value)} />
            <Button type="submit" disabled={!title.trim()}>Add</Button>
          </form>
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-9 lg:grid-cols-2">
        <section>
          <SectionTitle>Links and files</SectionTitle>
          <div className="mb-3 empty:hidden">{resources.map((r) => <ResourceRow key={r.id} r={r} />)}</div>
          <ResourceAdder owner={{ projectId: p.id, courseId: p.courseId }} />
        </section>
        <section>
          <SectionTitle action={<Button size="sm" variant="ghost" icon={Plus} onClick={() => void addNote({ title: p.name, projectId: p.id, courseId: p.courseId }).then((n) => navigate("notes", n.id))}>New note</Button>}>Notes</SectionTitle>
          <AutoText multiline aria-label="Project notes" rows={4} placeholder="Decisions, feedback, open questions" value={p.notes} onSave={(notes) => set({ notes })} />
          {notes.map((n) => <button key={n.id} type="button" onClick={() => navigate("notes", n.id)} className="mt-2.5 block cursor-pointer text-[0.9rem] text-accent-ink hover:underline">{n.title || "Untitled note"}</button>)}
        </section>
      </div>
    </div>
  );
}

/** Horizontal timeline from start to deadline. Labels alternate above and below. */
function Timeline({ project: p, milestones }: { project: Project; milestones: Milestone[] }) {
  const dated = milestones.filter((m) => m.dueDate);
  if (!dated.length) return <p className="text-[0.88rem] text-muted">Give a milestone a date and it will be placed on a timeline here.</p>;
  const today = new Date();
  const dates = [p.startDate, p.dueDate, ...dated.map((m) => m.dueDate)].map((d) => parseDay(d)).filter((d) => !!d).sort((a, b) => a.getTime() - b.getTime());
  const start = p.startDate ? dates[0] : addDays(dates[0], -7);
  const end = dates[dates.length - 1];
  const span = Math.max(1, differenceInCalendarDays(end, start));
  const pos = (d: Date) => Math.min(100, Math.max(0, (differenceInCalendarDays(d, start) / span) * 100));
  const now = pos(today);
  const inRange = today >= start && today <= addDays(end, 1);
  return (
    <div className="surface overflow-x-auto px-14">
      <div className="relative h-44 min-w-[34rem]">
        <div className="absolute inset-x-0 top-1/2 h-px bg-border-strong" />
        <div className="absolute top-1/2 left-0 -mt-px h-[3px] rounded-full bg-accent" style={{ width: `${today > end ? 100 : today < start ? 0 : now}%` }} />
        {inRange && <div className="absolute top-1/2 h-4 w-px -translate-y-1/2 bg-accent" style={{ left: `${now}%` }}><span className="absolute top-full left-1/2 mt-0.5 -translate-x-1/2 text-[0.7rem] font-medium text-accent-ink">Today</span></div>}
        {dated.map((m, i) => {
          const d = parseDay(m.dueDate)!;
          const late = !m.done && d < addDays(today, -1);
          return (
            <div key={m.id} className="absolute top-1/2" style={{ left: `${pos(d)}%` }}>
              <span className={cn("absolute flex size-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 bg-card", m.done ? "border-accent bg-accent text-accent-fg" : late ? "border-danger" : "border-border-strong")}>{m.done && <Check size={9} strokeWidth={4} />}</span>
              <span className={cn("absolute w-28 -translate-x-1/2 text-center", i % 2 ? "top-6" : "bottom-4")}>
                <span className={cn("line-clamp-2 text-[0.83rem] leading-tight font-medium", m.done && "text-muted")}>{m.title}</span>
                <span className={cn("mt-0.5 block text-[0.75rem] text-subtle", late && "text-danger")}>{format(d, "d MMM")}</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
