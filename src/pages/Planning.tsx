import { useMemo } from "react";
import { addDays, addWeeks, endOfWeek, format, startOfWeek } from "date-fns";
import { ArrowLeft, ArrowRight, Minus, Plus, Timer } from "lucide-react";
import { useState } from "react";
import { Figure } from "@/components/charts";
import { AutoText, Button, EmptyState, Field, IconButton, PageHeader, Progress, SectionTitle } from "@/components/ui";
import { CourseTag, DueText, PriorityBadge, TaskRow } from "@/features/task-parts";
import { isOpen, remainingMinutes } from "@/lib/priority";
import { completedBetween, isOverdue, sessionsBetween, sumSeconds } from "@/lib/stats";
import { formatClock, formatHours, formatMinutes, plural, todayKey } from "@/lib/utils";
import { saveReview, updateTask, useData } from "@/store/data";
import { useBlocked, usePriorities } from "@/store/selectors";
import { startTimer } from "@/store/timer";
import { useUI } from "@/store/ui";

export function Plan() {
  const { tasks, events } = useData();
  const prio = usePriorities();
  const blocked = useBlocked();
  const { navigate } = useUI.getState();
  const today = todayKey();
  const [hours, setHours] = useState(4);
  const planned = tasks.filter((t) => t.plannedFor === today && t.status !== "archived").sort((a, b) => a.sortOrder - b.sortOrder);
  const open = planned.filter(isOpen);
  const minutes = open.reduce((n, t) => n + remainingMinutes(t), 0);
  const suggestions = useMemo(() => tasks.filter((t) => isOpen(t) && t.plannedFor !== today && !blocked.has(t.id)).sort((a, b) => prio.get(b.id)!.score - prio.get(a.id)!.score).slice(0, 10), [tasks, prio, blocked, today]);
  const schedule = events.filter((e) => todayKey(new Date(e.start)) === today).sort((a, b) => a.start.localeCompare(b.start));
  const over = minutes > hours * 60;
  return (
    <div>
      <PageHeader title="Plan today" description={`${format(new Date(), "EEEE, d MMMM")}. Choose what fits, and let the rest wait.`} actions={open.length > 0 && <Button variant="primary" icon={Timer} onClick={() => { startTimer({ taskId: open[0].id }); navigate("focus"); }}>Start with the first</Button>} />
      <div className="surface pad mb-9 flex flex-wrap items-center gap-x-9 gap-y-4">
        <div className="flex items-center gap-2"><span className="text-[0.9rem] text-muted">Time I have</span><IconButton icon={Minus} label="Less time" disabled={hours <= 0.5} onClick={() => setHours(hours - 0.5)} /><span className="w-14 text-center text-[1.05rem] font-semibold tabular">{formatMinutes(hours * 60)}</span><IconButton icon={Plus} label="More time" disabled={hours >= 14} onClick={() => setHours(hours + 0.5)} /></div>
        <div className="min-w-60 flex-1"><Progress value={(minutes / (hours * 60)) * 100} color={over ? "var(--warning)" : undefined} label="Planned time" /><p className="mt-2 text-[0.86rem] text-muted">{formatMinutes(minutes)} planned. {over ? `That's ${formatMinutes(minutes - hours * 60)} more than you have; consider moving something.` : `${formatMinutes(hours * 60 - minutes)} still free.`}</p></div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-2">
        <section>
          <SectionTitle>On the desk today</SectionTitle>
          {planned.length ? <div className="surface px-5 py-1.5">{planned.map((t) => <TaskRow key={t.id} task={t} trailing={<IconButton icon={ArrowRight} size={15} label="Move to tomorrow" onClick={() => void updateTask(t.id, { plannedFor: todayKey(addDays(new Date(), 1)) })} />} />)}</div> : <EmptyState compact art="tasks" title="Nothing chosen yet" description="Pick from the suggestions. Two or three real things make a good day." />}
          {schedule.length > 0 && <div className="mt-7"><p className="mb-2 text-[0.9rem] font-medium">Already in your calendar</p>{schedule.map((e) => <p key={e.id} className="flex gap-4 py-1 text-[0.9rem]"><span className="w-40 shrink-0 text-muted tabular">{e.allDay ? "All day" : `${formatClock(new Date(e.start))} to ${formatClock(new Date(e.end))}`}</span>{e.title}</p>)}</div>}
        </section>
        <section>
          <SectionTitle>Suggested, by priority</SectionTitle>
          {suggestions.length ? <div className="surface divide-y divide-border px-5">{suggestions.map((t) => (
            <div key={t.id} className="flex items-center gap-3 py-2.5">
              <IconButton icon={Plus} label={`Plan ${t.title} for today`} onClick={() => void updateTask(t.id, { plannedFor: today })} />
              <div className="min-w-0 flex-1"><p className="truncate text-[0.93rem] font-medium">{t.title}</p><p className="flex flex-wrap gap-x-3"><CourseTag courseId={t.courseId} /><DueText task={t} /><span className="text-[0.82rem] text-muted tabular">{formatMinutes(remainingMinutes(t))}</span></p></div>
              <span className="phone:hidden"><PriorityBadge p={prio.get(t.id)!} /></span>
            </div>))}</div> : <p className="text-[0.9rem] text-muted">{tasks.some(isOpen) ? "Everything open is already in today's plan." : "No open tasks."}</p>}
        </section>
      </div>
    </div>
  );
}

export function Review() {
  const { tasks, focusSessions, settings, reviews } = useData();
  const [offset, setOffset] = useState(0);
  const start = startOfWeek(addWeeks(new Date(), offset), { weekStartsOn: settings.weekStartsOn });
  const end = endOfWeek(start, { weekStartsOn: settings.weekStartsOn });
  const key = todayKey(start);
  const review = reviews.find((r) => r.weekStart === key);
  const done = completedBetween(tasks, start, end).sort((a, b) => (a.completedAt ?? "").localeCompare(b.completedAt ?? ""));
  const slipped = tasks.filter((t) => isOverdue(t) && t.dueDate! >= key && t.dueDate! <= todayKey(end));
  const nextA = todayKey(addDays(end, 1)), nextB = todayKey(addDays(end, 7));
  const ahead = tasks.filter((t) => isOpen(t) && t.dueDate && t.dueDate >= nextA && t.dueDate <= nextB).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  const secs = sumSeconds(sessionsBetween(focusSessions, start, end));
  return (
    <div>
      <PageHeader title="Weekly review" description={`${format(start, "d MMMM")} to ${format(end, "d MMMM")}`} actions={<><IconButton icon={ArrowLeft} label="Previous week" onClick={() => setOffset(offset - 1)} /><Button size="sm" disabled={offset === 0} onClick={() => setOffset(0)}>This week</Button><IconButton icon={ArrowRight} label="Next week" disabled={offset === 0} onClick={() => setOffset(offset + 1)} /></>} />
      <div className="figures mb-9"><Figure value={done.length} label="Completed" /><Figure value={`${formatHours(secs)}h`} label={`Focused, goal ${settings.weeklyGoalHours}h`} /><Figure value={slipped.length} label="Slipped" tone={slipped.length ? "danger" : undefined} /><Figure value={ahead.length} label="Due the week after" /></div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-2">
        <div className="space-y-9">
          <section><SectionTitle>What you finished</SectionTitle>{done.length ? <ul className="space-y-2">{done.map((t) => <li key={t.id} className="flex items-baseline justify-between gap-4 text-[0.92rem]"><span className="truncate">{t.title}</span><CourseTag courseId={t.courseId} /></li>)}</ul> : <p className="text-[0.9rem] text-muted">No tasks were completed this week.</p>}</section>
          {slipped.length > 0 && <section><SectionTitle>Slipped past its date</SectionTitle><div className="surface px-5 py-1.5">{slipped.map((t) => <TaskRow key={t.id} task={t} />)}</div></section>}
          <section><SectionTitle>The week after</SectionTitle>{ahead.length ? <div className="surface px-5 py-1.5">{ahead.map((t) => <TaskRow key={t.id} task={t} />)}</div> : <p className="text-[0.9rem] text-muted">Nothing is due yet.</p>}</section>
        </div>
        <section key={key} className="space-y-5">
          <SectionTitle>Reflect</SectionTitle>
          <Field label="What went well?"><AutoText multiline rows={4} value={review?.wins ?? ""} onSave={(wins) => void saveReview(key, { wins })} /></Field>
          <Field label="What got in the way?"><AutoText multiline rows={4} value={review?.challenges ?? ""} onSave={(challenges) => void saveReview(key, { challenges })} /></Field>
          <Field label="What matters most next week?" hint={`Saved as you type. ${plural(reviews.length, "review")} so far.`}><AutoText multiline rows={4} value={review?.focusNext ?? ""} onSave={(focusNext) => void saveReview(key, { focusNext })} /></Field>
        </section>
      </div>
    </div>
  );
}
