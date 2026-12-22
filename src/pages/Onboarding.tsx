import { useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, Plus, X } from "lucide-react";
import { Button, Field, FieldGroup, Input, RadioGroup } from "@/components/ui";
import { LogoMark, Wordmark } from "@/components/Logo";
import { ThemeCard } from "@/features/ThemeCard";
import { InstallSteps, useCanInstall } from "@/features/mobile";
import { DEVICE } from "@/lib/native";
import { Commit } from "@/features/TaskSheet";
import { COURSE_COLORS } from "@/lib/constants";
import { addSampleData } from "@/data/sample";
import { addCourse, updateSettings, useData } from "@/store/data";
import { syncDurations } from "@/store/timer";
import { toast } from "@/store/ui";
import { THEMES } from "@/theme/themes";

const STEPS = ["welcome", "name", "theme", "courses", "goal", "timer", "finish"] as const;

export function Onboarding() {
  const s = useData((x) => x.settings);
  const existing = useData((x) => x.courses);
  const [i, setI] = useState(0);
  const [name, setName] = useState(s.name);
  const [rows, setRows] = useState([{ name: "", code: "" }]);
  const [busy, setBusy] = useState(false);
  const step = STEPS[i];
  const canInstall = useCanInstall();

  const next = async () => {
    if (step === "name") await updateSettings({ name: name.trim().slice(0, 60) });
    if (step === "courses") {
      const fresh = rows.filter((r) => r.name.trim());
      for (const [k, r] of fresh.entries()) await addCourse({ name: r.name.trim(), code: r.code.trim(), color: COURSE_COLORS[(existing.length + k) % COURSE_COLORS.length] });
      setRows([{ name: "", code: "" }]);
    }
    if (step === "timer") syncDurations();
    setI(Math.min(i + 1, STEPS.length - 1));
  };
  const finish = async (sample: boolean) => {
    setBusy(true);
    try {
      if (sample) await addSampleData();
      await updateSettings({ onboarded: true });
    } catch (e) {
      console.error(e);
      setBusy(false);
      toast({ title: "Couldn't finish setup", description: "Please try again.", tone: "error" });
    }
  };

  const optional = ["name", "courses", "goal", "timer"].includes(step);
  const TITLES: Record<(typeof STEPS)[number], [string, string]> = {
    welcome: ["Your academic life, beautifully organized.", `Assignments, projects, exams, study time and notes in one calm place. Everything stays on this ${DEVICE}: no account, no cloud.`],
    name: ["What should we call you?", "Just for the greeting on your dashboard."],
    theme: ["Choose your atmosphere", "Six complete themes, each with a light and a dark side. You can change it any time."],
    courses: ["What are you taking?", "Add this semester's courses. Each one gets its own colour throughout the app."],
    goal: ["How much do you want to study each week?", "Focus sessions count toward this. Pick something you can keep."],
    timer: ["Find your focus rhythm", "Work in focused stretches with real breaks between them."],
    finish: [name.trim() ? `You're ready, ${name.trim()}.` : "You're ready.", "Start with a clean desk, or explore first with a sample design semester. You can remove the sample later in Settings, without touching your own work."],
  };

  return (
    <div className="wallpaper h-full overflow-y-auto bg-bg">
      <div className="mx-auto flex min-h-full w-full max-w-[56rem] flex-col px-8 py-9 phone:px-6 phone:pt-[calc(1.5rem+env(safe-area-inset-top))] phone:pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2.5"><LogoMark size={28} /><Wordmark className="text-[1.05rem]" /></div>
        <motion.main key={step} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }} className="my-auto py-12 phone:py-8">
          <h1 className={`font-display leading-[1.1] text-balance ${step === "welcome" ? "max-w-[16ch] text-[calc(3.4rem*var(--display-scale))] phone:text-[calc(2.6rem*var(--display-scale))]" : "text-[calc(2.3rem*var(--display-scale))] phone:text-[calc(1.9rem*var(--display-scale))]"}`}>{TITLES[step][0]}</h1>
          <p className="mt-4 max-w-[54ch] text-[1.02rem] leading-relaxed text-muted">{TITLES[step][1]}</p>
          <div className="mt-8">
            {step === "name" && <Input autoFocus aria-label="Your name" value={name} maxLength={60} placeholder="Your name" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void next()} className="h-12 max-w-sm text-[1.05rem]" />}
            {step === "theme" && <RadioGroup label="Theme" className="grid grid-cols-2 gap-4 md:grid-cols-3">{THEMES.map((t) => <ThemeCard key={t.id} theme={t} mode={t.native} selected={s.themeId === t.id} onSelect={() => void updateSettings({ themeId: t.id, mode: t.native })} />)}</RadioGroup>}
            {step === "courses" && (
              <div className="max-w-xl space-y-2.5">
                {existing.map((c) => <p key={c.id} className="flex items-center gap-2.5 text-[0.94rem]"><span className="size-2.5 rounded-full" style={{ background: c.color }} />{c.name}</p>)}
                {rows.map((r, k) => (
                  <div key={k} className="flex items-center gap-2.5">
                    <Input autoFocus={k === rows.length - 1} aria-label={`Course ${k + 1} name`} placeholder="Course name" value={r.name} onChange={(e) => setRows(rows.map((x, j) => (j === k ? { ...x, name: e.target.value } : x)))} onKeyDown={(e) => { if (e.key === "Enter" && r.name.trim()) setRows([...rows, { name: "", code: "" }]); }} />
                    <Input aria-label={`Course ${k + 1} code`} placeholder="Code" className="w-32 phone:w-24" value={r.code} onChange={(e) => setRows(rows.map((x, j) => (j === k ? { ...x, code: e.target.value } : x)))} />
                    <Button variant="ghost" aria-label="Remove row" className="px-2" disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, j) => j !== k))}><X size={16} /></Button>
                  </div>
                ))}
                <Button variant="ghost" icon={Plus} onClick={() => setRows([...rows, { name: "", code: "" }])}>Another course</Button>
              </div>
            )}
            {step === "goal" && (
              <div className="max-w-md">
                <p className="font-display text-[3.2rem] leading-none tabular">{s.weeklyGoalHours}<span className="ml-2 text-[1.2rem] text-muted">hours a week</span></p>
                <div className="mt-5"><Commit label="Weekly study goal in hours" min={1} max={40} step={1} value={s.weeklyGoalHours} onSave={(weeklyGoalHours) => void updateSettings({ weeklyGoalHours })} /></div>
                <p className="mt-1 text-[0.88rem] text-muted">About {Math.round((s.weeklyGoalHours / 7) * 10) / 10} hours a day.</p>
              </div>
            )}
            {step === "timer" && (
              <FieldGroup label="Focus and break lengths" className="max-w-2xl">
                <div className="grid gap-3 sm:grid-cols-3">
                  {[[25, 5, 15, "Classic"], [50, 10, 20, "Deep work"], [15, 3, 10, "Gentle start"]].map(([f, sh, l, label]) => {
                    const on = s.pomodoro.focus === f;
                    return (
                      <button key={label} type="button" aria-pressed={on} onClick={() => void updateSettings({ pomodoro: { ...s.pomodoro, focus: Number(f), short: Number(sh), long: Number(l) } })} className={`cursor-pointer rounded-lg border bg-card p-5 text-left transition-colors ${on ? "border-accent ring-1 ring-accent" : "border-border-strong hover:border-subtle"}`}>
                        <span className="font-display text-[1.9rem] leading-none tabular">{f}</span><span className="ml-1.5 text-muted">min</span>
                        <span className="mt-3 block font-medium">{label}</span>
                        <span className="text-[0.84rem] text-muted">{sh} min breaks, {l} min long</span>
                      </button>
                    );
                  })}
                </div>
                <Field label="Or set your own focus length" className="mt-5 max-w-44"><Input type="number" min={5} max={180} value={s.pomodoro.focus} onChange={(e) => { const n = Number(e.target.value); if (n >= 1 && n <= 180) void updateSettings({ pomodoro: { ...s.pomodoro, focus: n } }); }} /></Field>
              </FieldGroup>
            )}
            {step === "finish" && (
              <div className="flex flex-wrap gap-3">
                <Button variant="primary" size="lg" disabled={busy} onClick={() => void finish(false)}>Open my dashboard</Button>
                <Button size="lg" disabled={busy} onClick={() => void finish(true)}>{busy ? "Setting up…" : "Explore with sample data"}</Button>
              </div>
            )}
            {step === "welcome" && canInstall && (
              <section className="surface pad mb-6 max-w-md">
                <h2 className="font-display text-[1.25rem]">First, add it to your home screen</h2>
                <p className="mt-1.5 text-[0.93rem] leading-relaxed text-muted">Then it opens like any other app, full screen and offline.</p>
                <InstallSteps />
              </section>
            )}
            {step === "welcome" && <Button variant={canInstall ? "ghost" : "primary"} size="lg" className={canInstall ? "-ml-5" : ""} onClick={() => void next()}>{canInstall ? "Continue in the browser" : "Set up STUDIÉ"}<ArrowRight size={17} /></Button>}
          </div>
        </motion.main>
        <footer className="flex h-11 items-center gap-3">
          {i > 0 && <Button variant="ghost" icon={ArrowLeft} onClick={() => setI(i - 1)}>Back</Button>}
          {i > 0 && <p className="text-[0.82rem] text-subtle tabular">{i} of {STEPS.length - 1}</p>}
          <span className="flex-1" />
          {optional && <Button variant="ghost" onClick={() => setI(i + 1)}>Skip</Button>}
          {i > 0 && step !== "finish" && <Button variant="primary" onClick={() => void next()}>Continue</Button>}
        </footer>
      </div>
    </div>
  );
}
