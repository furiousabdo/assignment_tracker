import { useEffect, useMemo, useState } from "react";
import { differenceInMinutes, endOfMonth, eachDayOfInterval, format, startOfMonth, startOfWeek, endOfWeek, addMonths, isSameMonth } from "date-fns";
import { Archive, CalendarPlus, ChevronLeft, ChevronRight, Ellipsis, Plus, Trash2 } from "lucide-react";
import { AutoText, Button, CheckCircle, EmptyState, Field, FieldGroup, IconButton, Input, Menu, PageHeader, Progress, Scale, SectionTitle, Segmented, Select } from "@/components/ui";
import { CourseSelect, CourseTag } from "@/features/task-parts";
import { NumberInput } from "@/features/TaskSheet";
import { EXAM_FORMATS, PREP_STATUSES } from "@/lib/constants";
import { buildRevisionPlan, examAdvice } from "@/lib/planning";
import type { Exam, ExamFormat, PrepStatus } from "@/lib/types";
import { cn, daysUntil, formatClock, formatDay, formatTime, parseDay, plural, todayKey } from "@/lib/utils";
import { addExamTopic, addNote, deleteExam, deleteExamTopic, scheduleRevisionPlan, trackRecent, updateExam, updateExamTopic, useData } from "@/store/data";
import { useCourseMap } from "@/store/selectors";
import { confirmAction, toast, useUI } from "@/store/ui";

export function Exams() {
  const id = useUI((s) => s.route.id);
  const exam = useData((s) => s.exams.find((e) => e.id === id));
  return exam ? <Detail key={exam.id} exam={exam} /> : <Index />;
}

function Index() {
  const { exams, examTopics, settings } = useData();
  const courses = useCourseMap();
  const { navigate, openQuickAdd } = useUI.getState();
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const [month, setMonth] = useState(startOfMonth(new Date()));
  const today = todayKey();
  const live = exams.filter((e) => !e.archived);
  const shown = live.filter((e) => (tab === "upcoming" ? e.date >= today : e.date < today)).sort((a, b) => (tab === "upcoming" ? 1 : -1) * `${a.date}${a.time ?? ""}`.localeCompare(`${b.date}${b.time ?? ""}`));
  const days = eachDayOfInterval({ start: startOfWeek(month, { weekStartsOn: settings.weekStartsOn }), end: endOfWeek(endOfMonth(month), { weekStartsOn: settings.weekStartsOn }) });
  return (
    <div>
      <PageHeader title="Exams" actions={<><Segmented label="Show" value={tab} onChange={setTab} options={[{ value: "upcoming", label: "Upcoming" }, { value: "past", label: "Past" }]} /><Button variant="primary" icon={Plus} onClick={() => openQuickAdd({ kind: "exam" })}>New exam</Button></>} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-9 xl:grid-cols-[minmax(0,1fr)_18.5rem]">
        {shown.length ? (
          <div className="space-y-4">
            {shown.map((e) => {
              const topics = examTopics.filter((t) => t.examId === e.id);
              const a = examAdvice(e, topics, courses.get(e.courseId ?? "")?.name);
              return (
                <button key={e.id} type="button" onClick={() => navigate("exams", e.id)} className="surface pad flex w-full cursor-pointer gap-7 phone:gap-4 text-left transition-colors hover:border-border-strong">
                  <div className="w-20 phone:w-14 shrink-0 text-center">
                    <p className={cn("font-display text-[calc(2.7rem*var(--display-scale))] leading-none tabular [font-feature-settings:'lnum']", a.tone === "urgent" && "text-danger")}>{Math.abs(a.daysLeft)}</p>
                    <p className="mt-1.5 text-[0.79rem] text-muted">{a.daysLeft < 0 ? "days ago" : a.daysLeft === 0 ? "it's today" : a.daysLeft === 1 ? "day left" : "days left"}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-[calc(1.25rem*var(--display-scale))] leading-tight">{e.name}</h2>
                    <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[0.84rem] text-muted"><CourseTag courseId={e.courseId} /><span>{formatDay(e.date)}{e.time && `, ${formatTime(e.time)}`}</span>{e.location && <span>{e.location}</span>}<span>{EXAM_FORMATS.find((f) => f.value === e.format)?.label}</span></p>
                    <p className="mt-3 max-w-[60ch] text-[0.89rem] leading-relaxed">{a.message}</p>
                    {topics.length > 0 && <div className="mt-3.5 flex items-center gap-3"><Progress value={a.progress} label="Preparation" className="max-w-72" /><span className="text-[0.79rem] whitespace-nowrap text-muted tabular">{topics.length - a.remaining} of {topics.length} topics</span></div>}
                  </div>
                </button>
              );
            })}
          </div>
        ) : <EmptyState art="books" title={tab === "upcoming" ? "No exams on the horizon" : "No past exams"} description={tab === "upcoming" ? "Add an exam with its topics. STUDIÉ counts down the days and spreads the revision across them." : undefined} action={tab === "upcoming" && <Button variant="primary" onClick={() => openQuickAdd({ kind: "exam" })}>Add an exam</Button>} />}
        <aside>
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="font-display text-[calc(1.1rem*var(--display-scale))]">{format(month, "MMMM yyyy")}</h2>
            <span className="flex"><IconButton icon={ChevronLeft} label="Previous month" onClick={() => setMonth(addMonths(month, -1))} /><IconButton icon={ChevronRight} label="Next month" onClick={() => setMonth(addMonths(month, 1))} /></span>
          </div>
          <div className="grid grid-cols-7 text-center text-[0.8rem]">
            {days.slice(0, 7).map((d) => <span key={d.getDay()} className="pb-2 text-[0.72rem] text-subtle">{format(d, "EEEEE")}</span>)}
            {days.map((d) => {
              const k = todayKey(d);
              const on = live.filter((e) => e.date === k);
              const cls = cn("mx-auto flex size-8 items-center justify-center rounded-full tabular", !isSameMonth(d, month) && "text-subtle opacity-50", k === today && !on.length && "font-semibold text-accent-ink");
              return on.length ? <button key={k} type="button" aria-label={`${format(d, "d MMMM")}: ${on.map((e) => e.name).join(", ")}`} title={on.map((e) => e.name).join(", ")} onClick={() => navigate("exams", on[0].id)} className={cn(cls, "cursor-pointer font-semibold text-white")} style={{ background: courses.get(on[0].courseId ?? "")?.color ?? "var(--accent)" }}>{format(d, "d")}</button> : <span key={k} className={cls}>{format(d, "d")}</span>;
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}

function countdown(e: Exam) {
  const at = parseDay(e.date, e.time ?? "09:00")!;
  const min = differenceInMinutes(at, new Date());
  if (min <= 0) return null;
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60);
  return d ? `${plural(d, "day")}, ${plural(h, "hour")}` : `${plural(h, "hour")}, ${min % 60} min`;
}

const CONF = ["Not rated", "Shaky", "Okay", "Solid"];

function Detail({ exam: e }: { exam: Exam }) {
  const { examTopics, notes, events } = useData();
  const course = useCourseMap().get(e.courseId ?? "");
  const { navigate, openEvent } = useUI.getState();
  const [topic, setTopic] = useState("");
  const [hour, setHour] = useState("17");
  const [per, setPer] = useState("45");
  const [, tick] = useState(0);
  useEffect(() => { void trackRecent("exam", e.id); const id = setInterval(() => tick((n) => n + 1), 60000); return () => clearInterval(id); }, [e.id]);
  const set = (patch: Partial<Exam>) => void updateExam(e.id, patch);
  const topics = useMemo(() => examTopics.filter((t) => t.examId === e.id).sort((a, b) => a.sortOrder - b.sortOrder), [examTopics, e.id]);
  const a = examAdvice(e, topics, course?.name);
  const plan = buildRevisionPlan(e, topics);
  const booked = events.filter((x) => x.examId === e.id && new Date(x.start) >= new Date()).sort((x, y) => x.start.localeCompare(y.start));
  const linked = notes.filter((n) => n.examId === e.id);
  const left = countdown(e);

  const remove = async () => {
    if (!(await confirmAction({ title: `Delete “${e.name}”?`, description: "Its topics and planned revision sessions are deleted too. Notes are kept.", confirmLabel: "Delete exam", tone: "danger" }))) return;
    navigate("exams");
    await deleteExam(e.id);
  };

  return (
    <div>
      <Button variant="ghost" size="sm" icon={ChevronLeft} className="mb-3 -ml-3 phone:hidden" onClick={() => navigate("exams")}>Exams</Button>
      <header className="mb-7 flex items-start justify-between gap-8 phone:flex-col phone:gap-4">
        <div className="min-w-0 flex-1 phone:w-full">
          <AutoText multiline required rows={1} aria-label="Exam name" value={e.name} onSave={(name) => set({ name: name.trim() })} className="-ml-2 min-h-0 resize-none border-transparent bg-transparent px-2 py-0.5 font-display text-[calc(2rem*var(--display-scale))] leading-tight [field-sizing:content] hover:border-border" />
          <p className="mt-2 max-w-[62ch] text-[0.98rem] leading-relaxed text-muted">{a.message}</p>
        </div>
        <div className="flex shrink-0 items-start gap-3 phone:w-full phone:justify-between phone:border-y phone:border-border phone:py-3">
          <div className="text-right phone:text-left"><p className="font-display text-[1.35rem] leading-tight">{left ?? (daysUntil(e.date) === 0 ? "Today" : "Finished")}</p><p className="mt-1 text-[0.83rem] text-muted">{formatDay(e.date, "EEEE, d MMMM")}</p></div>
          <Menu label="Exam actions" trigger={<button type="button" aria-label="Exam actions" className="inline-flex size-8 phone:size-11 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-hover"><Ellipsis size={17} /></button>} items={[{ label: e.archived ? "Restore" : "Archive", icon: Archive, onSelect: () => set({ archived: !e.archived }) }, "separator", { label: "Delete exam", icon: Trash2, danger: true, onSelect: () => void remove() }]} />
        </div>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-10">
          <section>
            <SectionTitle action={topics.length > 0 && <span className="text-[0.85rem] text-muted tabular">{topics.length - a.remaining} of {topics.length} covered</span>}>Topics to study</SectionTitle>
            {topics.length > 0 && <Progress value={a.progress} label="Preparation" className="mb-3" />}
            <div className="surface px-5 py-1.5">
              {topics.map((t) => (
                <div key={t.id} className="group flex items-center gap-3 border-b border-border py-1.5 last:border-0 phone:gap-1.5">
                  <CheckCircle checked={t.done} label={`Covered ${t.title}`} onChange={() => void updateExamTopic(t.id, { done: !t.done })} />
                  <AutoText required aria-label="Topic" value={t.title} onSave={(title) => void updateExamTopic(t.id, { title: title.trim() })} className={cn("border-transparent bg-transparent px-1.5", t.done && "text-subtle line-through")} />
                  <Select size="sm" label={`Confidence in ${t.title}`} className="w-28 phone:w-26 phone:shrink-0 border-transparent bg-transparent" value={String(t.confidence)} onChange={(v) => void updateExamTopic(t.id, { confidence: Number(v) })} options={CONF.map((label, i) => ({ value: String(i), label }))} />
                  <IconButton icon={Trash2} size={14} label="Delete topic" onClick={() => void deleteExamTopic(t.id)} />
                </div>
              ))}
              <form className="flex gap-2.5 py-2" onSubmit={(ev) => { ev.preventDefault(); void addExamTopic(e.id, topic); setTopic(""); }}>
                <Input aria-label="New topic" placeholder={topics.length ? "Add a topic" : "What will it cover?"} value={topic} onChange={(ev) => setTopic(ev.target.value)} />
                <Button type="submit" disabled={!topic.trim()}>Add</Button>
              </form>
            </div>
          </section>
          <section>
            <SectionTitle>Revision planner</SectionTitle>
            {plan.length ? (
              <div className="surface pad">
                <p className="mb-4 text-[0.89rem] leading-relaxed text-muted">{plan.length === 1 ? "One study day" : `${plan.length} study days`}, least confident topics first{(daysUntil(e.date) ?? 0) > 1 && ", with the last day free for review"}.</p>
                <ol className="space-y-2.5">{plan.map((p) => <li key={p.date} className="flex gap-4 text-[0.91rem]"><span className="w-24 shrink-0 text-muted">{formatDay(p.date)}</span><span>{p.topics.map((t) => t.title).join(", ")}</span></li>)}</ol>
                <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-border pt-4">
                  <Field label="Start at" className="w-32"><Select label="Start at" value={hour} onChange={(v) => v && setHour(v)} options={Array.from({ length: 16 }, (_, i) => ({ value: String(i + 7), label: formatTime(`${String(i + 7).padStart(2, "0")}:00`) }))} /></Field>
                  <Field label="Per topic" className="w-32"><Select label="Minutes per topic" value={per} onChange={(v) => v && setPer(v)} options={["30", "45", "60", "90"].map((v) => ({ value: v, label: `${v} min` }))} /></Field>
                  <Button variant="primary" icon={CalendarPlus} onClick={() => void scheduleRevisionPlan(e.id, Number(hour), Number(per)).then((n) => toast({ title: `${plural(n, "study session")} added to your calendar`, tone: "success", action: { label: "View", onClick: () => navigate("calendar") } }))}>{booked.length ? "Rebuild plan in calendar" : "Add plan to calendar"}</Button>
                </div>
              </div>
            ) : <p className="text-[0.89rem] text-muted">{topics.length === 0 ? "Add topics above and a day-by-day plan appears here." : a.remaining === 0 ? "Everything is covered. Nothing left to plan." : "There are no full days left to plan around."}</p>}
            {booked.length > 0 && <div className="mt-4"><p className="mb-1 text-[0.85rem] font-medium">In your calendar</p>{booked.map((x) => <button key={x.id} type="button" onClick={() => openEvent(x.id)} className="flex w-full cursor-pointer gap-4 rounded-sm py-1 text-left text-[0.88rem] text-muted hover:text-fg"><span className="w-40 shrink-0">{`${format(new Date(x.start), "EEE d MMM")}, ${formatClock(new Date(x.start))}`}</span><span className="truncate">{x.title}</span></button>)}</div>}
          </section>
        </div>
        <aside className="space-y-4">
          <Field label="Course"><CourseSelect value={e.courseId} onChange={(courseId) => set({ courseId })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date"><Input type="date" value={e.date} onChange={(ev) => ev.target.value && set({ date: ev.target.value })} /></Field>
            <Field label="Time"><Input type="time" value={e.time ?? ""} onChange={(ev) => set({ time: ev.target.value || null })} /></Field>
            <Field label="Duration"><NumberInput label="Duration" suffix="min" step={15} value={e.durationMinutes} onSave={(durationMinutes) => set({ durationMinutes })} /></Field>
            <Field label="Format"><Select<ExamFormat> label="Format" value={e.format} options={EXAM_FORMATS} onChange={(v) => v && set({ format: v })} /></Field>
          </div>
          <Field label="Location"><AutoText value={e.location} onSave={(location) => set({ location })} /></Field>
          <Field label="Preparation"><Select<PrepStatus> label="Preparation" value={e.prepStatus} options={PREP_STATUSES} onChange={(v) => v && set({ prepStatus: v })} /></Field>
          <FieldGroup label="Importance"><Scale label="Importance" value={e.importance} onChange={(importance) => set({ importance })} /></FieldGroup>
          <Field label="Study notes"><AutoText multiline rows={5} value={e.notes} placeholder="What to bring, what to expect" onSave={(n) => set({ notes: n })} /></Field>
          <div><Button size="sm" icon={Plus} onClick={() => void addNote({ title: e.name, examId: e.id, courseId: e.courseId }).then((n) => navigate("notes", n.id))}>New linked note</Button>{linked.map((n) => <button key={n.id} type="button" onClick={() => navigate("notes", n.id)} className="mt-2 block cursor-pointer text-[0.9rem] text-accent-ink hover:underline">{n.title || "Untitled note"}</button>)}</div>
        </aside>
      </div>
    </div>
  );
}
