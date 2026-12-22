import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Ellipsis, GripVertical, Lock, PanelRightClose, Pin, Play, Plus, Trash2, X } from "lucide-react";
import { AutoText, Button, CheckCircle, Field, FieldGroup, IconButton, Input, LinkButton, Menu, Modal, Progress, Scale, Select, Sheet } from "@/components/ui";
import { PRIORITIES, RECURRENCES, TASK_STATUSES, TASK_TYPES } from "@/lib/constants";
import type { PriorityLabel, Recurrence, Task, TaskStatus, TaskType } from "@/lib/types";
import { usePhone } from "@/lib/phone";
import { clamp, cn, formatMinutes, fromNow } from "@/lib/utils";
import {
  addDependency, addNote, addSubtask, deleteSubtask, removeDependency, reorderSubtasks, saveTemplate, setTaskTags, submitAssignment, toggleTaskComplete,
  trackRecent, updateSubtask, updateTask, upsertAssignment, useData,
} from "@/store/data";
import { usePriorities } from "@/store/selectors";
import { startTimer } from "@/store/timer";
import { useUI } from "@/store/ui";
import { CourseSelect, PriorityBadge, priorityColor, ProjectSelect, ResourceAdder, ResourceRow, TagPicker, taskMenuItems } from "./task-parts";

export function TaskSheet() {
  const id = useUI((s) => s.openTaskId);
  const close = useUI((s) => s.openTask);
  const task = useData((s) => s.tasks.find((t) => t.id === id));
  useEffect(() => {
    if (id) void trackRecent("task", id);
  }, [id]);
  return (
    <Sheet open={!!task} onClose={() => close(null)} title={task?.title ?? "Task"}>
      {task && <Body key={task.id} task={task} onClose={() => close(null)} />}
    </Sheet>
  );
}

export function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="border-t border-border px-7 py-5 phone:px-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[0.95rem] font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export function NumberInput({ value, onSave, max = 100000, step = 1, label, suffix }: { value: number; onSave: (n: number) => void; max?: number; step?: number; label: string; suffix?: string }) {
  const [v, setV] = useState(String(value));
  useEffect(() => setV(String(value)), [value]);
  const commit = () => {
    const n = clamp(Number(v) || 0, 0, max);
    setV(String(n));
    if (n !== value) onSave(n);
  };
  return (
    <span className="relative block">
      <Input type="number" min={0} max={max} step={step} aria-label={label} value={v} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} className={suffix ? "pr-10" : ""} />
      {suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[0.8rem] text-subtle">{suffix}</span>}
    </span>
  );
}

function Body({ task, onClose }: { task: Task; onClose: () => void }) {
  const data = useData();
  const p = usePriorities().get(task.id)!;
  const navigate = useUI((s) => s.navigate);
  const openTask = useUI((s) => s.openTask);
  const set = (patch: Partial<Task>) => void updateTask(task.id, patch);
  const asg = data.assignments.find((a) => a.taskId === task.id);
  const subs = data.subtasks.filter((s) => s.taskId === task.id).sort((a, b) => a.sortOrder - b.sortOrder);
  const deps = data.dependencies.filter((d) => d.taskId === task.id).map((d) => data.tasks.find((t) => t.id === d.dependsOnId)).filter((t) => !!t);
  const resources = data.resources.filter((r) => r.taskId === task.id);
  const notes = data.notes.filter((n) => n.taskId === task.id);
  const tagIds = data.taskTags.filter((t) => t.taskId === task.id).map((t) => t.tagId);
  const milestones = data.milestones.filter((m) => m.projectId === task.projectId);
  const done = task.status === "completed";
  const phone = usePhone();
  const [step, setStep] = useState("");
  const [why, setWhy] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const [tplName, setTplName] = useState<string | null>(null);

  const dropOn = (target: string) => {
    if (!drag || drag === target) return;
    const ids = subs.map((s) => s.id).filter((x) => x !== drag);
    const from = subs.findIndex((s) => s.id === drag);
    const to = subs.findIndex((s) => s.id === target);
    ids.splice(ids.indexOf(target) + (from < to ? 1 : 0), 0, drag);
    void reorderSubtasks(task.id, ids);
    setDrag(null);
  };

  const moveStep = (from: number, to: number) => {
    const ids = subs.map((s) => s.id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    void reorderSubtasks(task.id, ids);
  };

  return (
    <>
      <div data-tauri-drag-region="deep" className="flex h-[4.2rem] shrink-0 items-center gap-1.5 border-b border-border pr-[calc(1rem+var(--controls-w))] pl-7 phone:h-15 phone:gap-1 phone:pr-2 phone:pl-5">
        {asg ? (
          <Button size="sm" variant={asg.submittedAt ? "secondary" : "primary"} onClick={() => void submitAssignment(task.id, !asg.submittedAt)}>
            {asg.submittedAt ? "Undo submission" : "Mark submitted"}
          </Button>
        ) : (
          <Button size="sm" variant={done ? "secondary" : "primary"} onClick={() => void toggleTaskComplete(task.id)}>{done ? "Reopen" : "Complete"}</Button>
        )}
        <Button size="sm" variant="ghost" icon={Play} onClick={() => { startTimer({ taskId: task.id }); onClose(); navigate("focus"); }}>Focus</Button>
        <span className="flex-1" />
        <span className="mr-1 truncate text-[0.76rem] text-subtle phone:hidden">Saved {fromNow(task.updatedAt)}</span>
        <IconButton icon={Pin} label={task.pinned ? "Unpin" : "Pin"} active={task.pinned} onClick={() => set({ pinned: !task.pinned })} />
        <Menu
          label="Task actions"
          items={[...taskMenuItems(task).slice(3), "separator", { label: "Save as template", icon: Plus, onSelect: () => setTplName(task.title) }]}
          trigger={<button type="button" aria-label="More actions" className="inline-flex size-8 phone:size-10 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-hover hover:text-fg"><Ellipsis size={17} /></button>}
        />
        <IconButton icon={phone ? X : PanelRightClose} label="Close panel" onClick={onClose} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pb-10">
        <div className="px-7 pt-6 pb-5 phone:px-5 phone:pt-4">
          <AutoText multiline required aria-label="Title" rows={1} value={task.title} maxLength={300} onSave={(title) => set({ title: title.trim() })} className="-ml-2 min-h-0 resize-none border-transparent bg-transparent px-2 py-1 font-display text-[1.55rem] leading-snug [field-sizing:content] hover:border-border" />
          <AutoText multiline aria-label="Description" placeholder="Add a description" value={task.description} onSave={(description) => set({ description })} className="mt-1 -ml-2 min-h-10 resize-none border-transparent bg-transparent px-2 py-1 text-muted [field-sizing:content] hover:border-border" />
        </div>

        <div className="mx-7 mb-6 rounded-md bg-card-2 p-4 phone:mx-5">
          <div className="flex items-center gap-3 phone:flex-col phone:items-start phone:gap-2">
            <PriorityBadge p={p} />
            <p className="flex-1 text-[0.86rem] leading-relaxed text-muted">{p.explanation}</p>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-4">
            <LinkButton onClick={() => setWhy(!why)} aria-expanded={why}>{why ? "Hide" : "See"} the calculation</LinkButton>
            {p.manual && <LinkButton onClick={() => set({ manualPriority: null })}>Return to automatic</LinkButton>}
          </div>
          {why && (
            <table className="mt-3 w-full text-[0.82rem]">
              <tbody>
                {p.factors.map((f) => (
                  <tr key={f.key}>
                    <td className="py-1 pr-3 whitespace-nowrap">{f.label}</td>
                    <td className="w-full"><Progress value={f.value * 100} label={f.label} className="bg-card" /></td>
                    <td className="py-1 pl-3 text-right whitespace-nowrap text-muted tabular">{f.points.toFixed(1)} of {Math.round(f.weight)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="grid grid-cols-2 gap-x-5 gap-y-4 px-7 pb-6 phone:gap-x-3 phone:px-5">
          <Field label="Status"><Select<TaskStatus> label="Status" value={task.status} options={TASK_STATUSES} onChange={(v) => v && set({ status: v })} /></Field>
          <Field label="Type"><Select<TaskType> label="Type" value={task.type} options={TASK_TYPES} onChange={(v) => v && set({ type: v })} /></Field>
          <Field label="Course"><CourseSelect value={task.courseId} onChange={(courseId) => set({ courseId })} /></Field>
          <Field label="Project"><ProjectSelect value={task.projectId} onChange={(projectId) => set({ projectId, milestoneId: null })} /></Field>
          <Field label="Due date"><Input type="date" value={task.dueDate ?? ""} onChange={(e) => set({ dueDate: e.target.value || null, ...(e.target.value ? {} : { dueTime: null, recurrence: "none" }) })} /></Field>
          <Field label="Due time"><Input type="time" disabled={!task.dueDate} value={task.dueTime ?? ""} onChange={(e) => set({ dueTime: e.target.value || null })} /></Field>
          <FieldGroup label="Importance"><Scale label="Importance" value={task.importance} onChange={(importance) => set({ importance })} /></FieldGroup>
          <FieldGroup label="Difficulty"><Scale label="Difficulty" low="Easy" high="Hard" value={task.difficulty} onChange={(difficulty) => set({ difficulty })} /></FieldGroup>
          <Field label="Estimated time"><NumberInput label="Estimated minutes" suffix="min" step={15} value={task.estimatedMinutes} onSave={(estimatedMinutes) => set({ estimatedMinutes })} /></Field>
          <Field label="Time spent" hint={task.actualMinutes >= 60 ? formatMinutes(task.actualMinutes) : undefined}><NumberInput label="Minutes spent" suffix="min" step={5} value={task.actualMinutes} onSave={(actualMinutes) => set({ actualMinutes })} /></Field>
          <Field label={`Priority boost, ${task.boost}%`}><Commit value={task.boost} label="Priority boost" onSave={(boost) => set({ boost })} /></Field>
          <Field label={`Progress, ${task.progress}%`} hint={subs.length ? "Calculated from steps" : undefined}><Commit value={task.progress} label="Progress" disabled={!!subs.length} onSave={(progress) => set({ progress })} /></Field>
          <Field label="Priority"><Select<PriorityLabel> label="Priority" noneLabel={`Automatic (${p.autoLabel})`} value={task.manualPriority} onChange={(manualPriority) => set({ manualPriority })} options={PRIORITIES.map((x) => ({ ...x, color: priorityColor(x.value) }))} /></Field>
          <Field label="Repeats" hint={task.dueDate ? undefined : "Set a due date first"}>
            {task.dueDate ? <Select<Recurrence> label="Repeats" value={task.recurrence} options={RECURRENCES} onChange={(v) => v && set({ recurrence: v })} /> : <Input disabled value="Does not repeat" readOnly />}
          </Field>
          {task.projectId && milestones.length > 0 && (
            <Field label="Milestone" className="col-span-2"><Select label="Milestone" noneLabel="No milestone" value={task.milestoneId} onChange={(milestoneId) => set({ milestoneId })} options={milestones.map((m) => ({ value: m.id, label: m.title }))} /></Field>
          )}
          <FieldGroup label="Tags" className="col-span-2"><TagPicker value={tagIds} onChange={(ids) => void setTaskTags(task.id, ids)} /></FieldGroup>
        </div>

        <Section title={subs.length ? `Steps, ${subs.filter((s) => s.done).length} of ${subs.length}` : "Steps"}>
          {subs.map((s, i) => (
            <div key={s.id} draggable={!phone} onDragStart={() => setDrag(s.id)} onDragOver={(e) => e.preventDefault()} onDrop={() => dropOn(s.id)} className={cn("group flex items-center gap-2.5 py-0.5", drag === s.id && "opacity-40")}>
              <GripVertical size={14} className="-ml-4 cursor-grab text-subtle opacity-0 group-hover:opacity-100 phone:hidden" aria-hidden />
              <CheckCircle size={17} checked={s.done} label={s.title} onChange={() => void updateSubtask(s.id, { done: !s.done })} />
              <AutoText required aria-label="Step" value={s.title} onSave={(title) => void updateSubtask(s.id, { title: title.trim() })} className={cn("h-8 border-transparent bg-transparent px-1.5", s.done && "text-subtle line-through")} />
              {phone ? (
                <Menu label={`Actions for ${s.title}`} trigger={<button type="button" aria-label={`Actions for ${s.title}`} className="-mr-2 inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-subtle"><Ellipsis size={16} /></button>}
                  items={[
                    ...(i > 0 ? [{ label: "Move up", icon: ArrowUp, onSelect: () => moveStep(i, i - 1) }] : []),
                    ...(i < subs.length - 1 ? [{ label: "Move down", icon: ArrowDown, onSelect: () => moveStep(i, i + 1) }] : []),
                    { label: "Delete step", icon: Trash2, danger: true, onSelect: () => void deleteSubtask(s.id) },
                  ]} />
              ) : <IconButton icon={Trash2} size={14} label="Delete step" onClick={() => void deleteSubtask(s.id)} className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 touch:opacity-100" />}
            </div>
          ))}
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void addSubtask(task.id, step); setStep(""); }}>
            <Input aria-label="New step" placeholder="Add a step" value={step} onChange={(e) => setStep(e.target.value)} />
            <Button type="submit" disabled={!step.trim()}>Add</Button>
          </form>
        </Section>

        {asg ? (
          <Section title="Submission" action={asg.submittedAt ? <span className="text-[0.82rem] text-success">Submitted {fromNow(asg.submittedAt)}</span> : undefined}>
            <div className="grid grid-cols-2 gap-5">
              <Field label="How it's submitted"><AutoText value={asg.submissionMethod} placeholder="Portal, email, in class" onSave={(submissionMethod) => void upsertAssignment(task.id, { submissionMethod })} /></Field>
              <Field label="Share of final grade"><NumberInput label="Grade weight" suffix="%" max={100} value={asg.gradeWeight ?? 0} onSave={(n) => void upsertAssignment(task.id, { gradeWeight: n || null })} /></Field>
            </div>
            <Field label="Research notes" className="mt-4"><AutoText multiline rows={4} value={asg.researchNotes} placeholder="Sources, quotes, arguments to follow up" onSave={(researchNotes) => void upsertAssignment(task.id, { researchNotes })} /></Field>
          </Section>
        ) : (
          <Section title="Submission">
            <Button size="sm" onClick={() => void upsertAssignment(task.id, {})}>Track as an assignment</Button>
          </Section>
        )}

        <Section title="Waiting on">
          {deps.map((d) => (
            <div key={d.id} className="flex items-center gap-2.5 py-1.5 text-[0.9rem]">
              <Lock size={14} className={d.status === "completed" ? "text-subtle" : "text-warning"} aria-hidden />
              <button type="button" className={cn("flex-1 cursor-pointer truncate text-left hover:underline", d.status === "completed" && "text-subtle line-through")} onClick={() => openTask(d.id)}>{d.title}</button>
              <IconButton icon={X} size={14} label={`Stop waiting on ${d.title}`} onClick={() => void removeDependency(task.id, d.id)} />
            </div>
          ))}
          <Select label="Add a dependency" value={null} placeholder="Choose a task that must be finished first" onChange={(v) => v && void addDependency(task.id, v)} options={data.tasks.filter((t) => t.id !== task.id && t.status !== "archived" && t.status !== "completed" && !deps.some((d) => d.id === t.id)).map((t) => ({ value: t.id, label: t.title }))} />
        </Section>

        <Section title="Links and files">
          <div className="mb-3 empty:hidden">{resources.map((r) => <ResourceRow key={r.id} r={r} />)}</div>
          <ResourceAdder owner={{ taskId: task.id, courseId: task.courseId }} />
        </Section>

        <Section title="Notes" action={<Button size="sm" variant="ghost" icon={Plus} onClick={() => void addNote({ title: task.title, taskId: task.id, courseId: task.courseId, projectId: task.projectId }).then((n) => { onClose(); navigate("notes", n.id); })}>Full note</Button>}>
          <AutoText multiline aria-label="Notes" rows={3} placeholder="Quick notes for this task" value={task.notes} onSave={(n) => set({ notes: n })} />
          {notes.map((n) => <LinkButton key={n.id} className="mt-2.5 block" onClick={() => { onClose(); navigate("notes", n.id); }}>{n.title || "Untitled note"}</LinkButton>)}
        </Section>

        <p className="px-7 phone:px-5 pt-2 text-[0.76rem] text-subtle">Created {fromNow(task.createdAt)}{task.completedAt && `, completed ${fromNow(task.completedAt)}`}</p>
      </div>

      <Modal open={tplName !== null} onClose={() => setTplName(null)} title="Save as template" description="Reuse this task's type, course, ratings and steps from Quick add." width={420}
        footer={<><Button variant="ghost" onClick={() => setTplName(null)}>Cancel</Button><Button variant="primary" onClick={() => { void saveTemplate(tplName ?? "", task.id); setTplName(null); }}>Save template</Button></>}>
        <Field label="Template name"><Input value={tplName ?? ""} onChange={(e) => setTplName(e.target.value)} /></Field>
      </Modal>
    </>
  );
}

/** Range input that writes to the database once, on release. */
export function Commit({ value, onSave, label, disabled, min = 0, max = 100, step = 5 }: { value: number; onSave: (n: number) => void; label: string; disabled?: boolean; min?: number; max?: number; step?: number }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const commit = () => v !== value && onSave(v);
  return <input type="range" aria-label={label} disabled={disabled} min={min} max={max} step={step} style={{ "--v": `${((v - min) / (max - min)) * 100}%` } as React.CSSProperties} value={v} onChange={(e) => setV(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit} className="h-9 w-full cursor-pointer disabled:cursor-default disabled:opacity-50" />;
}
