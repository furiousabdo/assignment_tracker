import { useCallback, useEffect, useMemo, useState, type ComponentType } from "react";
import { Calendar, dateFnsLocalizer, type CalendarProps, type EventProps, type View } from "react-big-calendar";
import dndModule, { type EventInteractionArgs, type withDragAndDropProps } from "react-big-calendar/lib/addons/dragAndDrop";
import { addDays, addHours, addMinutes, differenceInCalendarDays, endOfDay, endOfWeek, format, getDay, min, parse, startOfDay, startOfWeek } from "date-fns";
import { enUS } from "date-fns/locale";
import { Check, ChevronLeft, ChevronRight, Flag, FolderKanban, GraduationCap, Palette, Repeat } from "lucide-react";
import "react-big-calendar/lib/css/react-big-calendar.css";
import "react-big-calendar/lib/addons/dragAndDrop/styles.css";
import "@/styles/calendar.css";
import { Button, EmptyState, IconButton, Menu, Segmented } from "@/components/ui";
import { EVENT_KINDS, TYPE_COLORS } from "@/lib/constants";
import { usePhone } from "@/lib/phone";
import { cn, daysUntil, formatClock, formatHour, parseDay, todayKey } from "@/lib/utils";
import { updateEvent, updateExam, updateMilestone, updateProject, updateTask, useData } from "@/store/data";
import { useCourseMap } from "@/store/selectors";
import { toast, useUI } from "@/store/ui";
import { daysOf, landOn, PhoneMonth } from "./PhoneMonth";

type Kind = "task" | "project" | "milestone" | "exam" | "event";
interface Item {
  id: string;
  kind: Kind;
  targetId: string;
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  color: string;
  done: boolean;
  soon: boolean;
  meta: string;
  repeats?: boolean;
}

// The addon ships CommonJS; depending on the bundler the function is on `default`.
type DnD = (c: ComponentType<CalendarProps<Item>>) => ComponentType<CalendarProps<Item> & withDragAndDropProps<Item>>;
const withDnD = ((dndModule as unknown as { default?: DnD }).default ?? dndModule) as unknown as DnD;
const DnDCalendar = withDnD(Calendar as unknown as ComponentType<CalendarProps<Item>>);

const VIEWS = [
  { value: "month", label: "Month" },
  { value: "week", label: "Week" },
  { value: "day", label: "Day" },
  { value: "agenda", label: "Agenda" },
] as const;
type V = (typeof VIEWS)[number]["value"];

const ICON = { task: null, project: FolderKanban, milestone: Flag, exam: GraduationCap, event: null } as const;

function Chip({ event: e }: EventProps<Item>) {
  const Icon = ICON[e.kind];
  return (
    <span className={cn("flex min-w-0 items-center gap-1.5", e.done && "opacity-80")}>
      {e.done ? <Check size={11} strokeWidth={3} className="shrink-0" /> : Icon && <Icon size={12} strokeWidth={2} className="shrink-0" />}
      <span className={cn("truncate", e.done && "line-through")}>{e.title}</span>
      {e.repeats && <Repeat size={10} className="shrink-0 opacity-60" />}
    </span>
  );
}

export function AcademicCalendar({ only }: { only?: "tasks" }) {
  const s = useData();
  const courses = useCourseMap();
  const ui = useUI.getState();
  const phone = usePhone();
  const [chosenView, setView] = useState<V>("month");
  // Seven columns of hours don't fit a phone.
  const view = phone && chosenView === "week" ? "day" : chosenView;
  const [date, setDate] = useState(new Date());
  const [colorBy, setColorBy] = useState<"course" | "type">("course");
  const wso = s.settings.weekStartsOn;

  const localizer = useMemo(() => dateFnsLocalizer({ format, parse, startOfWeek: (d: Date) => startOfWeek(d, { weekStartsOn: wso }), getDay, locales: { "en-US": enUS } }), [wso]);

  const items = useMemo(() => {
    const out: Item[] = [];
    const color = (courseId: string | null, fallback: string) => (colorBy === "course" ? (courses.get(courseId ?? "")?.color ?? "var(--subtle)") : fallback);
    const soon = (day: string | null) => { const n = daysUntil(day); return n !== null && n >= 0 && n <= 2; };
    for (const t of s.tasks) {
      if (!t.dueDate || t.status === "archived") continue;
      const at = parseDay(t.dueDate, t.dueTime);
      if (!at) continue;
      const done = t.status === "completed";
      out.push({ id: `task:${t.id}`, kind: "task", targetId: t.id, title: t.title, start: at, end: t.dueTime ? min([addMinutes(at, 30), endOfDay(at)]) : at, allDay: !t.dueTime, color: color(t.courseId, TYPE_COLORS[t.type]), done, soon: !done && soon(t.dueDate), meta: "Due", repeats: t.recurrence !== "none" });
    }
    if (!only) {
      for (const p of s.projects) {
        const at = parseDay(p.dueDate);
        if (at && p.status !== "archived") out.push({ id: `project:${p.id}`, kind: "project", targetId: p.id, title: p.name, start: at, end: at, allDay: true, color: color(p.courseId, "var(--chart-2)"), done: p.status === "completed", soon: p.status !== "completed" && soon(p.dueDate), meta: "Project deadline" });
      }
      const proj = new Map(s.projects.map((p) => [p.id, p]));
      for (const m of s.milestones) {
        const at = parseDay(m.dueDate);
        const p = proj.get(m.projectId);
        if (at && p && p.status !== "archived") out.push({ id: `milestone:${m.id}`, kind: "milestone", targetId: m.id, title: m.title, start: at, end: at, allDay: true, color: color(p.courseId, "var(--chart-1)"), done: m.done, soon: !m.done && soon(m.dueDate), meta: `Milestone, ${p.name}` });
      }
      for (const e of s.exams) {
        const at = parseDay(e.date, e.time);
        if (at && !e.archived) out.push({ id: `exam:${e.id}`, kind: "exam", targetId: e.id, title: e.name, start: at, end: e.time ? addMinutes(at, Math.max(30, e.durationMinutes)) : at, allDay: !e.time, color: color(e.courseId, "var(--danger)"), done: e.date < todayKey(), soon: soon(e.date), meta: `Exam${e.location ? `, ${e.location}` : ""}` });
      }
      for (const e of s.events) out.push({ id: `event:${e.id}`, kind: "event", targetId: e.id, title: e.title, start: new Date(e.start), end: new Date(e.end), allDay: e.allDay, color: color(e.courseId, e.kind === "study" ? "var(--chart-4)" : "var(--chart-3)"), done: false, soon: false, meta: EVENT_KINDS.find((k) => k.value === e.kind)?.label ?? "Event" });
    }
    return out;
  }, [s.tasks, s.projects, s.milestones, s.exams, s.events, courses, colorBy, only]);

  const open = useCallback((i: Item) => {
    if (i.kind === "task") ui.openTask(i.targetId);
    else if (i.kind === "exam") ui.navigate("exams", i.targetId);
    else if (i.kind === "project") ui.navigate("projects", i.targetId);
    else if (i.kind === "milestone") ui.navigate("projects", s.milestones.find((m) => m.id === i.targetId)?.projectId);
    else ui.openEvent(i.targetId);
  }, [ui, s.milestones]);

  /** Writes a drag or resize back to whichever record the item came from. */
  const move = async ({ event: i, start: a, end: b, isAllDay }: EventInteractionArgs<Item>) => {
    const start = new Date(a);
    const end = new Date(b);
    const day = todayKey(start);
    const time = isAllDay || (i.allDay && view === "month") ? null : i.allDay || view !== "month" ? format(start, "HH:mm") : format(i.start, "HH:mm");
    const prev = { start: i.start, end: i.end, allDay: i.allDay };
    const write = async (d: string, t: string | null, st: Date, en: Date, all: boolean) => {
      if (i.kind === "task") await updateTask(i.targetId, { dueDate: d, dueTime: t });
      else if (i.kind === "project") await updateProject(i.targetId, { dueDate: d });
      else if (i.kind === "milestone") await updateMilestone(i.targetId, { dueDate: d });
      else if (i.kind === "exam") await updateExam(i.targetId, { date: d, time: t });
      else await updateEvent(i.targetId, { start: st.toISOString(), end: en.toISOString(), allDay: all });
    };
    const wasAll = i.allDay;
    const nextAll = !!isAllDay || (wasAll && view === "month");
    const safeEnd = !nextAll && end <= start ? addHours(start, 1) : wasAll && !nextAll ? addHours(start, 1) : end;
    await write(day, time, start, safeEnd, nextAll);
    toast({ title: `Moved to ${format(start, "EEE d MMM")}${time ? `, ${formatClock(start)}` : ""}`, description: i.title, action: { label: "Undo", onClick: () => void write(todayKey(prev.start), prev.allDay ? null : format(prev.start, "HH:mm"), prev.start, prev.end, prev.allDay) } });
  };

  // The floating button on a phone adds to the day you're looking at.
  useEffect(() => {
    if (!phone) return;
    const hour = Math.min(22, new Date().getHours() + 1);
    useUI.setState({ addPreset: { dueDate: todayKey(date), start: addHours(startOfDay(date), hour).toISOString() } });
    return () => useUI.setState({ addPreset: null });
  }, [phone, date]);

  const go = (n: number) => setDate(view === "month" && phone ? landOn(new Date(date.getFullYear(), date.getMonth() + n, 1)) : view === "month" ? new Date(date.getFullYear(), date.getMonth() + n, 1) : addDays(date, n * (view === "week" ? 7 : view === "day" ? 1 : 30)));
  const wk = { start: startOfWeek(date, { weekStartsOn: wso }), end: endOfWeek(date, { weekStartsOn: wso }) };
  const title = phone && view !== "week" ? format(date, view === "month" ? "MMM yyyy" : "EEE d MMM") : view === "month" ? format(date, "MMMM yyyy") : view === "day" ? format(date, "EEEE, d MMMM") : view === "week" ? `${format(wk.start, "d MMM")} to ${format(wk.end, "d MMM")}` : `From ${format(date, "d MMMM")}`;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h2 aria-live="polite" className="mr-2 font-display text-[calc(1.45rem*var(--display-scale))] leading-none phone:mr-0 phone:flex-1 phone:text-[calc(1.6rem*var(--display-scale))]">{title}</h2>
        <IconButton icon={ChevronLeft} label="Earlier" onClick={() => go(-1)} />
        <IconButton icon={ChevronRight} label="Later" onClick={() => go(1)} />
        <Button size="sm" onClick={() => setDate(new Date())}>Today</Button>
        {!phone && <span className="flex-1" />}
        {phone ? (
          <Menu label="Colour by" trigger={<button type="button" aria-label="Colours" className="inline-flex size-10 cursor-pointer items-center justify-center rounded-md text-muted"><Palette size={18} strokeWidth={1.7} /></button>}
            items={[{ label: "Colour by course", checked: colorBy === "course", onSelect: () => setColorBy("course") }, { label: "Colour by type", checked: colorBy === "type", onSelect: () => setColorBy("type") }]} />
        ) : <Segmented label="Colour by" value={colorBy} onChange={setColorBy} options={[{ value: "course", label: "By course" }, { value: "type", label: "By type" }]} />}
        <Segmented<V> label="Calendar view" value={view} onChange={setView} options={VIEWS.filter((v) => !phone || v.value !== "week")} className="phone:w-full" />
      </div>
      {view === "agenda" ? <Agenda items={items} from={startOfDay(date)} onOpen={open} /> : view === "month" && phone ? (
        <PhoneMonth items={items} date={date} setDate={setDate} weekStartsOn={wso} onOpen={open} />
      ) : (
        <div className="surface overflow-hidden" style={{ height: phone ? "max(24rem, calc(100vh - 19rem))" : "max(36rem, calc(100vh - 15rem))" }}>
          <DnDCalendar
            localizer={localizer} events={items} view={view as View} date={date} toolbar={false} popup selectable resizable
            onView={(v) => setView(v as V)} onNavigate={setDate} views={["month", "week", "day"]}
            scrollToTime={new Date(1970, 0, 1, 8)} step={30} timeslots={2} longPressThreshold={200}
            formats={{ dayFormat: (d: Date) => format(d, "EEE d"), weekdayFormat: (d: Date) => format(d, "EEE"), dateFormat: (d: Date) => format(d, "d"), timeGutterFormat: formatHour, eventTimeRangeFormat: ({ start, end }: { start: Date; end: Date }) => `${formatClock(start)} to ${formatClock(end)}` }}
            draggableAccessor={() => true} resizableAccessor={(e) => e.kind === "event"}
            onEventDrop={(x) => void move(x)} onEventResize={(x) => void move(x)}
            onSelectEvent={open}
            onDrillDown={(d) => { setDate(d); setView("day"); }}
            onSelectSlot={({ start, end, action }) => {
              if (view === "month") {
                const n = differenceInCalendarDays(end, start);
                if (action !== "select" || n <= 1) ui.openQuickAdd({ kind: "task", dueDate: todayKey(start) });
              } else ui.openQuickAdd({ kind: only ? "task" : "event", dueDate: todayKey(start), dueTime: format(start, "HH:mm"), start: start.toISOString(), end: (action === "click" ? addHours(start, 1) : end).toISOString() });
            }}
            components={{ event: Chip }}
            eventPropGetter={(e) => ({ className: cn(e.soon && "is-soon", e.kind === "exam" && "is-exam"), style: { "--ev": e.color } as React.CSSProperties })}
          />
        </div>
      )}
      {view !== "agenda" && !(phone && view === "month") && <p className="mt-3 text-[0.8rem] text-subtle">{phone ? "Tap an hour to add something. Hold anything, then drag to reschedule it." : "Click a day to add something. Drag anything to reschedule it."}</p>}
    </div>
  );
}

function Agenda({ items, from, onOpen }: { items: Item[]; from: Date; onOpen: (i: Item) => void }) {
  const to = addDays(from, 60);
  const first = todayKey(from), end = todayKey(to);
  const byDay = new Map<string, Item[]>();
  for (const i of items) for (const k of daysOf(i)) if (k >= first && k < end) byDay.set(k, [...(byDay.get(k) ?? []), i]);
  const days = [...byDay.keys()].sort();
  if (!days.length) return <EmptyState art="calendar" title="Nothing scheduled" description="The next 60 days are open." />;
  return (
    <div className="surface px-6 py-2 phone:px-4">
      {days.map((d) => {
        const at = parseDay(d)!;
        const n = differenceInCalendarDays(at, new Date());
        return (
          <section key={d} className="flex gap-8 border-b border-border py-4 last:border-0 phone:flex-col phone:gap-2">
            <h3 className="w-28 shrink-0 phone:flex phone:w-full phone:items-baseline phone:gap-2"><span className={cn("block text-[0.98rem] font-semibold", n === 0 && "text-accent-ink")}>{n === 0 ? "Today" : n === 1 ? "Tomorrow" : format(at, "EEEE")}</span><span className="text-[0.82rem] text-muted">{format(at, "d MMMM")}</span></h3>
            <ul className="min-w-0 flex-1 space-y-0.5">
              {byDay.get(d)!.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime()).map((i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => onOpen(i)} className="flex w-full cursor-pointer items-center gap-4 rounded-md px-2 py-1.5 text-left hover:bg-hover phone:gap-3 phone:px-0 phone:py-2.5">
                    <span className="w-18 phone:w-16 text-[0.82rem] whitespace-nowrap text-muted tabular">{i.allDay || todayKey(i.start) !== d ? "" : formatClock(i.start)}</span>
                    <span className="size-2 shrink-0 rounded-full" style={{ background: i.color }} />
                    <span className={cn("min-w-0 flex-1 truncate text-[0.92rem]", i.done && "text-subtle line-through")}>{i.title}</span>
                    <span className="text-[0.82rem] text-muted phone:max-w-[35%] phone:truncate">{i.meta}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
