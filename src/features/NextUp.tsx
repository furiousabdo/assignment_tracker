import { useMemo, useState } from "react";
import { Play } from "lucide-react";
import { Button, LinkButton, Segmented } from "@/components/ui";
import { recommendNext } from "@/lib/priority";
import { formatMinutes } from "@/lib/utils";
import { useData } from "@/store/data";
import { useBlocked } from "@/store/selectors";
import { startTimer } from "@/store/timer";
import { useUI } from "@/store/ui";
import { CourseTag, DueText, PriorityBadge } from "./task-parts";

const TIMES = ["15", "30", "60", "120", "240"] as const;

export function NextUp() {
  const tasks = useData((s) => s.tasks);
  const weights = useData((s) => s.settings.weights);
  const blocked = useBlocked();
  const [time, setTime] = useState<(typeof TIMES)[number]>("60");
  const [energy, setEnergy] = useState<"low" | "normal" | "high">("normal");
  const [skip, setSkip] = useState(0);
  const ui = useUI.getState();
  const recs = useMemo(() => recommendNext(tasks, { availableMinutes: Number(time), weights, blocked, energy }), [tasks, weights, blocked, time, energy]);
  const r = recs.length ? recs[skip % Math.min(recs.length, 5)] : null;

  return (
    <section aria-label="What should I work on next?" className="surface pad">
      <h2 className="font-display text-[calc(1.3rem*var(--display-scale))] leading-tight">What should I work on next?</h2>
      <div className="mt-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[0.84rem] text-muted phone:w-14 phone:shrink-0">I have</span>
          <Segmented label="Time available" value={time} onChange={(t) => { setTime(t); setSkip(0); }} options={TIMES.map((t) => ({ value: t, label: formatMinutes(Number(t)) }))} className="[&_button]:px-2 phone:min-w-0 phone:flex-1" />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[0.84rem] text-muted phone:w-14 phone:shrink-0"><span className="phone:hidden">My energy is</span><span className="hidden phone:inline">Energy</span></span>
          <Segmented label="Energy" value={energy} onChange={(v) => { setEnergy(v); setSkip(0); }} options={[{ value: "low", label: "Low" }, { value: "normal", label: "Steady" }, { value: "high", label: "High" }]} className="phone:min-w-0 phone:flex-1" />
        </div>
      </div>
      {r ? (
        <div key={r.task.id} className="animate-in mt-5 border-t border-border pt-4">
          <p className="text-[1.02rem] leading-snug font-medium text-balance">{r.headline}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <CourseTag courseId={r.task.courseId} />
            <DueText task={r.task} />
            <PriorityBadge p={r.priority} />
          </div>
          <p className="mt-3 text-[0.87rem] leading-relaxed text-muted">{r.reasons.join(" ")}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button variant="primary" size="sm" icon={Play} onClick={() => { startTimer({ taskId: r.task.id }); ui.navigate("focus"); }}>Start focusing</Button>
            <Button size="sm" onClick={() => ui.openTask(r.task.id)}>Open</Button>
            {recs.length > 1 && <LinkButton onClick={() => setSkip(skip + 1)}>Something else</LinkButton>}
          </div>
        </div>
      ) : (
        <p className="mt-5 border-t border-border pt-4 text-[0.88rem] leading-relaxed text-muted">{tasks.length ? "Nothing is waiting on you. Rest counts too." : "Add a few tasks and this will weigh deadlines, importance and your time to suggest one."}</p>
      )}
    </section>
  );
}
