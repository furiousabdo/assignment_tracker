import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { TipProvider } from "@/components/ui";
import { Button } from "@/components/ui";
import { CommandPalette } from "@/features/Palette";
import { EventDialog } from "@/features/EventDialog";
import { QuickAdd } from "@/features/QuickAdd";
import { Celebration, ConfirmDialog, ErrorBoundary, ShortcutsDialog, Sidebar, Toasts, TopBar, useGlobalShortcuts } from "@/features/shell";
import { PhoneHeader, TabBar, useWakeLock } from "@/features/mobile";
import { TaskSheet } from "@/features/TaskSheet";
import { dailyBackup } from "@/data/backup";
import { isTauri, SAVE_FAILED, TAKEN_OVER } from "@/data/driver";
import { usePhone } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { Dashboard } from "@/pages/Dashboard";
import { Focus, FocusMode } from "@/pages/Focus";
import { Onboarding } from "@/pages/Onboarding";
import { Tasks } from "@/pages/Tasks";
import { initData, useData } from "@/store/data";
import { startClock, useClock } from "@/store/clock";
import { startReminderLoop } from "@/store/reminders";
import { restoreTimer, useTimer } from "@/store/timer";
import { toast, useUI, type Page } from "@/store/ui";
import { useApplyTheme } from "@/theme/useTheme";

// The dashboard, tasks and timer load with the app. Everything else is fetched in
// the background once it is on screen, so opening the app doesn't wait for it.
const LOADERS: (() => Promise<unknown>)[] = [];
function page<K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) {
  LOADERS.push(load);
  return lazy(() => load().then((m) => ({ default: m[name] })));
}
const CalendarPage = page(() => import("@/pages/CalendarPage"), "CalendarPage");
const Assignments = page(() => import("@/pages/Assignments"), "Assignments");
const Projects = page(() => import("@/pages/Projects"), "Projects");
const Exams = page(() => import("@/pages/Exams"), "Exams");
const Courses = page(() => import("@/pages/Courses"), "Courses");
const Notes = page(() => import("@/pages/Notes"), "Notes");
const Settings = page(() => import("@/pages/Settings"), "Settings");
const Plan = page(() => import("@/pages/Planning"), "Plan");
const Review = page(() => import("@/pages/Planning"), "Review");
const ArchivePage = page(() => import("@/pages/Archive"), "ArchivePage");
const Analytics = page(() => import("@/pages/Analytics"), "Analytics");

async function loadPages() {
  for (const load of LOADERS) {
    await new Promise((r) => ("requestIdleCallback" in window ? requestIdleCallback(r, { timeout: 1500 }) : setTimeout(r, 60)));
    await load().catch(() => undefined); // tried again when the page is opened
  }
}

const PAGES: Record<Page, React.ComponentType> = {
  dashboard: Dashboard, tasks: Tasks, assignments: Assignments, projects: Projects, exams: Exams, calendar: CalendarPage, courses: Courses,
  focus: Focus, analytics: Analytics, notes: Notes, archive: ArchivePage, settings: Settings, plan: Plan, review: Review,
};

export function App() {
  const ready = useData((s) => s.ready);
  const error = useData((s) => s.error);
  const onboarded = useData((s) => s.settings.onboarded);
  useApplyTheme();
  useGlobalShortcuts(ready && onboarded);
  useEffect(() => {
    if (!useData.getState().ready) void initData();
  }, []);
  useEffect(() => {
    if (!ready || !onboarded) return;
    dailyBackup().catch((e) => console.error("[studie] daily backup failed", e));
    const stopTimer = restoreTimer();
    const stopReminders = startReminderLoop();
    const stopClock = startClock();
    void loadPages();
    // Asks the browser not to clear the data when the device runs low on space.
    if (!isTauri()) void navigator.storage?.persist?.().catch(() => undefined);
    return () => {
      stopTimer?.();
      stopReminders();
      stopClock();
    };
  }, [ready, onboarded]);
  const [takenOver, setTakenOver] = useState(false);
  useEffect(() => {
    const failed = () => toast({ title: "Your last change isn't saved", description: "The browser couldn't store it. Free up some space, then export your data in Settings.", tone: "error", duration: 12_000 });
    const moved = () => setTakenOver(true);
    window.addEventListener(SAVE_FAILED, failed);
    window.addEventListener(TAKEN_OVER, moved);
    return () => {
      window.removeEventListener(SAVE_FAILED, failed);
      window.removeEventListener(TAKEN_OVER, moved);
    };
  }, []);

  if (takenOver) {
    return (
      <div role="alert" className="flex h-full flex-col items-center justify-center p-10 text-center">
        <h1 className="font-display text-[1.7rem]">STUDIÉ is open somewhere else</h1>
        <p className="mt-2 max-w-md text-[0.93rem] leading-relaxed text-muted">It's running in another tab or window on this device. Only one can be open at a time, so your work can't be overwritten.</p>
        <Button className="mt-5" variant="primary" onClick={() => location.reload()}>Use it here</Button>
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="flex h-full flex-col items-center justify-center p-10 text-center">
        <h1 className="font-display text-[1.7rem]">STUDIÉ couldn't open its database</h1>
        <p className="mt-2 max-w-md text-[0.93rem] leading-relaxed text-muted">Your file hasn't been changed. Close any other STUDIÉ window and try again.</p>
        <p className="mt-4 max-w-lg rounded-md bg-card-2 p-3 font-mono text-[0.8rem] break-words text-muted">{error}</p>
        <Button className="mt-5" onClick={() => void initData()}>Try again</Button>
      </div>
    );
  }
  if (!ready) return <div className="h-full bg-bg" aria-busy="true" />;
  return (
    <TipProvider delayDuration={450} skipDelayDuration={200}>
      <ErrorBoundary>{onboarded ? <Workspace /> : <Onboarding />}</ErrorBoundary>
      <ConfirmDialog />
      <Toasts />
    </TipProvider>
  );
}

function Workspace() {
  const route = useUI((s) => s.route);
  const focusMode = useUI((s) => s.focusMode);
  const main = useRef<HTMLElement>(null);
  const Current = PAGES[route.page];
  const phone = usePhone();
  useClock((s) => s.day); // a new day redraws every screen
  const focusing = useTimer((s) => s.status === "running" && s.phase === "focus");
  useWakeLock(!isTauri() && focusing && (route.page === "focus" || focusMode));
  // Notes switch inside the page; everything else is a new screen.
  const key = route.page === "notes" || route.page === "settings" ? route.page : `${route.page}/${route.id ?? ""}`;
  useEffect(() => {
    main.current?.scrollTo({ top: 0 });
  }, [key]);
  return (
    <div className={cn("flex h-full bg-bg", phone && "flex-col")}>
      {phone ? <PhoneHeader /> : <Sidebar />}
      <div className={cn("wallpaper flex min-w-0 flex-1 flex-col", phone && "min-h-0")}>
        {!phone && <TopBar />}
        <main ref={main} className="min-h-0 flex-1 overflow-y-auto">
          <div key={key} className="animate-in mx-auto w-full max-w-[84rem] px-[clamp(1.5rem,3.2vw,3.25rem)] pt-9 pb-16 phone:pt-6 phone:pr-[max(1.25rem,env(safe-area-inset-right))] phone:pb-24 phone:pl-[max(1.25rem,env(safe-area-inset-left))]">
            <ErrorBoundary resetKey={key}>
              <Suspense fallback={null}><Current /></Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>
      {phone && <TabBar />}
      <TaskSheet />
      <EventDialog />
      <QuickAdd />
      <CommandPalette />
      <ShortcutsDialog />
      <Celebration />
      {focusMode && <FocusMode />}
    </div>
  );
}
