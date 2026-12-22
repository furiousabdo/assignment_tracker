// The phone's frame: header, tab bar, quick add button and the "More" panel.
// The screens themselves are shared with the desktop layout.

import { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, Download, House, ListTodo, Menu as MenuIcon, Plus, Search, Settings, Share, SquarePlus, Timer, type LucideIcon } from "lucide-react";
import { Button, IconButton, Modal, Segmented } from "@/components/ui";
import { LogoMark, Wordmark } from "@/components/Logo";
import type { Settings as S } from "@/lib/types";
import { cn } from "@/lib/utils";
import { isInstalled, isIOS, isWebApp, promptInstall, useInstall } from "@/pwa";
import { useData } from "@/store/data";
import { switchMode } from "@/theme/switchMode";
import { PHASE_LABEL, useTimer } from "@/store/timer";
import { useUI, type Page } from "@/store/ui";
import { NAV, NotificationCenter } from "./shell";

const TABS: { page: Page; label: string; icon: LucideIcon }[] = [
  { page: "dashboard", label: "Home", icon: House },
  { page: "tasks", label: "Tasks", icon: ListTodo },
  { page: "calendar", label: "Calendar", icon: CalendarDays },
  { page: "focus", label: "Focus", icon: Timer },
];
/** Screens you reach from another one light up that tab. */
const PARENT: Partial<Record<Page, Page>> = { plan: "dashboard", review: "dashboard" };

const useClock = () => {
  const secs = useTimer((s) => Math.ceil(s.remainingMs / 1000));
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
};

export function PhoneHeader() {
  const { route, history, back, navigate, setPaletteOpen } = useUI();
  const timer = useTimer((s) => s.status);
  const phase = useTimer((s) => s.phase);
  const clock = useClock();
  const root = !route.id && TABS.some((t) => t.page === route.page);
  return (
    <header className="shrink-0 border-b border-border bg-bg pt-[env(safe-area-inset-top)]">
      <div className="flex h-14 items-center gap-1 pr-2 pl-[max(1.25rem,env(safe-area-inset-left))]">
        {!root && history.length > 0 ? (
          <button type="button" onClick={back} className="-ml-3 flex h-11 cursor-pointer items-center gap-1 rounded-md pr-3 pl-1 text-[0.95rem] text-muted">
            <ChevronLeft size={22} strokeWidth={1.7} aria-hidden />
            Back
          </button>
        ) : (
          <button type="button" onClick={() => navigate("dashboard")} aria-label="STUDIÉ, go to dashboard" className="flex h-11 cursor-pointer items-center gap-2.5">
            <LogoMark size={27} />
            <Wordmark className="text-[1.05rem]" />
          </button>
        )}
        <span className="flex-1" />
        {timer !== "idle" && route.page !== "focus" && (
          <button type="button" aria-label={`${PHASE_LABEL[phase]}, ${clock} left. Open the timer`} onClick={() => navigate("focus")} className="flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-accent-soft px-2.5 text-[0.85rem] font-medium text-accent-ink tabular">
            <Timer size={14} aria-hidden />
            {clock}
          </button>
        )}
        <IconButton icon={Search} size={20} label="Search or run a command" className="size-11" onClick={() => setPaletteOpen(true)} />
        <NotificationCenter />
      </div>
    </header>
  );
}

/** Screens with the floating button. The others have their own button in the heading. */
const QUICK_ADD: Page[] = ["dashboard", "plan", "tasks", "calendar"];

export function TabBar() {
  const route = useUI((s) => s.route);
  const navigate = useUI((s) => s.navigate);
  const openQuickAdd = useUI((s) => s.openQuickAdd);
  const [more, setMore] = useState(false);
  const running = useTimer((s) => s.status !== "idle");
  const current = PARENT[route.page] ?? route.page;
  const inMore = !TABS.some((t) => t.page === current);

  const tab = (label: string, Icon: LucideIcon, active: boolean, onClick: () => void, dot?: boolean) => (
    <button key={label} type="button" aria-current={active ? "page" : undefined} onClick={onClick} className={cn("relative flex h-15 flex-1 cursor-pointer flex-col items-center justify-center gap-1 text-[0.7rem] text-muted", active && "font-semibold text-accent-ink")}>
      <span className="relative">
        <Icon size={22} strokeWidth={active ? 2 : 1.6} aria-hidden />
        {dot && <span className="absolute -top-0.5 -right-1 size-2 rounded-full bg-accent" />}
      </span>
      {label}
    </button>
  );

  return (
    <div className="relative shrink-0">
      {QUICK_ADD.includes(route.page) && (
        <button type="button" data-quick-add aria-label="Quick add" onClick={() => openQuickAdd(useUI.getState().addPreset ?? undefined)} className="absolute right-[max(1.1rem,env(safe-area-inset-right))] bottom-[calc(100%+1rem)] z-20 flex size-14 cursor-pointer items-center justify-center rounded-full bg-accent text-accent-fg shadow-[0_6px_20px_-4px_rgba(0,0,0,0.4)] active:brightness-95">
          <Plus size={25} strokeWidth={1.9} aria-hidden />
        </button>
      )}
      <nav aria-label="Main" className="flex border-t border-border bg-sidebar px-1 pb-[env(safe-area-inset-bottom)]">
        {TABS.map((t) => tab(t.label, t.icon, current === t.page, () => navigate(t.page), t.page === "focus" && running))}
        {tab("More", MenuIcon, inMore, () => setMore(true))}
      </nav>
      <More open={more} onClose={() => setMore(false)} />
    </div>
  );
}

function More({ open, onClose }: { open: boolean; onClose: () => void }) {
  const page = useUI((s) => s.route.page);
  const navigate = useUI((s) => s.navigate);
  const mode = useData((s) => s.settings.mode);
  const rest = [...NAV.filter((n) => !TABS.some((t) => t.page === n.page)), { page: "settings" as const, label: "Settings", icon: Settings }];
  return (
    <Modal open={open} onClose={onClose} title="More">
      <div className="-mx-2 grid grid-cols-2 gap-x-2">
        {rest.map((n) => (
          <button key={n.page} type="button" aria-current={page === n.page ? "page" : undefined} onClick={() => { onClose(); navigate(n.page); }} className={cn("flex h-13 cursor-pointer items-center gap-3 rounded-md px-3 text-left text-[0.98rem] active:bg-hover", page === n.page && "bg-card-2 font-medium")}>
            <n.icon size={19} strokeWidth={1.7} className="text-accent-ink" aria-hidden />
            {n.label}
          </button>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between gap-4 border-t border-border pt-4">
        <span className="text-[0.92rem] text-muted">Mode</span>
        <Segmented<S["mode"]> label="Mode" value={mode} onChange={switchMode} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "Auto" }]} />
      </div>
    </Modal>
  );
}

// Installing --------------------------------------------------------------------------

/** True while this is the web app in a browser tab and could be on the home screen instead. */
export function useCanInstall() {
  const event = useInstall((s) => s.event);
  return isWebApp && !isInstalled() && (!!event || isIOS() || /Android/.test(navigator.userAgent));
}

/**
 * How to put STUDIÉ on the home screen. On iPhone the installed app keeps its own
 * data, apart from Safari's, so this has to come before anyone starts typing.
 */
export function InstallSteps() {
  const event = useInstall((s) => s.event);
  if (event) {
    return (
      <Button variant="primary" icon={Download} className="mt-4" onClick={() => void promptInstall()}>
        Add to home screen
      </Button>
    );
  }
  const Step = ({ n, children }: { n: number; children: React.ReactNode }) => (
    <li className="flex gap-3">
      <span className="font-semibold text-accent-ink tabular">{n}</span>
      <span>{children}</span>
    </li>
  );
  return (
    <ol className="mt-3 space-y-2 text-[0.94rem] leading-relaxed">
      {isIOS() ? (
        <>
          <Step n={1}>Tap <Share size={16} className="mx-0.5 inline -translate-y-0.5" aria-hidden /> <strong className="font-semibold">Share</strong> in the browser. It may be behind the <strong className="font-semibold">•••</strong> button.</Step>
          <Step n={2}>Choose <SquarePlus size={16} className="mx-0.5 inline -translate-y-0.5" aria-hidden /> <strong className="font-semibold">Add to Home Screen</strong>.</Step>
        </>
      ) : (
        <>
          <Step n={1}>Open the browser's <strong className="font-semibold">⋮</strong> menu.</Step>
          <Step n={2}>Choose <strong className="font-semibold">Add to home screen</strong> or <strong className="font-semibold">Install app</strong>.</Step>
        </>
      )}
      <Step n={3}>Open STUDIÉ from its new icon.</Step>
    </ol>
  );
}

/** Keeps the screen on while a focus interval runs in front of you. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let live = true;
    const hold = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then((l) => { if (live) lock = l; else void l.release(); }).catch(() => undefined); // refused on low battery
    };
    hold();
    document.addEventListener("visibilitychange", hold); // the system releases it when the app is hidden
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, [active]);
}
