import { useMemo, useState, type ReactNode } from "react";
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isAfter, isSameMonth, startOfMonth, startOfWeek, subDays } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { axis, ChartTip, Figure } from "@/components/charts";
import { Button, Dot, EmptyState, IconButton, PageHeader, Progress, SectionTitle, Segmented, Tip } from "@/components/ui";
import { isOpen } from "@/lib/priority";
import { byDay, byWeek, completionRate, isDone, isOverdue, sumSeconds } from "@/lib/stats";
import { cn, formatHours, formatMinutes, plural, todayKey } from "@/lib/utils";
import { useData } from "@/store/data";
import { projectProgress } from "@/store/selectors";
import { useUI } from "@/store/ui";

type Range = "30" | "90" | "365" | "all";

function Block({ title, note, children, action }: { title: string; note?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return <section className="min-w-0"><SectionTitle action={action}>{title}</SectionTitle><div className="surface pad">{children}{note && <p className="mt-3 text-[0.8rem] text-subtle">{note}</p>}</div></section>;
}
const None = ({ children }: { children: ReactNode }) => <p className="py-12 text-center text-[0.88rem] text-muted">{children}</p>;

export function Analytics() {
  const s = useData();
  const ui = useUI.getState();
  const [range, setRange] = useState<Range>("90");
  const [month, setMonth] = useState(startOfMonth(new Date()));
  const [measure, setMeasure] = useState<"completed" | "minutes">("completed");
  const wso = s.settings.weekStartsOn;
  const now = new Date();

  const from = range === "all" ? null : todayKey(subDays(now, Number(range) - 1));
  const { tasks, sessions } = useMemo(() => ({
    // A task belongs to the range by when it was finished, else by when it is or was due.
    tasks: from ? s.tasks.filter((t) => (isDone(t) ? todayKey(new Date(t.completedAt ?? t.updatedAt)) >= from : isOpen(t))) : s.tasks,
    sessions: from ? s.focusSessions.filter((f) => todayKey(new Date(f.startedAt)) >= from) : s.focusSessions,
  }), [s.tasks, s.focusSessions, from]);

  const done = tasks.filter(isDone);
  const rate = completionRate(tasks);
  const overdue = s.tasks.filter((t) => isOverdue(t)).length;
  const secs = sumSeconds(sessions);
  const weeks = useMemo(() => byWeek(s.tasks, s.focusSessions, range === "30" ? 5 : range === "90" ? 13 : 26, wso), [s.tasks, s.focusSessions, range, wso]);

  const weekdays = useMemo(() => {
    const names = Array.from({ length: 7 }, (_, i) => (i + wso) % 7);
    return names.map((d) => ({ label: format(new Date(2023, 0, 1 + d), "EEE"), completed: done.filter((t) => t.completedAt && new Date(t.completedAt).getDay() === d).length, minutes: Math.round(sumSeconds(sessions.filter((f) => new Date(f.startedAt).getDay() === d)) / 60) }));
  }, [done, sessions, wso]);
  const hours = useMemo(() => Array.from({ length: 24 }, (_, h) => ({ label: `${String(h).padStart(2, "0")}:00`, minutes: Math.round(sumSeconds(sessions.filter((f) => new Date(f.startedAt).getHours() === h)) / 60) })), [sessions]);
  const courseRows = useMemo(() => [...s.courses.map((c) => ({ id: c.id, name: c.name, color: c.color })), { id: "", name: "No course", color: "var(--subtle)" }].map((c) => {
    const mine = tasks.filter((t) => (t.courseId ?? "") === c.id);
    return { ...c, done: mine.filter(isDone).length, total: mine.filter((t) => isDone(t) || isOpen(t)).length, secs: sumSeconds(sessions.filter((f) => (f.courseId ?? "") === c.id)) };
  }).filter((c) => c.total || c.secs).sort((a, b) => b.secs - a.secs || b.done - a.done), [s.courses, tasks, sessions]);
  const maxCourse = Math.max(1, ...courseRows.map((c) => c.secs));

  const gridStart = startOfWeek(month, { weekStartsOn: wso });
  const heat = byDay(s.tasks, s.focusSessions, gridStart, endOfWeek(endOfMonth(month), { weekStartsOn: wso }));
  const maxHeat = Math.max(1, ...heat.filter((d) => isSameMonth(d.date, month)).map((d) => d[measure]));
  const best = [...weekdays].sort((a, b) => b.completed - a.completed)[0];
  const projects = s.projects.filter((p) => p.status !== "archived");

  if (!s.tasks.some(isDone) && !s.focusSessions.length) {
    return <div><PageHeader title="Analytics" /><EmptyState art="chart" title="Not enough history yet" description="Every chart here is drawn from your own work, never from examples. Complete a task or finish a focus session to see the first marks." action={<><Button variant="primary" onClick={() => ui.navigate("tasks")}>Go to tasks</Button><Button onClick={() => ui.navigate("focus")}>Start focusing</Button></>} /></div>;
  }
  const grid = <CartesianGrid vertical={false} stroke="var(--border)" />;
  return (
    <div>
      <PageHeader title="Analytics" actions={<Segmented<Range> label="Range" value={range} onChange={setRange} options={[{ value: "30", label: "30 days" }, { value: "90", label: "90 days" }, { value: "365", label: "Year" }, { value: "all", label: "All time" }]} />} />
      <div className="mb-10 flex divide-x divide-border border-y border-border py-5"><Figure value={done.length} label="Tasks completed" /><Figure value={rate === null ? "–" : `${rate}%`} label="Completion rate" /><Figure value={overdue} label="Overdue now" tone={overdue ? "danger" : undefined} /><Figure value={`${formatHours(secs)}h`} label="Studied" /><Figure value={sessions.length} label="Study sessions" sub={sessions.length ? `${formatMinutes(secs / 60 / sessions.length)} on average` : undefined} /></div>
      <div className="grid gap-x-8 gap-y-10 xl:grid-cols-2">
        <Block title="Tasks completed each week">
          <ResponsiveContainer width="100%" height={220}><BarChart data={weeks} margin={{ top: 6, right: 0, bottom: 0, left: -26 }}>{grid}<XAxis dataKey="label" {...axis} minTickGap={18} /><YAxis allowDecimals={false} {...axis} /><Tooltip cursor={{ fill: "var(--hover)", opacity: 0.6 }} content={<ChartTip format={(v) => plural(v, "task")} />} /><Bar dataKey="completed" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} /></BarChart></ResponsiveContainer>
        </Block>
        <Block title="Study hours each week" note={`The line marks your goal of ${s.settings.weeklyGoalHours} hours.`}>
          <ResponsiveContainer width="100%" height={196}><BarChart data={weeks} margin={{ top: 6, right: 0, bottom: 0, left: -26 }}>{grid}<XAxis dataKey="label" {...axis} minTickGap={18} /><YAxis {...axis} domain={[0, (m: number) => Math.ceil(Math.max(m, s.settings.weeklyGoalHours) * 1.1)]} /><Tooltip cursor={{ fill: "var(--hover)", opacity: 0.6 }} content={<ChartTip format={(v) => `${v} hours`} />} /><ReferenceLine y={s.settings.weeklyGoalHours} stroke="var(--muted)" strokeDasharray="4 4" /><Bar dataKey="hours" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} /></BarChart></ResponsiveContainer>
        </Block>
        <Block title="Completion trend" note="Share of the work due each week that is now done. Weeks with nothing due are skipped.">
          {weeks.filter((w) => w.due).length > 1 ? <ResponsiveContainer width="100%" height={196}><AreaChart data={weeks.filter((w) => w.due).map((w) => ({ label: w.label, pct: Math.round((w.dueDone / w.due) * 100), detail: `${w.dueDone} of ${w.due} done` }))} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>{grid}<XAxis dataKey="label" {...axis} minTickGap={18} /><YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v: number) => `${v}%`} {...axis} /><Tooltip cursor={{ stroke: "var(--border-strong)" }} content={(p) => <ChartTip active={p.active} label={p.label} payload={p.payload} format={(v) => `${v}%, ${(p.payload?.[0]?.payload as { detail?: string } | undefined)?.detail ?? ""}`} />} /><Area dataKey="pct" stroke="var(--chart-1)" strokeWidth={2} fill="var(--chart-1)" fillOpacity={0.12} dot={{ r: 4, fill: "var(--chart-1)", stroke: "var(--card)", strokeWidth: 2 }} isAnimationActive={false} /></AreaChart></ResponsiveContainer> : <None>Needs at least two weeks with dated tasks.</None>}
        </Block>
        <Block title="Activity by day" action={<Segmented label="Measure" value={measure} onChange={setMeasure} options={[{ value: "completed", label: "Tasks" }, { value: "minutes", label: "Focus" }]} />}>
          <div className="mb-3 flex items-center justify-between"><p className="text-[0.92rem] font-medium">{format(month, "MMMM yyyy")}</p><span className="flex"><IconButton icon={ChevronLeft} label="Previous month" onClick={() => setMonth(addMonths(month, -1))} /><IconButton icon={ChevronRight} label="Next month" disabled={isSameMonth(month, now)} onClick={() => setMonth(addMonths(month, 1))} /></span></div>
          <div className="grid grid-cols-7 gap-1.5">
            {eachDayOfInterval({ start: gridStart, end: heat[6].date }).map((d) => <span key={+d} className="text-center text-[0.72rem] text-subtle">{format(d, "EEE")}</span>)}
            {heat.map((d) => {
              if (!isSameMonth(d.date, month)) return <span key={d.key} />;
              const v = d[measure];
              const text = measure === "completed" ? plural(v, "task") : `${v} min`;
              return <Tip key={d.key} label={`${format(d.date, "d MMM")}: ${text}`}><span tabIndex={0} role="img" aria-label={`${format(d.date, "d MMMM")}, ${text}`} className={cn("flex h-7 items-center justify-center rounded-xs text-[0.72rem] text-muted tabular", isAfter(d.date, now) && "opacity-40", v / maxHeat > 0.55 && "text-accent-fg")} style={{ background: v ? `color-mix(in oklab, var(--accent) ${Math.round(18 + (v / maxHeat) * 82)}%, var(--card))` : "var(--card-2)" }}>{format(d.date, "d")}</span></Tip>;
            })}
          </div>
        </Block>
        <Block title="By weekday" note={best.completed ? `You finish the most on ${best.label}.` : undefined}>
          <ResponsiveContainer width="100%" height={190}><BarChart data={weekdays} margin={{ top: 6, right: 0, bottom: 0, left: -26 }}>{grid}<XAxis dataKey="label" {...axis} /><YAxis allowDecimals={false} {...axis} /><Tooltip cursor={{ fill: "var(--hover)", opacity: 0.6 }} content={<ChartTip format={(v) => plural(v, "task")} />} /><Bar dataKey="completed" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} /></BarChart></ResponsiveContainer>
        </Block>
        <Block title="When you study" note={sessions.length ? "Focus minutes by the hour each session began." : undefined}>
          {sessions.length ? <ResponsiveContainer width="100%" height={190}><BarChart data={hours} margin={{ top: 6, right: 0, bottom: 0, left: -20 }}>{grid}<XAxis dataKey="label" {...axis} interval={5} /><YAxis allowDecimals={false} {...axis} /><Tooltip cursor={{ fill: "var(--hover)", opacity: 0.6 }} content={<ChartTip format={(v) => `${v} min`} />} /><Bar dataKey="minutes" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} /></BarChart></ResponsiveContainer> : <None>No focus sessions in this range.</None>}
        </Block>
        <Block title="Courses">
          {courseRows.length ? <table className="w-full text-[0.88rem]"><thead><tr className="text-left text-[0.78rem] text-subtle"><th className="pb-2 font-medium">Course</th><th className="w-[36%] pb-2 font-medium">Study time</th><th className="pb-2 text-right font-medium">Tasks done</th></tr></thead><tbody>{courseRows.map((c) => <tr key={c.id}><td className="max-w-0 py-1.5 pr-4"><span className="flex items-center gap-2"><Dot color={c.color} /><span className="truncate">{c.name}</span></span></td><td><span className="flex items-center gap-2.5"><span className="h-2.5 rounded-r-[4px]" style={{ width: `${(c.secs / maxCourse) * 65}%`, minWidth: c.secs ? 3 : 0, background: c.color }} /><span className="text-[0.8rem] whitespace-nowrap text-muted tabular">{c.secs ? formatMinutes(c.secs / 60) : "–"}</span></span></td><td className="text-right text-muted tabular">{c.done} of {c.total}</td></tr>)}</tbody></table> : <None>No course activity in this range.</None>}
        </Block>
        <Block title="Project progress">
          {projects.length ? <ul className="space-y-4">{projects.map((p) => { const pr = projectProgress(p, s.tasks, s.subtasks, s.milestones); return <li key={p.id}><button type="button" onClick={() => ui.navigate("projects", p.id)} className="mb-1.5 flex w-full cursor-pointer justify-between text-left text-[0.89rem] hover:underline"><span>{p.name}</span><span className="text-muted tabular">{pr.progress}%</span></button><Progress value={pr.progress} label={p.name} color="var(--chart-1)" /></li>; })}</ul> : <None>No projects yet.</None>}
        </Block>
      </div>
    </div>
  );
}
