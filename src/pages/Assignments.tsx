import { useMemo, useState } from "react";
import { Plus, Send } from "lucide-react";
import { Button, EmptyState, PageHeader, Progress, Segmented, Select } from "@/components/ui";
import { CourseSelect, CourseTag, DueText, PriorityBadge, TaskMenu } from "@/features/task-parts";
import { ASSIGNMENT_TYPES, TASK_TYPES, taskTypeLabel } from "@/lib/constants";
import { isOpen } from "@/lib/priority";
import { isOverdue } from "@/lib/stats";
import type { TaskType } from "@/lib/types";
import { cn, formatMinutes, fromNow, plural } from "@/lib/utils";
import { submitAssignment, useData } from "@/store/data";
import { usePriorities, useSubtaskCounts } from "@/store/selectors";
import { useUI } from "@/store/ui";

export function Assignments() {
  const { tasks, assignments, resources } = useData();
  const prio = usePriorities();
  const subs = useSubtaskCounts();
  const { openTask, openQuickAdd } = useUI.getState();
  const [tab, setTab] = useState<"open" | "submitted">("open");
  const [course, setCourse] = useState<string | null>(null);
  const [type, setType] = useState<TaskType | null>(null);

  const all = useMemo(() => {
    const byId = new Map(tasks.map((t) => [t.id, t]));
    return assignments.map((a) => ({ a, t: byId.get(a.taskId) })).filter((x): x is { a: typeof x.a; t: NonNullable<typeof x.t> } => !!x.t && x.t.status !== "archived");
  }, [tasks, assignments]);
  const isSubmitted = (x: (typeof all)[number]) => !!x.a.submittedAt || x.t.status === "completed";
  const open = all.filter((x) => !isSubmitted(x));
  const shown = (tab === "open" ? open : all.filter(isSubmitted))
    .filter((x) => (!course || x.t.courseId === course) && (!type || x.t.type === type))
    .sort((x, y) => tab === "open" ? (x.t.dueDate ?? "9999").localeCompare(y.t.dueDate ?? "9999") : (y.a.submittedAt ?? y.t.completedAt ?? "").localeCompare(x.a.submittedAt ?? x.t.completedAt ?? ""));
  const late = open.filter((x) => isOverdue(x.t)).length;

  return (
    <div>
      <PageHeader title="Assignments" description={open.length ? `${open.length} to hand in${late ? `, ${late} overdue` : ""}.` : undefined}
        actions={<Button variant="primary" icon={Plus} onClick={() => openQuickAdd({ kind: "assignment" })}>New assignment</Button>} />
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <Segmented className="phone:w-full" label="Show" value={tab} onChange={setTab} options={[{ value: "open", label: `To hand in (${open.length})` }, { value: "submitted", label: `Submitted (${all.length - open.length})` }]} />
        <span className="flex-1 phone:hidden" />
        <CourseSelect size="sm" className="w-44 phone:w-auto phone:min-w-0 phone:flex-1" noneLabel="All courses" value={course} onChange={setCourse} />
        <Select<TaskType> size="sm" label="Type" className="w-36 phone:w-auto phone:min-w-0 phone:flex-1" noneLabel="All types" value={type} onChange={setType} options={TASK_TYPES.filter((t) => ASSIGNMENT_TYPES.includes(t.value))} />
      </div>
      {shown.length ? (
        <div className="surface divide-y divide-border">
          {shown.map(({ a, t }) => {
            const c = subs.get(t.id);
            const files = resources.filter((r) => r.taskId === t.id).length;
            const done = isSubmitted({ a, t });
            return (
              <article key={t.id} className="grid grid-cols-[minmax(0,1fr)_11rem_16rem] items-center gap-6 px-6 py-[calc(1.05rem*var(--pad))] max-[1100px]:grid-cols-[minmax(0,1fr)_auto] phone:grid-cols-[minmax(0,1fr)] phone:gap-2.5 phone:px-4">
                <div className="min-w-0">
                  <button type="button" onClick={() => openTask(t.id)} className="max-w-full cursor-pointer truncate rounded-sm text-left text-[1rem] font-medium hover:underline hover:underline-offset-4">{t.title}</button>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.83rem] text-muted">
                    <CourseTag courseId={t.courseId} /><span>{taskTypeLabel(t.type)}</span>
                    {done ? <span>Submitted {fromNow(a.submittedAt ?? t.completedAt ?? t.updatedAt)}</span> : <DueText task={t} />}
                    <span className="tabular">{formatMinutes(t.estimatedMinutes)}</span>
                    {a.gradeWeight ? <span className="tabular">{a.gradeWeight}% of grade</span> : null}
                    {files > 0 && <span>{plural(files, "reference")}</span>}
                  </div>
                </div>
                <div className="max-[1100px]:hidden">
                  <div className="mb-1.5 flex justify-between text-[0.78rem] text-muted tabular"><span>{t.progress}%</span>{c && <span>{c.done} of {c.total} steps</span>}</div>
                  <Progress value={t.progress} label={`Progress on ${t.title}`} />
                </div>
                <div className="flex items-center justify-end gap-2 phone:justify-start [&>button:last-child]:phone:ml-auto">
                  {!done && isOpen(t) && <PriorityBadge p={prio.get(t.id)!} />}
                  <Button size="sm" icon={done ? undefined : Send} variant={done ? "ghost" : "secondary"} className={cn(!done && "ml-1")} onClick={() => void submitAssignment(t.id, !done)}>{done ? "Undo" : "Submit"}</Button>
                  <TaskMenu task={t} />
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState art="notes" title={course || type ? "No assignments match" : tab === "open" ? "Nothing to hand in" : "No submissions yet"}
          description={tab === "open" ? "Add an assignment with its deadline, break it into steps, and mark it submitted when it's gone." : "Assignments you mark as submitted are kept here."}
          action={tab === "open" && <Button variant="primary" onClick={() => openQuickAdd({ kind: "assignment", courseId: course })}>Add an assignment</Button>} />
      )}
    </div>
  );
}
