import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Archive, Bell, BookOpen, CalendarDays, ChartColumn, ChevronLeft, CircleCheck, CircleUser, FileText, FolderKanban, GraduationCap, House,
  ListTodo, Moon, NotebookPen, Palette, PanelLeft, Plus, Search, Settings, Sun, SunMoon, Timer, TriangleAlert, X, type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { format } from "date-fns";
import { Button, IconButton, Input, Kbd, Menu, Modal, Popover, Tip } from "@/components/ui";
import { LogoMark, Wordmark } from "@/components/Logo";
import { APP_VERSION } from "@/lib/constants";
import { ALERTS, notificationPermission, requestNotificationPermission, type NotifyPermission } from "@/lib/native";
import { cn, fromNow, modKey } from "@/lib/utils";
import { clearNotifications, markAllNotificationsRead, markNotificationRead, updateSettings, useData } from "@/store/data";
import { switchMode } from "@/theme/switchMode";
import { useClock } from "@/store/clock";
import { PHASE_LABEL, useTimer } from "@/store/timer";
import { useUI, type Page } from "@/store/ui";
import { THEMES } from "@/theme/themes";

export const NAV: { page: Page; label: string; icon: LucideIcon }[] = [
  { page: "dashboard", label: "Dashboard", icon: House },
  { page: "tasks", label: "My Tasks", icon: ListTodo },
  { page: "assignments", label: "Assignments", icon: FileText },
  { page: "projects", label: "Projects", icon: FolderKanban },
  { page: "exams", label: "Exams", icon: GraduationCap },
  { page: "calendar", label: "Calendar", icon: CalendarDays },
  { page: "courses", label: "Courses", icon: BookOpen },
  { page: "focus", label: "Focus Studio", icon: Timer },
  { page: "analytics", label: "Analytics", icon: ChartColumn },
  { page: "notes", label: "Notes", icon: NotebookPen },
  { page: "archive", label: "Archive", icon: Archive },
];

// Sidebar -----------------------------------------------------------------------

export function Sidebar() {
  const route = useUI((s) => s.route);
  const navigate = useUI((s) => s.navigate);
  const settings = useData((s) => s.settings);
  const [narrow, setNarrow] = useState(() => window.innerWidth < 1060);
  useEffect(() => {
    const fn = () => setNarrow(window.innerWidth < 1060);
    window.addEventListener("resize", fn);
    return () => window.removeEventListener("resize", fn);
  }, []);
  const collapsed = settings.sidebarCollapsed || narrow;
  const timer = useTimer();

  const item = (page: Page, label: string, Icon: LucideIcon, extra?: ReactNode) => {
    const active = route.page === page;
    const btn = (
      <button
        key={page}
        type="button"
        aria-current={active ? "page" : undefined}
        aria-label={label}
        onClick={() => navigate(page)}
        className={cn(
          "flex h-[calc(2.2rem*var(--pad))] min-h-8 w-full cursor-pointer items-center gap-3 rounded-md px-2.5 text-[0.89rem] text-muted transition-colors hover:bg-hover hover:text-fg",
          active && "bg-card font-medium text-fg shadow-[inset_0_0_0_1px_var(--border)]",
          collapsed && "justify-center px-0",
        )}
      >
        <Icon size={17} strokeWidth={active ? 2 : 1.7} className={cn("shrink-0", active && "text-accent-ink")} aria-hidden />
        {!collapsed && <span className="flex-1 truncate text-left">{label}</span>}
        {!collapsed && extra}
      </button>
    );
    return collapsed ? (
      <Tip key={page} label={label} side="right">
        {btn}
      </Tip>
    ) : (
      btn
    );
  };

  const mins = Math.ceil(timer.remainingMs / 60000);
  const modeIcon = settings.mode === "dark" ? Moon : settings.mode === "light" ? Sun : SunMoon;

  return (
    <aside aria-label="Sidebar" className={cn("flex h-full shrink-0 flex-col border-r border-border bg-sidebar transition-[width] duration-200", collapsed ? "w-[4.2rem]" : "w-[15.2rem]")}>
      <div data-tauri-drag-region="deep" className={cn("flex h-[4.2rem] items-center gap-2.5 px-4", collapsed && "justify-center px-0")}>
        <button type="button" onClick={() => navigate("dashboard")} aria-label="STUDIÉ, go to dashboard" className="flex cursor-pointer items-center gap-2.5 rounded-md">
          <LogoMark size={29} />
          {!collapsed && <Wordmark className="text-[1.12rem]" />}
        </button>
      </div>
      <nav aria-label="Main" className={cn("flex-1 space-y-0.5 overflow-y-auto pb-4", collapsed ? "px-3" : "px-3")}>
        {NAV.map((n) =>
          item(n.page, n.label, n.icon, n.page === "focus" && timer.status !== "idle" ? <span className="text-[0.76rem] text-accent-ink tabular">{mins}m</span> : undefined),
        )}
      </nav>
      <div className={cn("space-y-0.5 border-t border-border px-3 py-3")}>
        {item("settings", "Settings", Settings)}
        <div className={cn("flex", collapsed ? "flex-col items-center" : "items-center")}>
          <Menu
            align="start"
            label="Theme"
            trigger={
              <button type="button" aria-label={`${THEMES.find((t) => t.id === settings.themeId)?.name ?? ""}, choose theme`} className={cn("flex h-9 flex-1 cursor-pointer items-center gap-3 rounded-md px-2.5 text-[0.89rem] text-muted hover:bg-hover hover:text-fg", collapsed && "w-full justify-center px-0")}>
                <Palette size={17} strokeWidth={1.7} aria-hidden />
                {!collapsed && <span className="truncate">{THEMES.find((t) => t.id === settings.themeId)?.name}</span>}
              </button>
            }
            items={[
              ...THEMES.map((t) => ({
                label: t.name,
                color: t[t.native].accent,
                checked: !settings.customThemeId && settings.themeId === t.id,
                keepOpen: true,
                onSelect: () => void updateSettings({ themeId: t.id, customThemeId: null, mode: settings.mode === "system" ? "system" : t.native }),
              })),
              "separator" as const,
              { label: "Theme gallery", icon: Palette, onSelect: () => navigate("settings", null, "appearance") },
            ]}
          />
          <IconButton
            icon={modeIcon}
            tipSide="right"
            data-mode-button
            label={`Mode: ${settings.mode}. Click to change`}
            onClick={(e) => switchMode(settings.mode === "light" ? "dark" : settings.mode === "dark" ? "system" : "light", e.currentTarget)}
          />
        </div>
        <Tip label="Profile and preferences" side="right">
          <button
            type="button"
            aria-label={`${settings.name || "Your profile"} v${APP_VERSION}, profile and preferences`}
            onClick={() => navigate("settings", null, "general")}
            className={cn("flex h-9 w-full cursor-pointer items-center gap-3 rounded-md px-2.5 text-[0.89rem] text-muted hover:bg-hover hover:text-fg", collapsed && "justify-center px-0")}
          >
            <CircleUser size={17} strokeWidth={1.7} aria-hidden />
            {!collapsed && <span className="flex-1 truncate text-left">{settings.name || "Your profile"}</span>}
            {!collapsed && <span className="text-[0.72rem] text-muted tabular">v{APP_VERSION}</span>}
          </button>
        </Tip>
        {collapsed && <p className="pt-1 text-center text-[0.65rem] text-subtle tabular">v{APP_VERSION}</p>}
      </div>
    </aside>
  );
}

// Top bar -----------------------------------------------------------------------

export function TopBar() {
  const ui = useUI();
  const collapsed = useData((s) => s.settings.sidebarCollapsed);
  const timer = useTimer();
  const secs = Math.ceil(timer.remainingMs / 1000);
  useClock((s) => s.day);
  return (
    <header data-topbar data-tauri-drag-region="deep" className="flex h-[4.2rem] shrink-0 items-center gap-2 border-b border-border pr-[calc(1.25rem+var(--controls-w))] pl-5">
      <IconButton icon={PanelLeft} label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => void updateSettings({ sidebarCollapsed: !collapsed })} className="max-[1059px]:hidden" />
      <IconButton icon={ChevronLeft} label="Back" disabled={!ui.history.length} onClick={ui.back} />
      <button
        type="button"
        onClick={() => ui.setPaletteOpen(true)}
        className="ml-1 flex h-9 w-full max-w-[26rem] cursor-pointer items-center gap-2.5 rounded-md border border-border bg-card px-3 text-[0.88rem] text-subtle transition-colors hover:border-border-strong"
      >
        <Search size={15} strokeWidth={1.8} aria-hidden />
        <span className="flex-1 truncate text-left">Search or run a command</span>
        <span className="flex gap-1">
          <Kbd>{modKey}</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>
      <div className="flex-1" />
      {timer.status !== "idle" && ui.route.page !== "focus" && (
        <button type="button" onClick={() => ui.navigate("focus")} className="flex h-8 cursor-pointer items-center gap-2 rounded-md bg-accent-soft px-2.5 text-[0.82rem] font-medium whitespace-nowrap text-accent-ink tabular">
          <Timer size={14} aria-hidden />
          {PHASE_LABEL[timer.phase]} {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}
        </button>
      )}
      <time className="px-2 text-[0.88rem] whitespace-nowrap text-muted">{format(new Date(), "EEE d MMM")}</time>
      <NotificationCenter />
      <Button variant="primary" icon={Plus} onClick={() => ui.openQuickAdd()} className="ml-1">
        Quick add
      </Button>
    </header>
  );
}

// Notification center ---------------------------------------------------------------

export function NotificationCenter() {
  const open = useUI((s) => s.notificationsOpen);
  const setOpen = useUI((s) => s.setNotificationsOpen);
  const all = useData((s) => s.notifications);
  const reminders = useData((s) => s.settings.reminders);
  const [perm, setPerm] = useState<NotifyPermission>("granted");
  useEffect(() => {
    if (open) void notificationPermission().then(setPerm);
  }, [open]);
  const list = useMemo(() => all.filter((n) => n.title).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 60), [all]);
  const unread = list.filter((n) => !n.read).length;
  const ui = useUI.getState();

  const follow = (n: (typeof list)[number]) => {
    void markNotificationRead(n.id);
    setOpen(false);
    if (n.entityType === "task" && useData.getState().tasks.some((t) => t.id === n.entityId)) ui.openTask(n.entityId);
    else if (n.entityType === "exam") ui.navigate("exams", n.entityId);
    else if (n.entityType === "project") ui.navigate("projects", n.entityId);
    else if (n.entityType === "event") ui.navigate("calendar");
  };

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      className="w-[23rem] p-0"
      trigger={
        <button type="button" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-hover hover:text-fg phone:size-11 phone:[&_svg]:size-5">
          <Bell size={17} strokeWidth={1.7} aria-hidden />
          {unread > 0 && <span className="absolute top-1 right-1 phone:top-2.5 phone:right-2.5 size-2 rounded-full border-2 border-bg bg-danger box-content" />}
        </button>
      }
    >
      <div className="flex items-center justify-between px-4 pt-3.5 pb-2">
        <p className="font-display text-[1.1rem]">Notifications</p>
        {list.length > 0 && (
          <div className="flex gap-1">
            {unread > 0 && <Button size="sm" variant="ghost" onClick={() => void markAllNotificationsRead()}>Mark all read</Button>}
            <Button size="sm" variant="ghost" onClick={() => void clearNotifications()}>Clear</Button>
          </div>
        )}
      </div>
      {reminders.enabled && reminders.desktop && perm !== "granted" && (
        <div className="mx-4 mb-2 rounded-md bg-card-2 p-3 text-[0.82rem] leading-relaxed text-muted">
          {perm === "default" ? `${ALERTS} are off. Reminders still appear here.` : `Your system is blocking ${ALERTS.toLowerCase()} for STUDIÉ. Reminders still appear here, and you can allow alerts in your system settings.`}
          {perm === "default" && (
            <Button size="sm" className="mt-2" onClick={() => void requestNotificationPermission().then(setPerm)}>
              Allow {ALERTS.toLowerCase()}
            </Button>
          )}
        </div>
      )}
      <div className="max-h-[24rem] overflow-y-auto border-t border-border">
        {list.length === 0 && <p className="px-6 py-10 text-center text-[0.88rem] text-muted">Nothing needs your attention. Reminders for deadlines, exams and study sessions will show up here.</p>}
        {list.map((n) => (
          <button key={n.id} type="button" onClick={() => follow(n)} className="flex w-full cursor-pointer gap-3 border-b border-border px-4 py-3 text-left last:border-0 hover:bg-hover">
            <span className={cn("mt-[0.45rem] size-1.5 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-accent")} />
            <span className="min-w-0 flex-1">
              <span className={cn("block truncate text-[0.9rem]", !n.read && "font-medium")}>{n.title}</span>
              <span className="mt-0.5 block text-[0.8rem] text-muted">{n.body}</span>
            </span>
            <span className="text-[0.74rem] whitespace-nowrap text-subtle">{fromNow(n.createdAt)}</span>
          </button>
        ))}
      </div>
    </Popover>
  );
}

// Toasts, confirmation, celebration -----------------------------------------------------

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismissToast);
  const hold = useUI((s) => s.holdToasts);
  return (
    <div aria-live="polite" onMouseEnter={() => hold(true)} onMouseLeave={() => hold(false)} onFocus={() => hold(true)} onBlur={() => hold(false)} className="pointer-events-none fixed bottom-5 phone:bottom-[calc(4.75rem+env(safe-area-inset-bottom)+var(--kb))] left-1/2 z-[100] flex w-[min(27rem,92vw)] -translate-x-1/2 flex-col gap-2">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            role={t.tone === "error" ? "alert" : "status"}
            className="pointer-events-auto flex items-center gap-3 rounded-lg bg-fg py-2.5 pr-2 pl-4 text-bg shadow-soft"
          >
            {t.tone === "success" && <CircleCheck size={17} className="shrink-0" aria-hidden />}
            {t.tone === "error" && <TriangleAlert size={17} className="shrink-0" aria-hidden />}
            <div className="min-w-0 flex-1">
              <p className="text-[0.89rem] font-medium">{t.title}</p>
              {t.description && <p className="line-clamp-2 text-[0.81rem] opacity-75">{t.description}</p>}
            </div>
            {t.action && (
              <button
                type="button"
                className="h-8 cursor-pointer rounded-sm px-2.5 text-[0.85rem] font-semibold whitespace-nowrap underline-offset-4 hover:underline"
                onClick={() => {
                  t.action!.onClick();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="inline-flex size-7 cursor-pointer items-center justify-center rounded-sm opacity-60 hover:opacity-100">
              <X size={14} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function ConfirmDialog() {
  const c = useUI((s) => s.confirm);
  const settle = useUI((s) => s.settleConfirm);
  const [text, setText] = useState("");
  useEffect(() => setText(""), [c]);
  const ok = !c?.requireText || text.trim().toUpperCase() === c.requireText.toUpperCase();
  return (
    <Modal
      open={!!c}
      onClose={() => settle(false)}
      title={c?.title ?? "Confirm"}
      description={c?.description}
      width={440}
      footer={
        <>
          <Button variant="ghost" onClick={() => settle(false)}>Cancel</Button>
          <Button variant={c?.tone === "danger" ? "danger" : "primary"} disabled={!ok} onClick={() => settle(true)}>
            {c?.confirmLabel ?? "Confirm"}
          </Button>
        </>
      }
    >
      {c?.requireText && (
        <label className="block text-[0.86rem] text-muted">
          Type <strong className="text-fg">{c.requireText}</strong> to continue
          <Input autoFocus className="mt-2" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ok && settle(true)} />
        </label>
      )}
    </Modal>
  );
}

export function Celebration() {
  const c = useUI((s) => s.celebration);
  const pieces = useMemo(
    () => (c ? Array.from({ length: 26 }, (_, i) => ({ i, x: (Math.random() - 0.5) * 620, y: -120 - Math.random() * 240, r: Math.random() * 540 - 270, w: 5 + Math.random() * 6, h: 10 + Math.random() * 10, color: `var(--chart-${(i % 6) + 1})`, d: Math.random() * 0.12 })) : []),
    [c],
  );
  return (
    <AnimatePresence>
      {c && (
        <motion.div key={c.id} exit={{ opacity: 0 }} className="pointer-events-none fixed inset-0 z-[95] flex items-center justify-center overflow-hidden" role="status">
          {pieces.map((p) => (
            <motion.span
              key={p.i}
              className="absolute rounded-[2px] motion-reduce:hidden"
              style={{ width: p.w, height: p.h, background: p.color }}
              initial={{ x: 0, y: 0, opacity: 0, rotate: 0 }}
              animate={{ x: p.x, y: [0, p.y, p.y + 460], opacity: [0, 1, 1, 0], rotate: p.r }}
              transition={{ duration: 2.1, delay: p.d, ease: [0.15, 0.7, 0.4, 1] }}
            />
          ))}
          <motion.div initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.3 }} className="mx-5 max-w-md rounded-lg border border-border-strong bg-card px-8 py-6 text-center shadow-soft">
            <p className="font-display text-[1.4rem] leading-snug text-balance">{c.message}</p>
            <p className="mt-1.5 text-[0.9rem] text-muted">That one took real work.</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const SHORTCUTS: [string[], string][] = [
  [[modKey, "K"], "Search and commands"],
  [["N"], "Quick add"],
  [[modKey, "1–9"], "Go to a page in the sidebar"],
  [[modKey, "B"], "Collapse or expand the sidebar"],
  [[modKey, ","], "Settings"],
  [["F"], "Open Focus Studio"],
  [["Space"], "Start or pause (in Focus Studio)"],
  [["?"], "This list"],
  [["Esc"], "Close any panel"],
];

export function ShortcutsDialog() {
  const open = useUI((s) => s.shortcutsOpen);
  const set = useUI((s) => s.setShortcutsOpen);
  return (
    <Modal open={open} onClose={() => set(false)} title="Keyboard shortcuts" width={460}>
      <dl className="divide-y divide-border">
        {SHORTCUTS.map(([keys, label]) => (
          <div key={label} className="flex items-center justify-between py-2.5 text-[0.9rem]">
            <dt>{label}</dt>
            <dd className="flex gap-1">{keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}

export function useGlobalShortcuts(enabled: boolean) {
  const on = useRef(enabled);
  on.current = enabled;
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (!on.current) return;
      const ui = useUI.getState();
      const mod = e.metaKey || e.ctrlKey;
      if (mod && !e.shiftKey && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === "k") {
          e.preventDefault();
          ui.setPaletteOpen(!ui.paletteOpen);
        } else if (k === ",") {
          e.preventDefault();
          ui.navigate("settings");
        } else if (k === "b" && !(e.target as HTMLElement)?.closest?.("textarea")) {
          e.preventDefault();
          const s = useData.getState().settings;
          void updateSettings({ sidebarCollapsed: !s.sidebarCollapsed });
        } else if (/^[1-9]$/.test(k)) {
          e.preventDefault();
          ui.navigate(NAV[Number(k) - 1].page);
        }
        return;
      }
      if (mod || e.altKey) return;
      const el = e.target as HTMLElement;
      if (el.closest?.("input, textarea, select, [contenteditable], [role=dialog], [role=menu], [role=listbox]")) return;
      if (e.key === "n") {
        e.preventDefault();
        ui.openQuickAdd();
      } else if (e.key === "f") ui.navigate("focus");
      else if (e.key === "?") ui.setShortcutsOpen(true);
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, []);
}

export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error("[studie]", error);
  }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-md py-24 text-center">
        <p className="font-display text-[1.4rem]">This page ran into a problem</p>
        <p className="mt-2 text-[0.9rem] text-muted">Your data is saved. Try again, or open another page.</p>
        <p className="mt-3 rounded-md bg-card-2 p-3 font-mono text-[0.78rem] break-words text-muted">{this.state.error.message}</p>
        <Button className="mt-5" onClick={() => this.setState({ error: null })}>Try again</Button>
      </div>
    );
  }
}
