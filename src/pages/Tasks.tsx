import { lazy, Suspense, useMemo, useState } from "react";
import { Archive, ArrowDown, ArrowUp, CalendarDays, CheckCheck, Columns3, Flag, Kanban, List, ListFilter, Pin, Plus, Rows3, Trash2, X } from "lucide-react";
import { Button, CheckCircle, Dot, EmptyState, Input, Menu, PageHeader, Popover, Progress, Segmented, Select, SelectBox } from "@/components/ui";
import { CourseSelect, CourseTag, DueText, PriorityBadge, priorityColor, StatusSelect, TaskMenu, TaskRow } from "@/features/task-parts";
import { ALL_TASK_COLUMNS, BOARD_STATUSES, PRIORITIES, statusLabel, TASK_STATUSES, TASK_TYPES, taskTypeLabel } from "@/lib/constants";
import { isOpen, PRIORITY_RANK } from "@/lib/priority";
import type { PriorityLabel, Settings, Task, TaskStatus, TaskType } from "@/lib/types";
import { usePhone } from "@/lib/phone";
import { cn, formatMinutes } from "@/lib/utils";
import { bulkUpdateTasks, deleteTasks, setTaskStatus, toggleTaskComplete, updateSettings, useData } from "@/store/data";
import { useCourseMap, usePriorities, useSubtaskCounts, useTagsByTask } from "@/store/selectors";
import { useUI } from "@/store/ui";
import { More, useGradual } from "@/features/gradual";

const AcademicCalendar = lazy(() => import("@/features/AcademicCalendar").then((m) => ({ default: m.AcademicCalendar })));

type View = Settings["taskView"];
const SORTS = [
  { value: "priority", label: "Priority" },
  { value: "due", label: "Due date" },
  { value: "course", label: "Course" },
  { value: "type", label: "Task type" },
  { value: "status", label: "Status" },
  { value: "difficulty", label: "Difficulty" },
  { value: "estimate", label: "Estimated time" },
  { value: "created", label: "Date added" },
] as const;
type SortKey = (typeof SORTS)[number]["value"];

interface Filters {
  text: string;
  course: string | null;
  type: TaskType | null;
  status: TaskStatus | "open" | "all";
  priority: PriorityLabel | null;
  difficulty: string | null;
  estimate: string | null;
  due: string | null;
  tag: string | null;
}
const NO_FILTERS: Filters = { text: "", course: null, type: null, status: "open", priority: null, difficulty: null, estimate: null, due: null, tag: null };

export function Tasks() {
  const { tasks, settings, tags } = useData();
  const prio = usePriorities();
  const courses = useCourseMap();
  const tagsBy = useTagsByTask();
  const openQuickAdd = useUI((s) => s.openQuickAdd);
  const [f, setF] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "priority", dir: -1 });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const view = settings.taskView;
  const phone = usePhone();
  const [selecting, setSelecting] = useState(false);

  const rows = useMemo(() => {
    const text = f.text.trim().toLowerCase();
    const list = tasks.filter((t) => {
      if (f.status === "open" ? !(isOpen(t) || (view === "board" && t.status === "completed")) : f.status === "all" ? t.status === "archived" : t.status !== f.status) return false;
      if (text && !`${t.title} ${t.description}`.toLowerCase().includes(text)) return false;
      if (f.course && t.courseId !== f.course) return false;
      if (f.type && t.type !== f.type) return false;
      if (f.priority && prio.get(t.id)?.label !== f.priority) return false;
      if (f.difficulty && t.difficulty !== Number(f.difficulty)) return false;
      if (f.tag && !tagsBy.get(t.id)?.includes(f.tag)) return false;
      if (f.estimate) {
        const m = t.estimatedMinutes;
        if (f.estimate === "short" ? m > 30 : f.estimate === "medium" ? m <= 30 || m > 120 : m <= 120) return false;
      }
      if (f.due) {
        const h = prio.get(t.id)?.hoursUntilDue ?? null;
        if (f.due === "none") return h === null;
        if (h === null) return false;
        if (f.due === "overdue") return h <= 0;
        return h > 0 && h <= Number(f.due) * 24;
      }
      return true;
    });
    const val = (t: Task): string | number => {
      switch (sort.key) {
        case "priority": { const p = prio.get(t.id)!; return PRIORITY_RANK[p.label] * 1000 + p.score; }
        case "due": return t.dueDate ? `${t.dueDate} ${t.dueTime ?? "24"}` : sort.dir === 1 ? "9999" : "0000";
        case "course": return courses.get(t.courseId ?? "")?.name.toLowerCase() ?? "~";
        case "type": return taskTypeLabel(t.type);
        case "status": return TASK_STATUSES.findIndex((s) => s.value === t.status);
        case "difficulty": return t.difficulty;
        case "estimate": return t.estimatedMinutes;
        case "created": return t.createdAt;
      }
    };
    return list.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      const x = val(a), y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir || a.title.localeCompare(b.title);
    });
  }, [tasks, f, sort, prio, courses, tagsBy, view]);

  const { shown, showMore } = useGradual(view);
  const extra = [f.course, f.type, f.priority, f.difficulty, f.estimate, f.due, f.tag].filter(Boolean).length + (f.status !== "open" ? 1 : 0);
  const sel = rows.filter((t) => selected.has(t.id)).map((t) => t.id);
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const sortBy = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: ["priority", "difficulty", "estimate", "created"].includes(key) ? -1 : 1 }));
  const setView = (v: View) => { setSelected(new Set()); setSelecting(false); void updateSettings({ taskView: v }); };

  return (
    <div>
      <PageHeader title="My Tasks" actions={!phone && <Button variant="primary" icon={Plus} onClick={() => openQuickAdd({ kind: "task" })}>New task</Button>} />
      <div className="mb-5 flex flex-wrap items-center gap-2.5 phone:gap-2">
        <Segmented<View> className="phone:w-full phone:[&_button]:px-1.5 phone:[&_svg]:hidden" label="View" value={view} onChange={setView} options={[
          { value: "list", label: "List", icon: List }, { value: "board", label: "Board", icon: Kanban }, { value: "priority", label: "Priority", icon: Flag },
          { value: "calendar", label: "Calendar", icon: CalendarDays }, { value: "course", label: "By course", icon: Rows3 }]} />
        <span className="flex-1 phone:hidden" />
        {view !== "calendar" && (
          <>
            <Input aria-label="Filter by text" placeholder="Filter tasks" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} className="h-8 w-44 text-[0.85rem] phone:h-10 phone:w-auto phone:min-w-0 phone:flex-1" />
            <Popover className="w-80" trigger={<Button size="sm" icon={ListFilter}><span className="phone:sr-only">Filter</span>{extra ? ` (${extra})` : ""}</Button>}>
              <div className="grid grid-cols-[5.5rem_1fr] items-center gap-x-3 gap-y-2.5 text-[0.85rem] text-muted">
                <span>Status</span><Select size="sm" label="Status" value={f.status} onChange={(v) => setF({ ...f, status: v ?? "open" })} options={[{ value: "open", label: "Open" }, { value: "all", label: "Open and completed" }, ...TASK_STATUSES]} />
                <span>Course</span><CourseSelect size="sm" noneLabel="Any course" value={f.course} onChange={(course) => setF({ ...f, course })} />
                <span>Due</span><Select size="sm" label="Due" noneLabel="Any time" value={f.due} onChange={(due) => setF({ ...f, due })} options={[{ value: "overdue", label: "Overdue" }, { value: "1", label: "Next 24 hours" }, { value: "7", label: "Next 7 days" }, { value: "30", label: "Next 30 days" }, { value: "none", label: "No deadline" }]} />
                <span>Priority</span><Select<PriorityLabel> size="sm" label="Priority" noneLabel="Any priority" value={f.priority} onChange={(priority) => setF({ ...f, priority })} options={PRIORITIES} />
                <span>Type</span><Select<TaskType> size="sm" label="Type" noneLabel="Any type" value={f.type} onChange={(type) => setF({ ...f, type })} options={TASK_TYPES} />
                <span>Difficulty</span><Select size="sm" label="Difficulty" noneLabel="Any difficulty" value={f.difficulty} onChange={(difficulty) => setF({ ...f, difficulty })} options={["1", "2", "3", "4", "5"].map((n) => ({ value: n, label: `${n} of 5` }))} />
                <span>Estimate</span><Select size="sm" label="Estimate" noneLabel="Any length" value={f.estimate} onChange={(estimate) => setF({ ...f, estimate })} options={[{ value: "short", label: "Up to 30 min" }, { value: "medium", label: "30 min to 2 h" }, { value: "long", label: "Over 2 h" }]} />
                {tags.length > 0 && <><span>Tag</span><Select size="sm" label="Tag" noneLabel="Any tag" value={f.tag} onChange={(tag) => setF({ ...f, tag })} options={tags.map((t) => ({ value: t.id, label: t.name, color: t.color }))} /></>}
              </div>
              {extra > 0 && <Button size="sm" variant="ghost" className="mt-3 w-full" onClick={() => setF({ ...NO_FILTERS, text: f.text })}>Clear filters</Button>}
            </Popover>
            <Menu label="Sort" trigger={<Button size="sm" icon={sort.dir === 1 ? ArrowUp : ArrowDown}>{SORTS.find((s) => s.value === sort.key)!.label}</Button>}
              items={[{ heading: "Sort by" }, ...SORTS.map((s) => ({ label: s.label, checked: sort.key === s.value, keepOpen: true, onSelect: () => sortBy(s.value) }))]} />
          </>
        )}
        {view === "list" && phone && rows.length > 0 && <Button size="sm" aria-label={selecting ? "Stop selecting" : "Select several tasks"} aria-pressed={selecting} variant={selecting ? "primary" : "secondary"} onClick={() => { setSelecting(!selecting); setSelected(new Set()); }}><CheckCheck size={16} aria-hidden /></Button>}
        {view === "list" && !phone && (
          <Menu label="Columns" trigger={<Button size="sm" icon={Columns3}>Columns</Button>}
            items={ALL_TASK_COLUMNS.map((c) => ({ label: c.label, checked: settings.taskColumns.includes(c.id), keepOpen: true, onSelect: () => void updateSettings({ taskColumns: ALL_TASK_COLUMNS.map((x) => x.id).filter((x) => (x === c.id ? !settings.taskColumns.includes(x) : settings.taskColumns.includes(x))) }) }))} />
        )}
      </div>

      {view === "calendar" ? <Suspense fallback={null}><AcademicCalendar only="tasks" /></Suspense>
        : !rows.length && !(view === "board" && tasks.length) ? (
          <EmptyState art={tasks.length ? "search" : "tasks"} title={tasks.some(isOpen) ? "No tasks match" : tasks.length ? "Everything is done" : "Your list is empty"}
            description={tasks.some(isOpen) ? "Loosen the filters to see more." : "Add a task and STUDIÉ will score it by deadline, importance and effort."}
            action={extra || f.text ? <Button onClick={() => setF(NO_FILTERS)}>Clear filters</Button> : <Button variant="primary" onClick={() => openQuickAdd({ kind: "task" })}>Add a task</Button>} />
        ) : view === "list" && phone ? (
          <div className="surface px-4 py-1">
            {rows.slice(0, shown).map((t) => (
              <div key={t.id} className="flex items-center gap-3.5 border-b border-border last:border-0">
                {selecting && <SelectBox label={`Select ${t.title}`} checked={selected.has(t.id)} onChange={() => toggle(t.id)} />}
                <div className="min-w-0 flex-1"><TaskRow task={t} /></div>
              </div>
            ))}
            <More left={rows.length - shown} show={showMore} />
          </div>
        ) : view === "list" ? <ListView rows={rows} selected={selected} toggle={toggle} setAll={(on) => setSelected(on ? new Set(rows.map((r) => r.id)) : new Set())} sort={sort} sortBy={sortBy} />
          : view === "board" ? <Board rows={rows} />
            : view === "priority" ? <Groups groups={PRIORITIES.map((p) => ({ key: p.value, label: p.label, color: priorityColor(p.value), rows: rows.filter((t) => prio.get(t.id)?.label === p.value) }))} />
              : <Groups hideCourse groups={[...courses.values()].map((c) => ({ key: c.id, label: c.name, color: c.color, rows: rows.filter((t) => t.courseId === c.id) })).concat({ key: "none", label: "No course", color: "var(--subtle)", rows: rows.filter((t) => !courses.has(t.courseId ?? "")) })} />}

      {sel.length > 0 && (
        <div role="toolbar" aria-label="Bulk actions" data-bulk className="phone:bottom-0 phone:w-full phone:p-3 animate-in sticky bottom-5 z-30 mx-auto mt-6 flex w-fit max-w-full flex-wrap items-center gap-2 rounded-lg border border-border-strong bg-card py-2 pr-2 pl-4 shadow-soft">
          <span className="mr-1 text-[0.88rem] font-medium tabular phone:w-full">{sel.length} selected</span>
          <Select<TaskStatus> size="sm" label="Set status" placeholder="Status" className="w-32 phone:w-[calc(50%-0.25rem)]" value={null} onChange={(v) => v && void bulkUpdateTasks(sel, { status: v })} options={TASK_STATUSES.slice(0, 4)} />
          <Select size="sm" label="Set priority" placeholder="Priority" className="w-28 phone:w-[calc(50%-0.25rem)]" value={null} onChange={(v) => v && void bulkUpdateTasks(sel, { manualPriority: v === "auto" ? null : (v as PriorityLabel) })} options={[{ value: "auto", label: "Automatic" }, ...PRIORITIES]} />
          <Select size="sm" label="Set course" placeholder="Course" className="w-32 phone:w-[calc(50%-0.25rem)]" value={null} onChange={(v) => v && void bulkUpdateTasks(sel, { courseId: v === "none" ? null : v })} options={[{ value: "none", label: "No course" }, ...[...courses.values()].map((c) => ({ value: c.id, label: c.name, color: c.color }))]} />
          <Input type="date" aria-label="Set due date" className="h-8 w-36 text-[0.82rem] phone:h-10 phone:w-[calc(50%-0.25rem)]" onChange={(e) => e.target.value && void bulkUpdateTasks(sel, { dueDate: e.target.value })} />
          <Button size="sm" variant="ghost" icon={Archive} onClick={() => { void bulkUpdateTasks(sel, { status: "archived" }); setSelected(new Set()); }}>Archive</Button>
          <Button size="sm" variant="ghost" icon={Trash2} className="text-danger" onClick={() => { void deleteTasks(sel); setSelected(new Set()); }}>Delete</Button>
          <Button size="sm" variant="ghost" aria-label="Clear selection" className="px-2" onClick={() => setSelected(new Set())}><X size={15} /></Button>
        </div>
      )}
    </div>
  );
}

function ListView({ rows, selected, toggle, setAll, sort, sortBy }: { rows: Task[]; selected: Set<string>; toggle: (id: string) => void; setAll: (on: boolean) => void; sort: { key: SortKey; dir: 1 | -1 }; sortBy: (k: SortKey) => void }) {
  const cols = useData((s) => s.settings.taskColumns);
  const tags = useData((s) => s.tags);
  const tagsBy = useTagsByTask();
  const prio = usePriorities();
  const subs = useSubtaskCounts();
  const openTask = useUI((s) => s.openTask);
  const count = rows.filter((r) => selected.has(r.id)).length;
  const { shown, showMore } = useGradual("list");
  const sortable = new Set<string>(SORTS.map((s) => s.value));

  const cell = (t: Task, id: string) => {
    switch (id) {
      case "course": return <CourseTag courseId={t.courseId} className="max-w-36" />;
      case "type": return <span className="text-[0.82rem] whitespace-nowrap text-muted">{taskTypeLabel(t.type)}</span>;
      case "due": return <DueText task={t} />;
      case "priority": return <PriorityBadge p={prio.get(t.id)!} />;
      case "estimate": return <span className="text-[0.82rem] whitespace-nowrap text-muted tabular">{formatMinutes(t.estimatedMinutes)}</span>;
      case "status": return <span onClick={(e) => e.stopPropagation()}><StatusSelect task={t} /></span>;
      case "progress": return <span className="flex w-24 items-center gap-2"><Progress value={t.progress} /><span className="w-8 text-right text-[0.76rem] text-subtle tabular">{t.progress}%</span></span>;
      case "difficulty": return <span className="text-[0.82rem] text-muted tabular">{t.difficulty} of 5</span>;
      case "tags": return <span className="flex gap-2.5">{(tagsBy.get(t.id) ?? []).map((id) => tags.find((x) => x.id === id)).map((x) => x && <span key={x.id} className="inline-flex items-center gap-1.5 text-[0.8rem] whitespace-nowrap text-muted"><Dot color={x.color} size={6} />{x.name}</span>)}</span>;
      default: return null;
    }
  };

  return (
    <div className="surface overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-border text-[0.78rem] text-subtle">
            <th className="py-2.5 pr-3.5 pl-4 align-middle"><SelectBox label="Select all" checked={count === 0 ? false : count === rows.length ? true : "mixed"} onChange={() => setAll(count !== rows.length)} /></th>
            <th className="py-2.5 pr-4 font-medium">Task</th>
            {ALL_TASK_COLUMNS.filter((c) => cols.includes(c.id)).map((c) => (
              <th key={c.id} className="py-2.5 pr-4 font-medium" aria-sort={sort.key === c.id ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
                {sortable.has(c.id) ? <button type="button" onClick={() => sortBy(c.id as SortKey)} className="inline-flex cursor-pointer items-center gap-1 hover:text-fg">{c.label}{sort.key === c.id && (sort.dir === 1 ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}</button> : c.label}
              </th>
            ))}
            <th className="relative w-10"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, shown).map((t) => {
            const c = subs.get(t.id);
            const done = t.status === "completed";
            return (
              <tr key={t.id} onClick={() => openTask(t.id)} className={cn("row-h group cursor-pointer border-b border-border transition-colors last:border-0 hover:bg-hover/50", selected.has(t.id) && "bg-accent-soft")}>
                <td className="py-[calc(0.45rem*var(--pad))] pr-3.5 pl-4 align-middle"><SelectBox label={`Select ${t.title}`} checked={selected.has(t.id)} onChange={() => toggle(t.id)} /></td>
                <td className="w-full max-w-0 min-w-64 py-1 pr-4">
                  <span className="flex min-w-60 items-center gap-3">
                    <CheckCircle checked={done} label={`Complete ${t.title}`} onChange={() => void toggleTaskComplete(t.id)} color={done ? undefined : priorityColor(prio.get(t.id)!.label)} />
                    <button type="button" onClick={(e) => { e.stopPropagation(); openTask(t.id); }} className={cn("line-clamp-2 min-w-0 cursor-pointer rounded-sm text-left text-[0.92rem] leading-snug font-medium", done && "text-subtle line-through")}>{t.title}</button>
                    {t.pinned && <Pin size={12} className="shrink-0 text-accent-ink" aria-label="Pinned" />}
                    {c && <span className="shrink-0 text-[0.76rem] text-subtle tabular">{c.done}/{c.total}</span>}
                  </span>
                </td>
                {ALL_TASK_COLUMNS.filter((x) => cols.includes(x.id)).map((x) => <td key={x.id} className="pr-4">{cell(t, x.id)}</td>)}
                <td className="pr-2.5" onClick={(e) => e.stopPropagation()}><TaskMenu task={t} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <More left={rows.length - shown} show={showMore} />
    </div>
  );
}

function Board({ rows }: { rows: Task[] }) {
  const prio = usePriorities();
  const subs = useSubtaskCounts();
  const openTask = useUI((s) => s.openTask);
  const openQuickAdd = useUI((s) => s.openQuickAdd);
  const phone = usePhone();
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  const { shown, showMore } = useGradual("board");
  return (
    <div className="grid grid-cols-4 gap-4 max-[1180px]:grid-flow-col max-[1180px]:auto-cols-[16rem] max-[1180px]:grid-cols-none max-[1180px]:overflow-x-auto max-[1180px]:pb-3 phone:-mx-5 phone:auto-cols-[82%] phone:gap-3 phone:snap-x phone:snap-mandatory phone:scroll-px-5 phone:px-5 phone:[&>*]:snap-start">
      {BOARD_STATUSES.map((st) => {
        const list = rows.filter((t) => t.status === st);
        const cards = list.slice(0, shown);
        return (
          <section key={st} aria-label={statusLabel(st)} onDragOver={(e) => { e.preventDefault(); setOver(st); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
            onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData("text/plain") || drag; if (id) void setTaskStatus(id, st); setDrag(null); setOver(null); }}
            className={cn("flex min-h-[26rem] flex-col rounded-lg bg-card-2/60 p-2.5 transition-colors", over === st && drag && "bg-accent-soft")}>
            <h2 className="flex items-center justify-between px-1.5 pt-1 pb-3 text-[0.88rem] font-semibold">{statusLabel(st)}<span className="font-normal text-subtle tabular">{list.length}</span></h2>
            <div className="flex-1 space-y-2">
              {cards.map((t) => {
                const c = subs.get(t.id);
                return (
                  <article key={t.id} draggable={!phone} onDragStart={(e) => { e.dataTransfer.setData("text/plain", t.id); e.dataTransfer.effectAllowed = "move"; setDrag(t.id); }} onDragEnd={() => { setDrag(null); setOver(null); }}
                    className={cn("cursor-grab rounded-md border border-border bg-card p-3 transition-[border-color,opacity] hover:border-border-strong active:cursor-grabbing", drag === t.id && "opacity-40")}>
                    <div className="flex items-start gap-1">
                      <button type="button" onClick={() => openTask(t.id)} className={cn("min-w-0 flex-1 cursor-pointer rounded-sm text-left text-[0.91rem] leading-snug font-medium", st === "completed" && "text-subtle line-through")}>{t.title}</button>
                      <span className="-mt-1 -mr-1.5"><TaskMenu task={t} /></span>
                    </div>
                    {phone && <div className="mt-1 -ml-2.5"><StatusSelect task={t} /></div>}
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1"><CourseTag courseId={t.courseId} /><DueText task={t} /></div>
                    <div className="mt-2.5 flex items-center justify-between">{st !== "completed" ? <PriorityBadge p={prio.get(t.id)!} /> : <span />}{c && <span className="text-[0.76rem] text-subtle tabular">{c.done}/{c.total}</span>}</div>
                  </article>
                );
              })}
              <More left={list.length - shown} show={showMore} />
              {!list.length && <p className="px-2 py-6 text-center text-[0.83rem] text-subtle">{phone ? "Nothing here" : "Drop tasks here"}</p>}
            </div>
            {st === "not_started" && <Button variant="ghost" size="sm" icon={Plus} className="mt-2 justify-start" onClick={() => openQuickAdd({ kind: "task" })}>Add task</Button>}
          </section>
        );
      })}
    </div>
  );
}

function Groups({ groups, hideCourse }: { groups: { key: string; label: string; color: string; rows: Task[] }[]; hideCourse?: boolean }) {
  const { shown, showMore } = useGradual("groups");
  let room = shown; // shared by the groups, top to bottom
  const parts = groups.filter((g) => g.rows.length).map((g) => {
    const rows = g.rows.slice(0, Math.max(0, room));
    room -= g.rows.length;
    return { ...g, total: g.rows.length, rows };
  });
  return (
    <div className="space-y-8">
      {parts.filter((g) => g.rows.length).map((g) => (
        <section key={g.key}>
          <h2 className="mb-2.5 flex items-center gap-2.5 font-display text-[calc(1.15rem*var(--display-scale))]"><Dot color={g.color} size={9} />{g.label}<span className="font-sans text-[0.84rem] font-normal tracking-normal text-subtle tabular">{g.total}</span></h2>
          <div className="surface px-5 py-1 phone:px-4">{g.rows.map((t) => <TaskRow key={t.id} task={t} hideCourse={hideCourse} />)}</div>
        </section>
      ))}
      <More left={-room} show={showMore} />
    </div>
  );
}
