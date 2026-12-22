import { useMemo } from "react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { format, getDayOfYear, subWeeks } from "date-fns";
import { ClipboardList, FileText, FolderKanban, GraduationCap, NotebookPen, Sunrise, Timer } from "lucide-react";
import { axis, ChartTip, Figure } from "@/components/charts";
import { Button, EmptyState, LinkButton, PageHeader, Progress, SectionTitle } from "@/components/ui";
import { NextUp } from "@/features/NextUp";
import { CourseTag, TaskRow } from "@/features/task-parts";
import { QUOTES } from "@/lib/constants";
import { isOpen, PRIORITY_RANK } from "@/lib/priority";
import { byDay, completedBetween, completionRate, focusStreak, isOverdue, sessionsBetween, sumSeconds, upcoming, weekRange } from "@/lib/stats";
import { cn, formatHours, formatTime, parseDay, plural, todayKey } from "@/lib/utils";
import { useData } from "@/store/data";
import { usePriorities } from "@/store/selectors";
import { startTimer } from "@/store/timer";
import { useUI } from "@/store/ui";

const TYPE = { task: "", project: "Project deadline", milestone: "Milestone", exam: "Exam" } as const;

export function Dashboard() {
  const s = useData();
  const prio = usePriorities();
  const { navigate, openQuickAdd, openTask } = useUI.getState();
  const now = new Date();
  const week = weekRange(now, s.settings.weekStartsOn);

  const open = useMemo(() => s.tasks.filter(isOpen), [s.tasks]);
  const top = useMemo(() => {
    const today = todayKey();
    return [...open]
      .sort((a, b) => {
        const pa = prio.get(a.id)!;
        const pb = prio.get(b.id)!;
        const manual = (p: typeof pa) => (p.manual ? PRIORITY_RANK[p.label] * 25 : p.score);
        return Number(b.pinned) - Number(a.pinned) || Number(b.plannedFor === today) - Number(a.plannedFor === today) || manual(pb) - manual(pa);
      })
      .slice(0, 6);
  }, [open, prio]);
  const overdue = open.filter((t) => isOverdue(t)).length;
  const next = useMemo(() => upcoming(s), [s]);
  const soon = next.filter((x) => x.daysLeft <= 7).length;
  const doneWeek = completedBetween(s.tasks, week.start, week.end).length;
  const doneLast = completedBetween(s.tasks, subWeeks(week.start, 1), subWeeks(week.end, 1)).length;
  const rate = completionRate(s.tasks);
  const days = byDay(s.tasks, s.focusSessions, week.start, week.end);
  const weekSessions = sessionsBetween(s.focusSessions, week.start, week.end);
  const weekSecs = sumSeconds(weekSessions);
  const streak = focusStreak(s.focusSessions);
  const goal = s.settings.weeklyGoalHours;

  const h = now.getHours();
  const hello = h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const message = !s.tasks.length && !s.exams.length
    ? "A clear desk. Add what's on your mind and STUDIÉ will put it in order."
    : overdue ? `${plural(overdue, "task")} slipped past ${overdue === 1 ? "its" : "their"} deadline. Start there and the rest gets lighter.`
      : soon ? `${plural(soon, "deadline")} in the next seven days, and nothing overdue.`
        : "Nothing due this week. A good time to get ahead.";
  const quote = QUOTES[getDayOfYear(now) % QUOTES.length];

  return (
    <div>
      <PageHeader title={<>{hello}{s.settings.name ? `, ${s.settings.name}` : ""}</>} description={<>{format(now, "EEEE, d MMMM")}. {message}</>}
        actions={<><Button icon={Sunrise} onClick={() => navigate("plan")}>Plan my day</Button><Button icon={ClipboardList} onClick={() => navigate("review")}>Weekly review</Button></>} />

      <div className="figures mb-8 phone:mb-7">
        <Figure value={doneWeek} label="Done this week" sub={doneLast ? `${doneLast} last week` : undefined} />
        <Figure value={open.length} label="Remaining" />
        <Figure value={soon} label="Due in 7 days" />
        <Figure value={overdue} label="Overdue" tone={overdue ? "danger" : undefined} />
        <Figure value={rate === null ? "–" : `${rate}%`} label="Of all work complete" />
      </div>

      <div className="grid gap-x-9 gap-y-9 xl:grid-cols-[minmax(0,1fr)_23.5rem] phone:flex phone:flex-col phone:gap-8">
        <div className="min-w-0 space-y-9 phone:contents phone:space-y-0">
          <section>
            <SectionTitle action={open.length > 6 && <LinkButton onClick={() => navigate("tasks")}>All {open.length} tasks</LinkButton>}>Today's priorities</SectionTitle>
            <div className="surface px-5 py-1.5 phone:px-4">
              {top.map((t) => <TaskRow key={t.id} task={t} />)}
              {!top.length && <EmptyState compact art="tasks" title={s.tasks.length ? "All clear" : "Nothing here yet"} description={s.tasks.length ? "Every task is finished." : "Your most pressing tasks will rise to the top of this list on their own."} action={<Button variant="primary" onClick={() => openQuickAdd({ kind: "assignment" })}>Add an assignment</Button>} />}
            </div>
          </section>

          <section className="phone:order-1">
            <SectionTitle action={<LinkButton onClick={() => navigate("analytics")}>Analytics</LinkButton>}>This week</SectionTitle>
            <div className="surface pad">
              {days.some((d) => d.completed || d.minutes) ? (
                <div className="grid gap-6 md:grid-cols-2">
                  {([["completed", "Tasks completed", "var(--chart-1)"], ["minutes", "Focus minutes", "var(--chart-2)"]] as const).map(([key, label, color]) => (
                    <figure key={key}>
                      <figcaption className="mb-2 text-[0.84rem] text-muted">{label}</figcaption>
                      <ResponsiveContainer width="100%" height={150}>
                        <BarChart data={days} margin={{ top: 4, right: 0, bottom: 0, left: -28 }}>
                          <XAxis dataKey="label" {...axis} />
                          <YAxis allowDecimals={false} {...axis} />
                          <Tooltip cursor={{ fill: "var(--hover)", opacity: 0.6 }} content={<ChartTip format={(v) => (key === "minutes" ? `${v} min` : plural(v, "task"))} />} />
                          <Bar dataKey={key} name={label} radius={[3, 3, 0, 0]} maxBarSize={26} isAnimationActive={false}>
                            {days.map((d) => <Cell key={d.key} fill={color} fillOpacity={d.key === todayKey() ? 1 : 0.6} />)}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </figure>
                  ))}
                </div>
              ) : <EmptyState compact art="chart" title="The week is just starting" description="Finish a task or a focus session and it shows up here." />}
            </div>
          </section>
        </div>

        <aside className="min-w-0 space-y-9 phone:contents phone:space-y-0">
          <NextUp />

          <section>
            <SectionTitle action={next.length > 0 && <LinkButton onClick={() => navigate("calendar")}>Calendar</LinkButton>}>Coming up</SectionTitle>
            {next.length ? (
              <ol>
                {next.slice(0, 7).map((x, i, arr) => {
                  const first = i === 0 || arr[i - 1].date !== x.date;
                  const d = parseDay(x.date)!;
                  return (
                    <li key={x.id} className="flex gap-4">
                      <div className="w-11 shrink-0 pt-2 text-right">
                        {first && <><p className={cn("text-[1.02rem] leading-none font-semibold tabular", x.daysLeft <= 1 && "text-accent-ink")}>{format(d, "d")}</p><p className="mt-1 text-[0.73rem] text-subtle">{x.daysLeft === 0 ? "Today" : format(d, "EEE")}</p></>}
                      </div>
                      <button type="button" onClick={() => x.type === "task" ? openTask(x.targetId) : navigate(x.type === "exam" ? "exams" : "projects", x.targetId)} className="min-w-0 flex-1 cursor-pointer border-l border-border-strong py-2 pl-4 text-left hover:border-accent">
                        <span className="block truncate text-[0.91rem] font-medium">{x.title}</span>
                        <span className="mt-0.5 flex items-center gap-3 text-[0.8rem] text-muted"><CourseTag courseId={x.courseId} className="text-[0.8rem]" />{TYPE[x.type] && <span>{TYPE[x.type]}</span>}{x.time && <span>{formatTime(x.time)}</span>}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            ) : <p className="text-[0.88rem] leading-relaxed text-muted">No deadlines in the next three weeks. Dated tasks, milestones and exams appear here in order.</p>}
          </section>

          <section className="phone:order-1">
            <SectionTitle action={<LinkButton onClick={() => { startTimer(); navigate("focus"); }}>Start a session</LinkButton>}>Focus this week</SectionTitle>
            <p className="text-[0.92rem]"><span className="font-semibold tabular">{formatHours(weekSecs)}h</span> <span className="text-muted">of your {goal}h goal</span></p>
            <Progress value={goal ? (weekSecs / 3600 / goal) * 100 : 0} label="Weekly study goal" className="mt-2.5" />
            <p className="mt-3 text-[0.85rem] text-muted">{plural(weekSessions.length, "session")}{streak > 0 ? `, ${streak}-day streak` : ""}. {formatHours(sumSeconds(s.focusSessions))}h in total.</p>
          </section>

          <section className="phone:hidden">
            <SectionTitle>Quick actions</SectionTitle>
            <div className="-ml-3 grid grid-cols-2">
              <Button variant="ghost" icon={FileText} className="justify-start" onClick={() => openQuickAdd({ kind: "assignment" })}>Add assignment</Button>
              <Button variant="ghost" icon={GraduationCap} className="justify-start" onClick={() => openQuickAdd({ kind: "exam" })}>Add exam</Button>
              <Button variant="ghost" icon={FolderKanban} className="justify-start" onClick={() => openQuickAdd({ kind: "project" })}>Add project</Button>
              <Button variant="ghost" icon={NotebookPen} className="justify-start" onClick={() => openQuickAdd({ kind: "note" })}>Add note</Button>
              <Button variant="ghost" icon={Timer} className="justify-start" onClick={() => { startTimer(); navigate("focus"); }}>Start focus</Button>
            </div>
          </section>
        </aside>
      </div>

      {s.settings.showQuote && (
        <blockquote className="mt-14 phone:mt-10 border-t border-border pt-6 text-center text-muted">
          <p className="font-display text-[1.08rem] text-balance italic">“{quote.text}”</p>
          <footer className="mt-1.5 text-[0.8rem] text-subtle">{quote.by}</footer>
        </blockquote>
      )}
    </div>
  );
}
