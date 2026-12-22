import { useEffect } from "react";
import { Archive, ChevronLeft, Ellipsis, Plus, Trash2 } from "lucide-react";
import { Figure } from "@/components/charts";
import { AutoText, Button, EmptyState, Field, FieldGroup, LinkButton, Menu, PageHeader, Progress, SectionTitle } from "@/components/ui";
import { ColorPicker } from "@/features/QuickAdd";
import { ResourceAdder, ResourceRow, TaskRow } from "@/features/task-parts";
import { NumberInput } from "@/features/TaskSheet";
import { isOpen } from "@/lib/priority";
import { completionRate, sumSeconds, upcoming } from "@/lib/stats";
import type { Course } from "@/lib/types";
import { formatDay, formatHours, plural, relativeDue } from "@/lib/utils";
import { addNote, deleteCourse, trackRecent, updateCourse, useData } from "@/store/data";
import { projectProgress } from "@/store/selectors";
import { confirmAction, useUI } from "@/store/ui";

export function Courses() {
  const id = useUI((s) => s.route.id);
  const course = useData((s) => s.courses.find((c) => c.id === id));
  return course ? <Detail key={course.id} course={course} /> : <Index />;
}

function Index() {
  const s = useData();
  const { navigate, openQuickAdd } = useUI.getState();
  const live = s.courses.filter((c) => !c.archived);
  const semesters = [...new Set(live.map((c) => c.semester))].sort((a, b) => b.localeCompare(a));
  const next = upcoming(s, 60);
  return (
    <div>
      <PageHeader title="Courses" actions={<Button variant="primary" icon={Plus} onClick={() => openQuickAdd({ kind: "course" })}>New course</Button>} />
      {live.length ? semesters.map((sem) => (
        <section key={sem} className="mb-9">
          {(semesters.length > 1 || sem) && <SectionTitle>{sem || "No semester"}</SectionTitle>}
          <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {live.filter((c) => c.semester === sem).map((c) => {
              const tasks = s.tasks.filter((t) => t.courseId === c.id);
              const rate = completionRate(tasks);
              const n = next.find((x) => x.courseId === c.id);
              return (
                <button key={c.id} type="button" onClick={() => navigate("courses", c.id)} className="surface group cursor-pointer overflow-hidden text-left transition-colors hover:border-border-strong">
                  <span className="block h-2" style={{ background: c.color }} />
                  <span className="pad block">
                    <span className="flex items-baseline justify-between gap-3 text-[0.82rem] text-muted"><span>{c.code}</span>{c.credits ? <span>{plural(c.credits, "credit")}</span> : null}</span>
                    <span className="mt-1 block font-display text-[calc(1.3rem*var(--display-scale))] leading-tight text-balance">{c.name}</span>
                    {c.instructor && <span className="mt-1.5 block text-[0.86rem] text-muted">{c.instructor}</span>}
                    <span className="mt-5 flex items-center gap-3"><Progress value={rate ?? 0} color={c.color} label={`Work complete in ${c.name}`} /><span className="text-[0.79rem] whitespace-nowrap text-muted tabular">{tasks.filter(isOpen).length} open</span></span>
                    <span className="mt-3 block truncate text-[0.85rem] text-muted">{n ? <>Next: <span className="text-fg">{n.title}</span>, {relativeDue(n.date)}</> : "Nothing coming up"}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )) : <EmptyState art="books" title="No courses yet" description="Courses tie everything together: each gets a colour that follows its assignments, exams and notes around the app." action={<Button variant="primary" onClick={() => openQuickAdd({ kind: "course" })}>Add a course</Button>} />}
    </div>
  );
}

function Detail({ course: c }: { course: Course }) {
  const s = useData();
  const { navigate, openQuickAdd, openTask } = useUI.getState();
  useEffect(() => { void trackRecent("course", c.id); }, [c.id]);
  const set = (p: Partial<Course>) => void updateCourse(c.id, p);
  const mine = <T extends { courseId: string | null }>(xs: T[]) => xs.filter((x) => x.courseId === c.id);
  const tasks = mine(s.tasks).filter((t) => t.status !== "archived");
  const open = tasks.filter(isOpen).sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));
  const projects = mine(s.projects).filter((p) => p.status !== "archived");
  const exams = mine(s.exams).filter((e) => !e.archived).sort((a, b) => a.date.localeCompare(b.date));
  const notes = mine(s.notes);
  const resources = mine(s.resources);
  const next = upcoming(s, 45).filter((x) => x.courseId === c.id).slice(0, 6);
  const rate = completionRate(mine(s.tasks));

  const remove = async () => {
    if (!(await confirmAction({ title: `Delete “${c.name}”?`, description: "Its tasks, projects, exams and notes are kept, but no longer belong to a course. If you just want it out of the way, archive it instead.", confirmLabel: "Delete course", tone: "danger" }))) return;
    navigate("courses");
    await deleteCourse(c.id);
  };

  return (
    <div>
      <Button variant="ghost" size="sm" icon={ChevronLeft} className="mb-3 -ml-3 phone:hidden" onClick={() => navigate("courses")}>Courses</Button>
      <header className="mb-8 flex items-start gap-5 phone:flex-wrap phone:gap-3">
        <span className="mt-2 h-12 w-1.5 shrink-0 rounded-full" style={{ background: c.color }} />
        <div className="min-w-0 flex-1 phone:min-w-[70%]">
          <AutoText multiline required rows={1} aria-label="Course name" value={c.name} onSave={(name) => set({ name: name.trim() })} className="-ml-2 min-h-0 resize-none border-transparent bg-transparent px-2 py-0.5 font-display text-[calc(2rem*var(--display-scale))] leading-tight [field-sizing:content] hover:border-border" />
          <p className="mt-1 text-[0.93rem] text-muted">{[c.code, c.instructor, c.semester].filter(Boolean).join(", ")}</p>
        </div>
        <Button icon={Plus} onClick={() => openQuickAdd({ kind: "assignment", courseId: c.id })}>Assignment</Button>
        <Menu label="Course actions" trigger={<button type="button" aria-label="Course actions" className="inline-flex size-9 phone:size-11 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-hover"><Ellipsis size={17} /></button>} items={[{ label: "Add exam", icon: Plus, onSelect: () => openQuickAdd({ kind: "exam", courseId: c.id }) }, { label: "Add project", icon: Plus, onSelect: () => openQuickAdd({ kind: "project", courseId: c.id }) }, { label: c.archived ? "Restore" : "Archive", icon: Archive, onSelect: () => set({ archived: !c.archived }) }, "separator", { label: "Delete course", icon: Trash2, danger: true, onSelect: () => void remove() }]} />
      </header>
      <div className="figures mb-9">
        <Figure value={rate === null ? "–" : `${rate}%`} label="Work complete" />
        <Figure value={open.length} label="Open tasks" />
        <Figure value={exams.length} label={exams.length === 1 ? "Exam" : "Exams"} />
        <Figure value={`${formatHours(sumSeconds(mine(s.focusSessions)))}h`} label="Focus time" />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-10">
          <section><SectionTitle>Assignments and tasks</SectionTitle>{open.length ? <div className="surface px-5 py-1.5">{open.map((t) => <TaskRow key={t.id} task={t} hideCourse />)}</div> : <p className="text-[0.89rem] text-muted">Nothing open in this course.</p>}</section>
          <section><SectionTitle>Projects</SectionTitle>{projects.length ? <div className="surface divide-y divide-border px-5">{projects.map((p) => { const pr = projectProgress(p, s.tasks, s.subtasks, s.milestones); return <button key={p.id} type="button" onClick={() => navigate("projects", p.id)} className="flex w-full cursor-pointer items-center gap-5 py-3.5 text-left"><span className="min-w-0 flex-1 truncate font-medium">{p.name}</span><span className="w-32 phone:w-20"><Progress value={pr.progress} color={c.color} label={p.name} /></span><span className="w-10 text-right text-[0.82rem] text-muted tabular">{pr.progress}%</span></button>; })}</div> : <p className="text-[0.89rem] text-muted">No projects.</p>}</section>
          <section><SectionTitle>Exams</SectionTitle>{exams.length ? <div className="surface divide-y divide-border px-5">{exams.map((e) => <button key={e.id} type="button" onClick={() => navigate("exams", e.id)} className="flex w-full cursor-pointer items-center gap-5 py-3.5 text-left"><span className="min-w-0 flex-1 truncate font-medium">{e.name}</span><span className="text-[0.85rem] text-muted">{formatDay(e.date)}</span></button>)}</div> : <p className="text-[0.89rem] text-muted">No exams.</p>}</section>
          <section><SectionTitle action={<Button size="sm" variant="ghost" icon={Plus} onClick={() => void addNote({ courseId: c.id }).then((n) => navigate("notes", n.id))}>New note</Button>}>Notes</SectionTitle>{notes.length ? <div className="flex flex-col items-start gap-2">{notes.map((n) => <LinkButton key={n.id} onClick={() => navigate("notes", n.id)}>{n.title || "Untitled note"}</LinkButton>)}</div> : <p className="text-[0.89rem] text-muted">No notes.</p>}</section>
          <section><SectionTitle>Course materials</SectionTitle><div className="mb-3 empty:hidden">{resources.map((r) => <ResourceRow key={r.id} r={r} />)}</div><ResourceAdder owner={{ courseId: c.id }} kind="material" /></section>
        </div>
        <aside className="space-y-9">
          <section><SectionTitle>Coming up</SectionTitle>{next.length ? <ul className="space-y-3">{next.map((x) => <li key={x.id}><button type="button" onClick={() => (x.type === "task" ? openTask(x.targetId) : navigate(x.type === "exam" ? "exams" : "projects", x.targetId))} className="block w-full cursor-pointer text-left"><span className="block truncate text-[0.91rem] font-medium">{x.title}</span><span className="text-[0.82rem] text-muted">{relativeDue(x.date, x.time)}</span></button></li>)}</ul> : <p className="text-[0.89rem] text-muted">Nothing in the next six weeks.</p>}</section>
          <section className="space-y-4">
            <SectionTitle>Details</SectionTitle>
            <div className="grid grid-cols-2 gap-3"><Field label="Code"><AutoText value={c.code} onSave={(code) => set({ code })} /></Field><Field label="Credit hours"><NumberInput label="Credit hours" step={0.5} max={60} value={c.credits ?? 0} onSave={(n) => set({ credits: n || null })} /></Field></div>
            <Field label="Instructor"><AutoText value={c.instructor} onSave={(instructor) => set({ instructor })} /></Field>
            <Field label="Semester"><AutoText value={c.semester} onSave={(semester) => set({ semester })} /></Field>
            <Field label="Description"><AutoText multiline rows={3} value={c.description} onSave={(description) => set({ description })} /></Field>
            <FieldGroup label="Colour"><ColorPicker value={c.color} onChange={(color) => set({ color })} /></FieldGroup>
          </section>
        </aside>
      </div>
    </div>
  );
}
