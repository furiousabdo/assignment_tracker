import { useEffect, useState } from "react";
import { addDays, addHours, format, startOfHour } from "date-fns";
import { ChevronDown } from "lucide-react";
import { Button, Field, FieldGroup, Input, Modal, RadioGroup, Scale, Segmented, Select, Textarea } from "@/components/ui";
import { ASSIGNMENT_TYPES, COLOR_NAMES, COURSE_COLORS, EVENT_KINDS, EXAM_FORMATS, PRIORITIES, TASK_TYPES } from "@/lib/constants";
import type { EventKind, ExamFormat, PriorityLabel, TaskType } from "@/lib/types";
import { usePhone } from "@/lib/phone";
import { cn, todayKey } from "@/lib/utils";
import { addCourse, addEvent, addExam, addNote, addProject, addTask, deleteTemplate, useData } from "@/store/data";
import { confirmAction, toast, useUI, type QuickAddKind, type QuickAddPreset } from "@/store/ui";
import { CourseSelect, ProjectSelect, TagPicker } from "./task-parts";

const KINDS: { value: QuickAddKind; label: string }[] = [
  { value: "task", label: "Task" },
  { value: "assignment", label: "Assignment" },
  { value: "project", label: "Project" },
  { value: "exam", label: "Exam" },
  { value: "event", label: "Event" },
  { value: "note", label: "Note" },
  { value: "course", label: "Course" },
];

export function QuickAdd() {
  const preset = useUI((s) => s.quickAdd);
  const close = useUI((s) => s.closeQuickAdd);
  // Keep the last preset while the dialog closes.
  const [shown, setShown] = useState<QuickAddPreset | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (preset) {
      setShown(preset);
      setN((x) => x + 1);
    }
  }, [preset]);
  return preset && shown ? <Form key={n} preset={shown} onClose={close} /> : null;
}

const TITLE_PLACEHOLDER: Record<QuickAddKind, string> = {
  task: "What needs doing?",
  assignment: "Assignment title",
  project: "Project name",
  exam: "Exam name",
  event: "Event title",
  note: "Note title",
  course: "Course name",
};

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <RadioGroup label="Colour" className="flex flex-wrap items-center gap-2">
      {COURSE_COLORS.map((c, i) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} tabIndex={value === c || (i === 0 && !COURSE_COLORS.includes(value)) ? 0 : -1} aria-label={COLOR_NAMES[i]} onClick={() => onChange(c)} className={cn("size-7 cursor-pointer rounded-full ring-offset-2 ring-offset-card", value === c && "ring-2 ring-fg")} style={{ background: c }} />
      ))}
      <input type="color" aria-label="Custom colour" value={value} onChange={(e) => onChange(e.target.value)} className="h-7 w-9 cursor-pointer rounded-sm border border-border-strong bg-card p-0.5" />
    </RadioGroup>
  );
}

function Form({ preset, onClose }: { preset: QuickAddPreset; onClose: () => void }) {
  const { settings, templates, courses } = useData();
  const openTask = useUI((s) => s.openTask);
  const navigate = useUI((s) => s.navigate);
  const [kind, setKind] = useState<QuickAddKind>(preset.kind);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [courseId, setCourse] = useState<string | null>(preset.courseId ?? null);
  const [projectId, setProject] = useState<string | null>(preset.projectId ?? null);
  const [type, setType] = useState<TaskType>(preset.type ?? "assignment");
  const [taskType, setTaskType] = useState<TaskType>(preset.type ?? "other");
  const [date, setDate] = useState(preset.dueDate ?? "");
  const [time, setTime] = useState(preset.dueTime ?? "");
  const [startDate, setStartDate] = useState(todayKey());
  const [minutes, setMinutes] = useState(String(settings.defaultTaskMinutes));
  const [importance, setImportance] = useState(3);
  const [difficulty, setDifficulty] = useState(3);
  const [priority, setPriority] = useState<PriorityLabel>("medium");
  const [tags, setTags] = useState<string[]>([]);
  const [steps, setSteps] = useState("");
  const [location, setLocation] = useState("");
  const [examFormat, setExamFormat] = useState<ExamFormat>("written");
  const [eventKind, setEventKind] = useState<EventKind>("study");
  const defaultStart = preset.start ? new Date(preset.start) : addHours(startOfHour(new Date()), 1);
  const [start, setStart] = useState(format(defaultStart, "yyyy-MM-dd'T'HH:mm"));
  const [end, setEnd] = useState(format(preset.end ? new Date(preset.end) : addHours(defaultStart, 1), "yyyy-MM-dd'T'HH:mm"));
  const [code, setCode] = useState("");
  const [instructor, setInstructor] = useState("");
  const [semester, setSemester] = useState("");
  const [credits, setCredits] = useState("");
  const [color, setColor] = useState(COURSE_COLORS.find((c) => !courses.some((x) => x.color === c)) ?? COURSE_COLORS[0]);
  const [template, setTemplate] = useState<string | null>(null);
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const applyTemplate = (id: string | null) => {
    setTemplate(id);
    const p = templates.find((t) => t.id === id)?.payload;
    if (!p) return;
    setTitle(p.title ?? "");
    setBody(p.description ?? "");
    setCourse(courses.some((c) => c.id === p.courseId) ? p.courseId! : null);
    if (p.type) { setType(p.type); setTaskType(p.type); }
    setImportance(p.importance ?? 3);
    setDifficulty(p.difficulty ?? 3);
    setMinutes(String(p.estimatedMinutes ?? 60));
    setSteps((p.subtasks ?? []).join("\n"));
  };

  const lines = steps.split("\n").map((s) => s.replace(/^[-*•\s]+/, "").trim()).filter(Boolean);

  const submit = async (openAfter = false) => {
    if (busy) return;
    if (!title.trim() && kind !== "note") return setError({ field: "title", text: "Give it a name first." });
    if (kind === "exam" && !date) return setError({ field: "date", text: "Choose the exam date." });
    if (kind === "event" && !(new Date(end) > new Date(start))) return setError({ field: "end", text: "The end has to be after the start." });
    if (kind === "project" && date && startDate && date < startDate) return setError({ field: "date", text: "The deadline is before the start date." });
    setBusy(true);
    const name = title.trim();
    try {
      let go = () => {};
      if (kind === "task" || kind === "assignment") {
        const t = await addTask(
          { title: name, description: body, type: kind === "task" ? taskType : type, courseId, projectId, dueDate: date || null, dueTime: date ? time || null : null, importance, difficulty, estimatedMinutes: Math.max(0, Number(minutes) || 0) },
          { subtasks: lines, tagIds: tags, assignment: kind === "assignment" },
        );
        go = () => openTask(t.id);
      } else if (kind === "project") {
        const p = await addProject({ name, description: body, courseId, startDate: startDate || null, dueDate: date || null, priority });
        go = () => navigate("projects", p.id);
      } else if (kind === "exam") {
        const e = await addExam({ name, courseId, date, time: time || null, location, format: examFormat, importance }, lines);
        go = () => navigate("exams", e.id);
      } else if (kind === "event") {
        await addEvent({ title: name, kind: eventKind, courseId, notes: body, start: new Date(start).toISOString(), end: new Date(end).toISOString() });
        go = () => navigate("calendar");
      } else if (kind === "note") {
        const n = await addNote({ title: name, body, courseId, projectId });
        go = () => navigate("notes", n.id);
      } else {
        const c = await addCourse({ name, code: code.trim(), instructor: instructor.trim(), semester: semester.trim(), color, description: body, credits: credits ? Number(credits) : null });
        go = () => navigate("courses", c.id);
      }
      onClose();
      if (openAfter || kind === "note") go();
      else toast({ title: `${KINDS.find((k) => k.value === kind)!.label} added`, description: name, tone: "success", action: { label: "Open", onClick: go } });
    } catch {
      setBusy(false); // the store already showed the error
    }
  };

  // A stray tap outside shouldn't throw away what was typed.
  const leave = async () => {
    const typed = [title, body, steps].some((t) => t.trim());
    if (typed && !(await confirmAction({ title: "Discard what you typed?", description: "It hasn't been added yet.", confirmLabel: "Discard", tone: "danger" }))) return;
    onClose();
  };

  const isTask = kind === "task" || kind === "assignment";
  const phone = usePhone();
  const [expanded, setExpanded] = useState(false);
  // On a phone, start with what a new task nearly always needs.
  const all = !phone || !isTask || expanded;
  const days = [["Today", 0], ["Tomorrow", 1], ["In a week", 7]] as const;
  const err = (f: string) => error?.field === f && <p role="alert" className="mt-1.5 text-[0.8rem] text-danger">{error.text}</p>;

  return (
    <Modal open onClose={() => void leave()} title="Quick add" width={620}
      footer={<><span className="mr-auto text-[0.8rem] text-subtle phone:hidden">Enter in the title to save</span><Button variant="ghost" onClick={() => void submit(true)}>Add and open</Button><Button variant="primary" className="phone:flex-1" disabled={busy} onClick={() => void submit()}>Add {kind}</Button></>}>
      <Segmented label="What to add" value={kind} onChange={(k) => { setKind(k); setError(null); }} options={KINDS} className="mb-5 phone:mb-3 phone:flex-wrap" />
      <Input autoFocus enterKeyHint="done" aria-label="Title" aria-invalid={error?.field === "title"} placeholder={TITLE_PLACEHOLDER[kind]} value={title} maxLength={300}
        onChange={(e) => { setTitle(e.target.value); setError(null); }} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); } }}
        className="h-12 rounded-none border-0 border-b border-border-strong bg-transparent px-0 font-display text-[1.3rem] focus:ring-0" />
      {err("title")}

      {phone && (isTask || kind === "exam") && (
        <div role="group" aria-label="Quick dates" className="mt-4 flex gap-2">
          {days.map(([label, n]) => {
            const day = todayKey(addDays(new Date(), n));
            const on = date === day;
            return <Button key={label} size="sm" aria-pressed={on} variant={on ? "primary" : "secondary"} className="flex-1 px-2" onClick={() => { setDate(on ? "" : day); setError(null); }}>{label}</Button>;
          })}
        </div>
      )}

      <div className="mt-5 grid grid-cols-2 gap-x-5 gap-y-4 phone:mt-4 phone:gap-x-3">
        {isTask && all && templates.length > 0 && (
          <Field label="Start from a template" className="col-span-2">
            <span className="flex gap-2">
              <Select label="Template" value={template} onChange={applyTemplate} noneLabel="No template" options={templates.map((t) => ({ value: t.id, label: t.name }))} />
              {template && <Button variant="ghost" onClick={() => { void deleteTemplate(template); setTemplate(null); }}>Delete template</Button>}
            </span>
          </Field>
        )}
        {kind !== "course" && <Field label="Course" className={kind === "event" || kind === "exam" || kind === "project" ? "" : isTask || kind === "note" ? "" : "col-span-2"}><CourseSelect value={courseId} onChange={setCourse} /></Field>}
        {((isTask && all) || kind === "note") && <Field label="Project"><ProjectSelect value={projectId} onChange={setProject} /></Field>}
        {kind === "task" && <Field label="Type"><Select<TaskType> label="Type" value={taskType} onChange={(v) => v && setTaskType(v)} options={TASK_TYPES} /></Field>}
        {kind === "assignment" && <Field label="Type"><Select<TaskType> label="Type" value={type} onChange={(v) => v && setType(v)} options={TASK_TYPES.filter((t) => ASSIGNMENT_TYPES.includes(t.value))} /></Field>}
        {kind === "project" && <Field label="Priority"><Select<PriorityLabel> label="Priority" value={priority} onChange={(v) => v && setPriority(v)} options={PRIORITIES} /></Field>}
        {kind === "exam" && <Field label="Format"><Select<ExamFormat> label="Format" value={examFormat} onChange={(v) => v && setExamFormat(v)} options={EXAM_FORMATS} /></Field>}
        {kind === "event" && <Field label="Kind"><Select<EventKind> label="Kind" value={eventKind} onChange={(v) => v && setEventKind(v)} options={EVENT_KINDS} /></Field>}
        {isTask && all && <Field label="Estimated minutes"><Input type="number" min={0} step={15} value={minutes} onChange={(e) => setMinutes(e.target.value)} /></Field>}
        {kind === "project" && <Field label="Start date"><Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></Field>}
        {(isTask || kind === "exam" || kind === "project") && (
          <div><Field label={kind === "exam" ? "Date" : kind === "project" ? "Final deadline" : "Due date"}><Input type="date" value={date} onChange={(e) => { setDate(e.target.value); setError(null); }} /></Field>{err("date")}</div>
        )}
        {(isTask || kind === "exam") && <Field label={kind === "exam" ? "Time" : "Due time"}><Input type="time" value={time} disabled={!date} onChange={(e) => setTime(e.target.value)} /></Field>}
        {kind === "exam" && <Field label="Location"><Input value={location} onChange={(e) => setLocation(e.target.value)} /></Field>}
        {kind === "event" && <><Field label="Starts" className="phone:col-span-2"><Input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} /></Field><div className="phone:col-span-2"><Field label="Ends"><Input type="datetime-local" value={end} onChange={(e) => { setEnd(e.target.value); setError(null); }} /></Field>{err("end")}</div></>}
        {((isTask && all) || kind === "exam") && <FieldGroup label="Importance"><Scale label="Importance" value={importance} onChange={setImportance} /></FieldGroup>}
        {isTask && all && <FieldGroup label="Difficulty"><Scale label="Difficulty" low="Easy" high="Hard" value={difficulty} onChange={setDifficulty} /></FieldGroup>}
        {kind === "course" && (
          <>
            <Field label="Code"><Input value={code} placeholder="ARC 301" onChange={(e) => setCode(e.target.value)} /></Field>
            <Field label="Instructor"><Input value={instructor} onChange={(e) => setInstructor(e.target.value)} /></Field>
            <Field label="Semester"><Input value={semester} placeholder="Spring 2027" onChange={(e) => setSemester(e.target.value)} /></Field>
            <Field label="Credit hours (optional)"><Input type="number" min={0} step={0.5} value={credits} onChange={(e) => setCredits(e.target.value)} /></Field>
            <FieldGroup label="Colour" className="col-span-2"><ColorPicker value={color} onChange={setColor} /></FieldGroup>
          </>
        )}
        {((isTask && all) || kind === "exam") && <Field label={kind === "exam" ? "Topics to study, one per line" : "Steps, one per line"} className="col-span-2"><Textarea rows={3} value={steps} onChange={(e) => setSteps(e.target.value)} /></Field>}
        {kind !== "exam" && all && <Field label={kind === "note" ? "Note (Markdown works)" : "Description"} className="col-span-2"><Textarea rows={kind === "note" ? 6 : 2} value={body} onChange={(e) => setBody(e.target.value)} /></Field>}
        {isTask && all && <FieldGroup label="Tags" className="col-span-2"><TagPicker value={tags} onChange={setTags} /></FieldGroup>}
      </div>
      {!all && <Button variant="ghost" icon={ChevronDown} className="mt-3 -ml-3" onClick={() => setExpanded(true)}>More details</Button>}
    </Modal>
  );
}
