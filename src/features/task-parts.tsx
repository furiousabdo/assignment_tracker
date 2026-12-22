import { memo, useEffect, useState, type ReactNode } from "react";
import { Archive, ArchiveRestore, Copy, Ellipsis, ExternalLink, FileText, Link2, Lock, Paperclip, Pin, PinOff, Play, Plus, Repeat, Sun, Tag as TagIcon, Trash2, X } from "lucide-react";
import { Button, CheckCircle, Dot, IconButton, Input, Menu, Popover, Select, Tip, type MenuItem } from "@/components/ui";
import { COURSE_COLORS, priorityLabel, PRIORITIES, statusLabel, TASK_STATUSES, taskTypeLabel } from "@/lib/constants";
import { canAttachFiles, fileState, openExternal, openFile, pickFilePath, type FileState } from "@/lib/native";
import type { PriorityResult } from "@/lib/priority";
import type { Resource, Task, TaskStatus } from "@/lib/types";
import { usePhone } from "@/lib/phone";
import { cn, daysUntil, fileNameOf, formatDay, formatMinutes, normaliseUrl, relativeDue, todayKey } from "@/lib/utils";
import { addResource, archiveTask, createTag, deleteResource, deleteTask, duplicateTask, toggleTaskComplete, unarchiveTask, updateResource, updateTask, useData } from "@/store/data";
import { useBlocked, useCourseMap, usePriorities, useSubtaskCounts } from "@/store/selectors";
import { startTimer } from "@/store/timer";
import { toast, useUI } from "@/store/ui";

export const priorityColor = (p: string) => `var(--p-${p})`;

/** Score + label. Manual overrides carry a pin so they never pass as calculated. */
export function PriorityBadge({ p, showScore = true }: { p: PriorityResult; showScore?: boolean }) {
  return (
    <Tip label={p.explanation}>
      <span tabIndex={0} className={cn("inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-[0.78rem] font-medium whitespace-nowrap", p.manual && "border border-dashed border-border-strong")} style={{ background: p.manual ? undefined : `color-mix(in oklab, ${priorityColor(p.label)} 13%, transparent)` }}>
        {p.manual ? <Pin size={11} aria-label="Set manually" style={{ color: priorityColor(p.label) }} /> : <Dot color={priorityColor(p.label)} size={7} />}
        {priorityLabel(p.label)}
        {showScore && <span className="tabular opacity-80">{p.score}</span>}
      </span>
    </Tip>
  );
}

export function CourseTag({ courseId, className }: { courseId: string | null; className?: string }) {
  const c = useCourseMap().get(courseId ?? "");
  if (!c) return null;
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5 text-[0.82rem] text-muted", className)}>
      <Dot color={c.color} size={7} />
      <span className="truncate">{c.code || c.name}</span>
    </span>
  );
}

export function DueText({ task, className }: { task: Pick<Task, "dueDate" | "dueTime" | "status">; className?: string }) {
  const n = daysUntil(task.dueDate);
  const open = task.status !== "completed" && task.status !== "archived";
  if (n === null) return <span className={cn("text-[0.82rem] text-subtle", className)}>No deadline</span>;
  return <span className={cn("text-[0.82rem] whitespace-nowrap text-muted", open && n < 0 && "font-medium text-danger", open && n >= 0 && n <= 1 && "font-medium text-fg", className)}>{open ? relativeDue(task.dueDate, task.dueTime) : `Due ${formatDay(task.dueDate, "d MMM")}`}</span>;
}

export function StatusSelect({ task }: { task: Task }) {
  return <Select<TaskStatus> size="sm" label={`Status of ${task.title}`} value={task.status} onChange={(v) => v && void updateTask(task.id, { status: v })} options={TASK_STATUSES} className="w-32 border-transparent bg-transparent hover:border-border-strong" />;
}

export function taskMenuItems(t: Task): (MenuItem | "separator" | { heading: string })[] {
  const today = todayKey();
  return [
    { label: "Start focus session", icon: Play, onSelect: () => { startTimer({ taskId: t.id }); useUI.getState().navigate("focus"); } },
    t.plannedFor === today
      ? { label: "Remove from today's plan", icon: Sun, onSelect: () => void updateTask(t.id, { plannedFor: null }) }
      : { label: "Plan for today", icon: Sun, onSelect: () => void updateTask(t.id, { plannedFor: today }) },
    { label: t.pinned ? "Unpin" : "Pin", icon: t.pinned ? PinOff : Pin, onSelect: () => void updateTask(t.id, { pinned: !t.pinned }) },
    { label: "Duplicate", icon: Copy, onSelect: () => void duplicateTask(t.id) },
    { heading: "Set priority" },
    { label: "Automatic", checked: !t.manualPriority, onSelect: () => void updateTask(t.id, { manualPriority: null }) },
    ...PRIORITIES.map((p) => ({ label: p.label, color: priorityColor(p.value), checked: t.manualPriority === p.value, onSelect: () => void updateTask(t.id, { manualPriority: p.value }) })),
    "separator",
    t.status === "archived"
      ? { label: "Restore from archive", icon: ArchiveRestore, onSelect: () => void unarchiveTask(t.id) }
      : { label: "Archive", icon: Archive, onSelect: () => void archiveTask(t.id) },
    { label: "Delete", icon: Trash2, danger: true, onSelect: () => void deleteTask(t.id) },
  ];
}

export function TaskMenu({ task }: { task: Task }) {
  return (
    <Menu
      label={`Actions for ${task.title}`}
      items={() => taskMenuItems(task)}
      trigger={
        <button type="button" aria-label={`Actions for ${task.title}`} onClick={(e) => e.stopPropagation()} className="inline-flex size-7 cursor-pointer items-center justify-center rounded-sm text-subtle hover:bg-hover hover:text-fg data-[state=open]:bg-hover phone:size-10 phone:-mr-2.5">
          <Ellipsis size={16} />
        </button>
      }
    />
  );
}

/** Compact row used across dashboard, course, project and planning screens. */
export const TaskRow = memo(function TaskRow({ task, trailing, hideCourse }: { task: Task; trailing?: ReactNode; hideCourse?: boolean }) {
  const p = usePriorities().get(task.id);
  const subs = useSubtaskCounts().get(task.id);
  const blocked = useBlocked().has(task.id);
  const openTask = useUI((s) => s.openTask);
  const done = task.status === "completed";
  const phone = usePhone();
  return (
    <div className="group row-h flex items-center gap-3.5 border-b border-border py-2.5 last:border-0">
      <CheckCircle checked={done} onChange={() => void toggleTaskComplete(task.id)} label={`Complete ${task.title}`} color={p && !done ? priorityColor(p.label) : undefined} />
      <button type="button" onClick={() => openTask(task.id)} className="min-w-0 flex-1 cursor-pointer rounded-sm text-left">
        <span className={cn("flex items-center gap-2 text-[0.94rem] font-medium", done && "text-subtle line-through")}>
          <span className="line-clamp-2 min-w-0 break-words">{task.title}</span>
          {task.pinned && <Pin size={12} className="shrink-0 text-accent-ink" aria-label="Pinned" />}
          {task.recurrence !== "none" && <Repeat size={12} className="shrink-0 text-subtle" aria-label="Repeats" />}
          {blocked && !done && <Lock size={12} className="shrink-0 text-warning" aria-label="Waiting on another task" />}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.82rem] text-muted">
          {phone && p && !done && <span className="inline-flex items-center gap-1 font-medium" style={{ color: `color-mix(in oklab, ${priorityColor(p.label)} 58%, var(--fg))` }}>{p.manual && <Pin size={10} aria-label="Set manually" />}{priorityLabel(p.label)}</span>}
          {phone && task.dueDate && <DueText task={task} />}
          {!hideCourse && <CourseTag courseId={task.courseId} />}
          {!phone && <span>{taskTypeLabel(task.type)}</span>}
          {task.estimatedMinutes > 0 && <span className="tabular">{formatMinutes(task.estimatedMinutes)}</span>}
          {subs && <span className="tabular">{subs.done} of {subs.total} steps</span>}
          {task.status !== "not_started" && !done && <span>{statusLabel(task.status)}</span>}
        </span>
      </button>
      {trailing}
      {!phone && <DueText task={task} />}
      {!phone && p && !done && <PriorityBadge p={p} />}
      <TaskMenu task={task} />
    </div>
  );
});

// Pickers -----------------------------------------------------------------------------

export function CourseSelect({ value, onChange, size, className, noneLabel = "No course" }: { value: string | null; onChange: (v: string | null) => void; size?: "sm" | "md"; className?: string; noneLabel?: string }) {
  const courses = useData((s) => s.courses);
  return <Select label="Course" size={size} className={className} value={courses.some((c) => c.id === value) ? value : null} onChange={onChange} noneLabel={noneLabel} options={courses.filter((c) => !c.archived || c.id === value).map((c) => ({ value: c.id, label: c.name, color: c.color }))} />;
}

export function ProjectSelect({ value, onChange, size }: { value: string | null; onChange: (v: string | null) => void; size?: "sm" | "md" }) {
  const projects = useData((s) => s.projects);
  return <Select label="Project" size={size} value={projects.some((p) => p.id === value) ? value : null} onChange={onChange} noneLabel="No project" options={projects.filter((p) => p.status !== "archived" || p.id === value).map((p) => ({ value: p.id, label: p.name }))} />;
}

export function TagPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const tags = useData((s) => s.tags);
  const [text, setText] = useState("");
  const shown = tags.filter((t) => t.name.toLowerCase().includes(text.trim().replace(/^#/, "").toLowerCase()));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const add = async () => {
    const t = await createTag(text, COURSE_COLORS[tags.length % COURSE_COLORS.length]);
    if (t && !value.includes(t.id)) onChange([...value, t.id]);
    setText("");
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {value.map((id) => {
        const t = tags.find((x) => x.id === id);
        return t ? (
          <span key={id} className="inline-flex h-7 items-center gap-1.5 rounded-sm bg-card-2 pr-1 pl-2.5 text-[0.82rem]">
            <Dot color={t.color} size={6} />
            {t.name}
            <button type="button" aria-label={`Remove tag ${t.name}`} onClick={() => toggle(id)} className="inline-flex size-5 cursor-pointer items-center justify-center rounded-sm text-subtle hover:text-fg"><X size={12} /></button>
          </span>
        ) : null;
      })}
      <Popover align="start" className="w-60 p-2" trigger={<Button size="sm" variant="ghost" icon={TagIcon}>{value.length ? "Edit" : "Add tag"}</Button>}>
        <Input autoFocus placeholder="Find or create a tag" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && text.trim()) { e.preventDefault(); void add(); } }} />
        <div className="mt-1.5 max-h-52 overflow-y-auto">
          {shown.map((t) => (
            <button key={t.id} type="button" role="checkbox" aria-checked={value.includes(t.id)} onClick={() => toggle(t.id)} className={cn("flex h-8 w-full cursor-pointer items-center gap-2 rounded-sm px-2 text-left text-[0.86rem] hover:bg-hover", value.includes(t.id) && "font-medium")}>
              <Dot color={t.color} />
              <span className="flex-1 truncate">{t.name}</span>
              {value.includes(t.id) && <span className="text-accent-ink">✓</span>}
            </button>
          ))}
          {text.trim() && !tags.some((t) => t.name.toLowerCase() === text.trim().toLowerCase()) && (
            <button type="button" onClick={() => void add()} className="flex h-8 w-full cursor-pointer items-center gap-2 rounded-sm px-2 text-left text-[0.86rem] hover:bg-hover"><Plus size={14} /> Create “{text.trim()}”</button>
          )}
          {!tags.length && !text && <p className="px-2 py-2 text-[0.82rem] text-muted">Type a name and press Enter.</p>}
        </div>
      </Popover>
    </div>
  );
}

// Resources (links and file references) -------------------------------------------------

export function ResourceRow({ r, showCourse }: { r: Resource; showCourse?: boolean }) {
  const [state, setState] = useState<FileState>("unknown");
  const isFile = !!r.filePath;
  useEffect(() => {
    if (isFile) void fileState(r.filePath).then(setState);
  }, [isFile, r.filePath]);
  const open = async () => {
    try {
      if (isFile) await openFile(r.filePath);
      else await openExternal(r.url);
    } catch (e) {
      toast({ title: "Couldn't open that", description: e instanceof Error ? e.message : String(e), tone: "error" });
      if (isFile) setState(await fileState(r.filePath));
    }
  };
  const locate = async () => {
    const p = await pickFilePath();
    if (p) await updateResource(r.id, { filePath: p });
  };
  return (
    <div className="group flex items-center gap-3 border-b border-border py-2.5 last:border-0">
      {isFile ? <FileText size={16} strokeWidth={1.6} className="shrink-0 text-muted" /> : <Link2 size={16} strokeWidth={1.6} className="shrink-0 text-muted" />}
      <button type="button" onClick={() => void open()} className="min-w-0 flex-1 cursor-pointer rounded-sm text-left">
        <span className="block truncate text-[0.9rem] font-medium">{r.title}</span>
        <span className="block truncate text-[0.78rem] text-subtle">{isFile ? r.filePath : r.url.replace(/^https?:\/\/(www\.)?/, "")}</span>
      </button>
      {showCourse && <CourseTag courseId={r.courseId} className="max-w-32" />}
      {state === "missing" && <Button size="sm" variant="ghost" className="text-danger" onClick={() => void locate()}>Missing. Locate…</Button>}
      <IconButton icon={ExternalLink} label="Open" size={15} onClick={() => void open()} />
      <IconButton icon={Trash2} label="Remove reference" size={15} onClick={() => void deleteResource(r.id)} />
    </div>
  );
}

export function ResourceAdder({ owner, kind }: { owner: { taskId?: string; projectId?: string; courseId?: string | null }; kind?: Resource["kind"] }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const phone = usePhone();
  const add = async () => {
    const clean = normaliseUrl(url);
    if (!clean) return setError("Enter a full web address, like moma.org/collection.");
    const u = new URL(clean);
    await addResource({ ...owner, kind: kind ?? "link", title: u.hostname.replace(/^www\./, "") + (u.pathname.length > 1 ? decodeURI(u.pathname).replace(/\/$/, "") : ""), url: clean });
    setUrl("");
    setError("");
  };
  const attach = async () => {
    const p = await pickFilePath();
    if (p) await addResource({ ...owner, kind: kind ?? (/\.pdf$/i.test(p) ? "pdf" : "file"), title: fileNameOf(p), filePath: p });
  };
  return (
    <div>
      <div className="flex gap-2">
        <Input aria-label="Link address" placeholder="Paste a link" value={url} aria-invalid={!!error} onChange={(e) => { setUrl(e.target.value); setError(""); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void add(); } }} />
        <Button onClick={() => void add()} disabled={!url.trim()}>Add link</Button>
        {canAttachFiles() ? (
          <Button icon={Paperclip} onClick={() => void attach()}>Attach file</Button>
        ) : phone ? null : (
          <Tip label="Files can be attached in the desktop app"><span><Button icon={Paperclip} disabled>Attach file</Button></span></Tip>
        )}
      </div>
      {error && <p role="alert" className="mt-1.5 text-[0.8rem] text-danger">{error}</p>}
    </div>
  );
}
