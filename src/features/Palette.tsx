import { useMemo, useState, type ReactNode } from "react";
import { Command } from "cmdk";
import { BookOpen, CalendarDays, CalendarPlus, ClipboardList, FileText, FolderKanban, GraduationCap, Keyboard, Moon, NotebookPen, Palette as PaletteIcon, Plus, Search, Sunrise, Timer, type LucideIcon } from "lucide-react";
import { Dialog } from "radix-ui";
import { Dot, Kbd } from "@/components/ui";
import type { EntityType } from "@/lib/types";
import { keepOpenForWindowFrame } from "@/features/WindowFrame";
import { BackLayer } from "@/lib/back";
import { formatDay, relativeDue } from "@/lib/utils";
import { usePhone } from "@/lib/phone";
import { updateSettings, useData } from "@/store/data";
import { switchMode } from "@/theme/switchMode";
import { useResolvedTheme } from "@/theme/useTheme";
import { startTimer } from "@/store/timer";
import { routeForEntity, useUI } from "@/store/ui";
import { THEMES } from "@/theme/themes";
import { NAV } from "./shell";

interface Hit {
  key: string;
  type: EntityType;
  id: string;
  title: string;
  meta: string;
  text: string;
  color?: string;
}

const ICONS: Record<EntityType, LucideIcon> = { task: FileText, project: FolderKanban, exam: GraduationCap, course: BookOpen, note: NotebookPen };

function useHits(): Hit[] {
  const s = useData();
  return useMemo(() => {
    const course = new Map(s.courses.map((c) => [c.id, c]));
    const tagName = new Map(s.tags.map((t) => [t.id, t.name]));
    const c = (id: string | null) => course.get(id ?? "");
    const isAsg = new Set(s.assignments.map((a) => a.taskId));
    return [
      ...s.tasks.map((t): Hit => ({ key: `task-${t.id}`, type: "task", id: t.id, title: t.title, color: c(t.courseId)?.color, meta: [isAsg.has(t.id) ? "Assignment" : "Task", c(t.courseId)?.code, t.status === "completed" ? "Completed" : t.status === "archived" ? "Archived" : t.dueDate ? relativeDue(t.dueDate) : ""].filter(Boolean).join(" · "), text: `${t.title} ${t.description} ${t.notes} ${c(t.courseId)?.name ?? ""} ${s.taskTags.filter((x) => x.taskId === t.id).map((x) => tagName.get(x.tagId)).join(" ")}` })),
      ...s.projects.map((p): Hit => ({ key: `project-${p.id}`, type: "project", id: p.id, title: p.name, color: c(p.courseId)?.color, meta: "Project", text: `${p.name} ${p.description} ${p.notes}` })),
      ...s.exams.map((e): Hit => ({ key: `exam-${e.id}`, type: "exam", id: e.id, title: e.name, color: c(e.courseId)?.color, meta: `Exam · ${formatDay(e.date)}`, text: `${e.name} ${e.location} ${e.notes} ${c(e.courseId)?.name ?? ""}` })),
      ...s.courses.map((x): Hit => ({ key: `course-${x.id}`, type: "course", id: x.id, title: x.name, color: x.color, meta: `Course${x.code ? ` · ${x.code}` : ""}`, text: `${x.name} ${x.code} ${x.instructor}` })),
      ...s.notes.map((n): Hit => ({ key: `note-${n.id}`, type: "note", id: n.id, title: n.title || "Untitled note", color: c(n.courseId)?.color, meta: "Note", text: `${n.title} ${n.body} ${s.noteTags.filter((x) => x.noteId === n.id).map((x) => tagName.get(x.tagId)).join(" ")}` })),
    ];
  }, [s]);
}

/** All words must appear; title matches rank above body matches. */
export function searchHits(hits: Hit[], query: string, limit = 12) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return hits
    .map((h) => {
      const title = h.title.toLowerCase();
      const text = h.text.toLowerCase();
      if (!words.every((w) => text.includes(w))) return null;
      const score = words.reduce((n, w) => n + (title.startsWith(w) ? 4 : title.includes(w) ? 3 : 1), 0);
      return { h, score };
    })
    .filter((x) => x !== null)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.h);
}

export function CommandPalette() {
  const open = useUI((s) => s.paletteOpen);
  const setOpen = useUI((s) => s.setPaletteOpen);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay fixed inset-0 z-50 bg-black/30" />
        <Dialog.Content aria-describedby={undefined} onInteractOutside={keepOpenForWindowFrame} className="dialog fixed top-[14vh] left-1/2 z-50 w-[min(620px,92vw)] -translate-x-1/2 overflow-hidden rounded-lg border border-border-strong bg-card text-fg shadow-[0_24px_80px_-20px_rgba(0,0,0,0.45)] focus:outline-none phone:top-0 phone:left-0 phone:w-full phone:translate-x-0 phone:rounded-none phone:border-0 phone:pt-[env(safe-area-inset-top)]">
          <BackLayer />
          <Dialog.Title className="sr-only">Search and commands</Dialog.Title>
          <Inner close={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Inner({ close }: { close: () => void }) {
  const [q, setQ] = useState("");
  const [themes, setThemes] = useState(false);
  const hits = useHits();
  const recent = useData((s) => s.settings.recent);
  const settings = useData((s) => s.settings);
  const { mode } = useResolvedTheme();
  const ui = useUI.getState();
  const phone = usePhone();

  const openHit = (h: Hit) => {
    close();
    if (h.type === "task") ui.openTask(h.id);
    else {
      const r = routeForEntity(h.type, h.id);
      ui.navigate(r.page, r.id);
    }
  };
  const run = (fn: () => void) => () => {
    close();
    fn();
  };

  const commands: { label: string; icon: LucideIcon; run: () => void; words?: string }[] = [
    { label: "Create task", icon: Plus, run: run(() => ui.openQuickAdd({ kind: "task" })), words: "new add todo" },
    { label: "Create assignment", icon: FileText, run: run(() => ui.openQuickAdd({ kind: "assignment" })), words: "new add homework" },
    { label: "Create project", icon: FolderKanban, run: run(() => ui.openQuickAdd({ kind: "project" })), words: "new add" },
    { label: "Create exam", icon: GraduationCap, run: run(() => ui.openQuickAdd({ kind: "exam" })), words: "new add test" },
    { label: "Create note", icon: NotebookPen, run: run(() => ui.openQuickAdd({ kind: "note" })), words: "new add write" },
    { label: "Create calendar event", icon: CalendarPlus, run: run(() => ui.openQuickAdd({ kind: "event" })), words: "new add" },
    { label: "Create course", icon: BookOpen, run: run(() => ui.openQuickAdd({ kind: "course" })), words: "new add class" },
    { label: "Start focus session", icon: Timer, run: run(() => { startTimer(); ui.navigate("focus"); }), words: "pomodoro timer study" },
    { label: "Open calendar", icon: CalendarDays, run: run(() => ui.navigate("calendar")), words: "schedule month" },
    { label: "Plan my day", icon: Sunrise, run: run(() => ui.navigate("plan")), words: "today daily planning" },
    { label: "Weekly review", icon: ClipboardList, run: run(() => ui.navigate("review")), words: "reflect" },
    { label: "Change theme", icon: PaletteIcon, run: () => { setQ(""); setThemes(true); }, words: "appearance colour color" },
    { label: mode === "dark" ? "Switch to light mode" : "Switch to dark mode", icon: Moon, run: run(() => switchMode(mode === "dark" ? "light" : "dark", document.querySelector("[data-mode-button]"))), words: "appearance night" },
    { label: "Keyboard shortcuts", icon: Keyboard, run: run(() => ui.setShortcutsOpen(true)), words: "help keys" },
    ...NAV.filter((n) => n.page !== "calendar").map((n) => ({ label: `Go to ${n.label}`, icon: n.icon, run: run(() => ui.navigate(n.page)) })),
    { label: "Go to Settings", icon: PaletteIcon, run: run(() => ui.navigate("settings")), words: "preferences" },
  ];
  if (phone) commands.splice(commands.findIndex((c) => c.label === "Keyboard shortcuts"), 1);
  const query = q.trim().toLowerCase();
  const shownCommands = query ? commands.filter((c) => query.split(/\s+/).every((w) => `${c.label} ${c.words ?? ""}`.toLowerCase().includes(w))) : commands.slice(0, 11);
  const results = searchHits(hits, q);
  const recents = query ? [] : recent.map((r) => hits.find((h) => h.type === r.type && h.id === r.id)).filter((h) => !!h).slice(0, 5);

  return (
    <Command shouldFilter={false} loop label="Search and commands">
      <div className="flex items-center gap-3 border-b border-border px-5">
        <Search size={17} className="text-subtle" aria-hidden />
        <Command.Input autoFocus value={q} onValueChange={setQ} placeholder={themes ? "Choose a theme" : "Search everything, or type a command"} onKeyDown={(e) => { if (themes && e.key === "Backspace" && !q) setThemes(false); }} className="h-14 flex-1 bg-transparent text-[1rem] outline-none placeholder:text-subtle" />
        <span className="phone:hidden"><Kbd>Esc</Kbd></span>
        <button type="button" onClick={close} className="hidden h-11 cursor-pointer text-[0.93rem] text-accent-ink phone:block">Cancel</button>
      </div>
      <Command.List className="max-h-[52vh] overflow-y-auto overscroll-contain p-2 phone:h-[calc(var(--vvh)-3.6rem-env(safe-area-inset-top))] phone:max-h-none">
        {themes ? (
          <Group heading="Themes">
            {THEMES.filter((t) => t.name.toLowerCase().includes(query)).map((t) => (
              <Row key={t.id} value={t.id} onSelect={() => void updateSettings({ themeId: t.id, customThemeId: null, mode: settings.mode === "system" ? "system" : t.native })} icon={<Dot color={t[t.native].accent} size={12} />} title={t.name} meta={settings.themeId === t.id ? "Current" : t.tagline} />
            ))}
          </Group>
        ) : (
          <>
            {results.length > 0 && <Group heading="Results">{results.map((h) => <HitRow key={h.key} h={h} onSelect={() => openHit(h)} />)}</Group>}
            {recents.length > 0 && <Group heading="Recently viewed">{recents.map((h) => <HitRow key={h.key} h={h} onSelect={() => openHit(h)} />)}</Group>}
            {shownCommands.length > 0 && <Group heading="Commands">{shownCommands.map((c) => <Row key={c.label} value={c.label} onSelect={c.run} icon={<c.icon size={16} strokeWidth={1.7} />} title={c.label} />)}</Group>}
            {query && !results.length && !shownCommands.length && <p className="py-10 text-center text-[0.9rem] text-muted">Nothing matches “{q.trim()}”.</p>}
          </>
        )}
      </Command.List>
    </Command>
  );
}

const Group = ({ heading, children }: { heading: string; children: ReactNode }) => (
  <Command.Group heading={heading} className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-2.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[0.76rem] [&_[cmdk-group-heading]]:text-subtle">{children}</Command.Group>
);

function HitRow({ h, onSelect }: { h: Hit; onSelect: () => void }) {
  const Icon = ICONS[h.type];
  return <Row value={h.key} onSelect={onSelect} icon={<Icon size={16} strokeWidth={1.7} style={{ color: h.color }} />} title={h.title} meta={h.meta} />;
}

const Row = ({ value, onSelect, icon, title, meta }: { value: string; onSelect: () => void; icon: ReactNode; title: string; meta?: string }) => (
  <Command.Item value={value} onSelect={onSelect} className="flex h-10 phone:h-12 cursor-pointer items-center gap-3 rounded-md px-3 text-[0.92rem] data-[selected=true]:bg-hover">
    <span className="flex w-4 justify-center text-muted">{icon}</span>
    <span className="flex-1 truncate">{title}</span>
    {meta && <span className="max-w-[45%] truncate text-[0.8rem] text-subtle">{meta}</span>}
  </Command.Item>
);
