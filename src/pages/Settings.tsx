import { useEffect, useState, type ReactNode } from "react";
import { format } from "date-fns";
import { Bell, Database, Download, HardDriveDownload, Info, Paintbrush, RotateCcw, SlidersHorizontal, Trash2, Upload, User } from "lucide-react";
import { AutoText, Button, Dot, IconButton, Input, PageHeader, RadioGroup, Segmented, Select, Switch } from "@/components/ui";
import { LogoMark, Wordmark } from "@/components/Logo";
import { applySnapshot, createBackup, deleteBackup, listBackups, parseSnapshot, restoreBackup, type BackupInfo } from "@/data/backup";
import { clearAll, dbInfo, exportSnapshot } from "@/data/repo";
import { hasSampleData, removeSampleData } from "@/data/sample";
import { Commit } from "@/features/TaskSheet";
import { InstallSteps, useCanInstall } from "@/features/mobile";
import { ThemeCard } from "@/features/ThemeCard";
import { APP_VERSION, REMINDER_CHOICES } from "@/lib/constants";
import { tasksToCsv } from "@/lib/csv";
import { ALERTS, DEVICE, notificationPermission, openJsonFile, requestNotificationPermission, saveTextFile, sendDesktopNotification, type NotifyPermission } from "@/lib/native";
import { DEFAULT_WEIGHTS } from "@/lib/priority";
import type { PriorityWeights, Settings as S } from "@/lib/types";
import { usePhone } from "@/lib/phone";
import { cn, formatClock, plural, todayKey } from "@/lib/utils";
import { isIOS, isInstalled, isWebApp } from "@/pwa";
import { deleteTag, deleteThemeConfig, reload, saveThemeConfig, updateSettings, updateTag, useData } from "@/store/data";
import { checkReminders } from "@/store/reminders";
import { confirmAction, toast, useUI } from "@/store/ui";
import { FONTS, themeById, THEMES, WALLPAPERS, wallpaperCss } from "@/theme/themes";
import { useResolvedTheme } from "@/theme/useTheme";

const TABS = [
  { id: "appearance", label: "Appearance", icon: Paintbrush },
  { id: "general", label: "General", icon: User },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "productivity", label: "Productivity", icon: SlidersHorizontal },
  { id: "data", label: "Data and storage", icon: Database },
  { id: "about", label: "About", icon: Info },
] as const;

export function Settings() {
  const route = useUI((s) => s.route);
  const navigate = useUI((s) => s.navigate);
  const tab = TABS.find((t) => t.id === route.tab)?.id ?? "appearance";
  return (
    <div>
      <PageHeader title="Settings" />
      <div className="grid grid-cols-[12rem_minmax(0,1fr)] gap-12 phone:grid-cols-[minmax(0,1fr)] phone:gap-6">
        <nav aria-label="Settings sections" className="no-bar sticky top-0 self-start phone:static phone:-mx-5 phone:flex phone:w-[calc(100%+2.5rem)] phone:gap-1 phone:overflow-x-auto phone:px-5">
          {TABS.map((t) => <button key={t.id} type="button" aria-current={tab === t.id || undefined} onClick={() => navigate("settings", null, t.id)} className={cn("flex h-9 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-left text-[0.9rem] text-muted hover:bg-hover hover:text-fg phone:h-11 phone:w-auto phone:shrink-0 phone:gap-2 phone:whitespace-nowrap", tab === t.id && "bg-card-2 font-medium text-fg")}><t.icon size={16} strokeWidth={1.7} />{t.label}</button>)}
        </nav>
        <div className="max-w-[54rem] min-w-0">
          {tab === "appearance" ? <Appearance /> : tab === "general" ? <General /> : tab === "notifications" ? <Notifications /> : tab === "productivity" ? <Productivity /> : tab === "data" ? <Data /> : <About />}
        </div>
      </div>
    </div>
  );
}

function Group({ title, children, intro }: { title: string; children: ReactNode; intro?: string }) {
  return <section className="mb-11"><h2 className="font-display text-[calc(1.25rem*var(--display-scale))]">{title}</h2>{intro && <p className="mt-1.5 max-w-[60ch] text-[0.89rem] leading-relaxed text-muted">{intro}</p>}<div className="mt-3">{children}</div></section>;
}
function Row({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-border py-3.5 last:border-0"><div className="min-w-48 flex-1"><p className="text-[0.92rem]">{label}</p>{hint && <p className="mt-0.5 text-[0.82rem] leading-relaxed text-muted">{hint}</p>}</div>{children}</div>;
}
const fail = (title: string) => (e: unknown) => void toast({ title, description: e instanceof Error ? e.message : String(e), tone: "error" });

function Appearance() {
  const s = useData((x) => x.settings);
  const configs = useData((x) => x.themeConfigs);
  const r = useResolvedTheme();
  const [name, setName] = useState("");
  const set = (p: Partial<S>) => void updateSettings(p);
  // Editing a look while a saved theme is active turns it into an unsaved variation.
  const tweak = (p: Partial<S>) => {
    const c = configs.find((x) => x.id === s.customThemeId);
    set(c ? { themeId: c.base, accent: c.overrides.accent ?? null, headingFont: c.overrides.headingFont ?? null, bodyFont: c.overrides.bodyFont ?? null, radius: c.overrides.radius ?? s.radius, wallpaper: c.overrides.wallpaper ?? s.wallpaper, customThemeId: null, ...p } : p);
  };
  const fonts = Object.entries(FONTS).map(([value, f]) => ({ value, label: f.label }));
  const save = async () => {
    const t = await saveThemeConfig({ name: name.trim() || `My ${r.theme.name}`, base: r.theme.id, mode: r.mode, overrides: { accent: s.accent, headingFont: r.headingFont, bodyFont: r.bodyFont, radius: r.radius, wallpaper: r.wallpaper } });
    await updateSettings({ customThemeId: t.id });
    setName("");
    toast({ title: "Theme saved", description: t.name, tone: "success" });
  };
  return (
    <>
      <Group title="Theme">
        <div className="mb-5"><Segmented<S["mode"]> label="Mode" value={s.mode} onChange={(mode) => set({ mode })} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "Match system" }]} /></div>
        <RadioGroup label="Themes" className="grid grid-cols-2 gap-x-5 gap-y-6 lg:grid-cols-3">
          {THEMES.map((t) => <ThemeCard key={t.id} theme={t} mode={r.mode} selected={!s.customThemeId && s.themeId === t.id} onSelect={() => set({ themeId: t.id, customThemeId: null, accent: null, headingFont: null, bodyFont: null, ...(t.id === "midnight" && s.mode === "light" ? { mode: "dark" as const } : {}) })} />)}
        </RadioGroup>
      </Group>
      {configs.length > 0 && (
        <Group title="Your themes">
          <RadioGroup label="Your themes" className="grid grid-cols-2 gap-x-5 gap-y-6 lg:grid-cols-3">
            {configs.map((c) => <div key={c.id} className="relative"><ThemeCard theme={{ ...themeById(c.base), display: c.overrides.headingFont ?? themeById(c.base).display }} mode={c.mode} accent={c.overrides.accent} name={c.name} selected={s.customThemeId === c.id} onSelect={() => set({ customThemeId: c.id, themeId: c.base, mode: s.mode === "system" ? "system" : c.mode })} /><IconButton icon={Trash2} size={14} label={`Delete ${c.name}`} className="absolute right-0 bottom-1" onClick={() => void deleteThemeConfig(c.id)} /></div>)}
          </RadioGroup>
        </Group>
      )}
      <Group title="Make it yours">
        <Row label="Accent colour" hint={s.accent ? "Custom" : `From ${r.theme.name}`}><div className="flex items-center gap-2">{s.accent && <Button size="sm" variant="ghost" onClick={() => tweak({ accent: null })}>Use theme's</Button>}<input type="color" aria-label="Accent colour" value={/^#[\da-f]{6}$/i.test(r.palette.accent) ? r.palette.accent : "#B08D4F"} onChange={(e) => tweak({ accent: e.target.value })} className="h-9 w-14 cursor-pointer rounded-md border border-border-strong bg-card p-1" /></div></Row>
        <Row label="Heading font"><Select label="Heading font" className="w-60" noneLabel={`Theme default (${FONTS[r.theme.display].label})`} value={s.customThemeId ? r.headingFont : s.headingFont} onChange={(headingFont) => tweak({ headingFont })} options={fonts} /></Row>
        <Row label="Text font"><Select label="Text font" className="w-60" noneLabel={`Theme default (${FONTS[r.theme.body].label})`} value={s.customThemeId ? r.bodyFont : s.bodyFont} onChange={(bodyFont) => tweak({ bodyFont })} options={fonts.filter((f) => FONTS[f.value].kind === "sans")} /></Row>
        <Row label="Text size"><Segmented label="Text size" value={String(s.fontScale)} onChange={(v) => set({ fontScale: Number(v) })} options={[{ value: "0.92", label: "Small" }, { value: "1", label: "Default" }, { value: "1.08", label: "Large" }, { value: "1.18", label: "Larger" }]} /></Row>
        <Row label="Density"><Segmented<S["density"]> label="Density" value={s.density} onChange={(density) => set({ density })} options={[{ value: "compact", label: "Compact" }, { value: "comfortable", label: "Comfortable" }, { value: "spacious", label: "Spacious" }]} /></Row>
        <Row label="Corners" hint={`${r.radius} px`}><div className="w-60"><Commit label="Corner radius" min={0} max={16} step={1} value={r.radius} onSave={(radius) => tweak({ radius })} /></div></Row>
        <div className="py-3.5">
          <p className="mb-3 text-[0.92rem]">Background</p>
          <RadioGroup label="Background" className="grid grid-cols-3 gap-3 sm:grid-cols-6">{WALLPAPERS.map((w) => <button key={w.id} type="button" role="radio" aria-checked={r.wallpaper === w.id} tabIndex={r.wallpaper === w.id ? 0 : -1} onClick={() => tweak({ wallpaper: w.id })} className="cursor-pointer text-left"><span className={cn("block h-16 rounded-md border border-border-strong", r.wallpaper === w.id && "border-accent ring-2 ring-accent")} style={{ background: wallpaperCss(w.id, r.palette), backgroundColor: "var(--bg)" }} /><span className="mt-1.5 block text-[0.8rem] text-muted">{w.label}</span></button>)}</RadioGroup>
        </div>
      </Group>
      <Group title="Save this look" intro="Keeps the current theme, mode, accent, fonts, corners and background together."><form className="flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); void save(); }}><Input aria-label="Theme name" placeholder={`My ${r.theme.name}`} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /><Button type="submit" variant="primary">Save theme</Button></form></Group>
    </>
  );
}

function General() {
  const s = useData((x) => x.settings);
  const tags = useData((x) => x.tags);
  const phone = usePhone();
  const canInstall = useCanInstall();
  return (
    <>
      {canInstall && <Group title="Add STUDIÉ to your home screen" intro={`It opens full screen and works offline.${isIOS() ? " The home screen app starts empty. To bring this over, export it in Data and storage, then import it there." : ""}`}><InstallSteps /></Group>}
      <Group title="You">
        <Row label="Name" hint="Used in your greeting."><AutoText aria-label="Name" className="w-60" maxLength={60} value={s.name} onSave={(name) => void updateSettings({ name: name.trim() })} /></Row>
        <Row label="Week starts on"><Segmented label="Week starts on" value={String(s.weekStartsOn)} onChange={(v) => void updateSettings({ weekStartsOn: Number(v) as 0 | 1 })} options={[{ value: "1", label: "Monday" }, { value: "0", label: "Sunday" }]} /></Row>
        <Row label="Daily quote on the dashboard"><Switch label="Daily quote" checked={s.showQuote} onChange={(showQuote) => void updateSettings({ showQuote })} /></Row>
        {!phone && <Row label="Keyboard shortcuts"><Button size="sm" onClick={() => useUI.getState().setShortcutsOpen(true)}>View</Button></Row>}
      </Group>
      <Group title="Tags">{tags.length ? tags.map((t) => <div key={t.id} className="flex items-center gap-3 border-b border-border py-2 last:border-0"><label className="relative flex size-6 cursor-pointer items-center justify-center"><Dot color={t.color} size={13} /><input type="color" aria-label={`Colour of ${t.name}`} value={t.color} onChange={(e) => void updateTag(t.id, { color: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" /></label><AutoText required aria-label="Tag name" value={t.name} maxLength={40} onSave={(name) => void updateTag(t.id, { name: name.trim() }).catch(() => undefined)} className="max-w-60 border-transparent bg-transparent" /><span className="flex-1" /><IconButton icon={Trash2} size={15} label={`Delete ${t.name}`} onClick={() => void deleteTag(t.id)} /></div>) : <p className="text-[0.89rem] text-muted">Tags you create on tasks and notes can be renamed and recoloured here.</p>}</Group>
    </>
  );
}

function Notifications() {
  const r = useData((x) => x.settings.reminders);
  const [perm, setPerm] = useState<NotifyPermission>("default");
  useEffect(() => { void notificationPermission().then(setPerm); }, []);
  const set = (p: Partial<typeof r>) => void updateSettings({ reminders: { ...r, ...p } }).then(checkReminders);
  const Offsets = ({ k, label }: { k: "taskOffsets" | "examOffsets" | "milestoneOffsets" | "focusOffsets"; label: string }) => {
    const choices = REMINDER_CHOICES.filter((c) => (k === "focusOffsets" ? c.value <= 120 : c.value >= 60));
    return <Row label={label}><div className="flex max-w-[30rem] flex-wrap justify-end gap-1.5 phone:justify-start">{choices.map((c) => { const on = r[k].includes(c.value); return <button key={c.value} type="button" aria-pressed={on} disabled={!r.enabled} onClick={() => set({ [k]: on ? r[k].filter((x) => x !== c.value) : [...r[k], c.value].sort((a, b) => b - a) })} className={cn("h-7 cursor-pointer rounded-sm border border-border-strong px-2.5 text-[0.79rem] phone:h-10 phone:px-3 phone:text-[0.87rem] text-muted transition-colors hover:text-fg disabled:opacity-40", on && "border-accent bg-accent-soft font-medium text-fg")}>{c.label.replace(" before", "")}</button>; })}</div></Row>;
  };
  const test = async () => {
    const p = perm === "granted" ? perm : await requestNotificationPermission();
    setPerm(p);
    const ok = p === "granted" && (await sendDesktopNotification("STUDIÉ", `${ALERTS} are working.`));
    if (!ok) toast({ title: `${ALERTS} aren't available`, description: "Allow notifications for STUDIÉ in your system settings. Until then, reminders appear under the bell.", tone: "error" });
  };
  return (
    <Group title="Reminders" intro={`Reminders are created on this ${DEVICE} while STUDIÉ is open. If it was closed, you get the most recent one when you come back. Finished tasks never remind you.`}>
      <Row label="Reminders"><Switch label="Reminders" checked={r.enabled} onChange={(enabled) => set({ enabled })} /></Row>
      <Row label={ALERTS} hint={perm === "granted" ? "Allowed by your system." : perm === "default" ? "Your system hasn't been asked yet." : isWebApp && isIOS() && !isInstalled() ? "On iPhone and iPad, add STUDIÉ to your home screen first." : "Blocked or unavailable. Reminders still appear under the bell."}><div className="flex items-center gap-3"><Button size="sm" onClick={() => void test()}>{perm === "granted" ? "Send a test" : "Allow"}</Button><Switch label={ALERTS} checked={r.desktop} onChange={(desktop) => set({ desktop })} /></div></Row>
      <Offsets k="taskOffsets" label="Before a deadline" /><Offsets k="examOffsets" label="Before an exam" /><Offsets k="milestoneOffsets" label="Before a milestone" /><Offsets k="focusOffsets" label="Before a study session" />
    </Group>
  );
}

const WEIGHTS: [keyof PriorityWeights, string, string][] = [
  ["urgency", "Deadline urgency", "Rises steeply in the last days; overdue counts in full."], ["importance", "Importance", "Your 1 to 5 rating."], ["workload", "Difficulty and workload", "Harder tasks with more left to do."], ["time", "Estimated time", "Longer remaining work needs an earlier start."], ["boost", "Your boost", "The extra push you give a task by hand."],
];

function Productivity() {
  const s = useData((x) => x.settings);
  const w = s.weights;
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  const navigate = useUI((x) => x.navigate);
  return (
    <>
      <Group title="Priority engine" intro="Every open task gets a score from 0 to 100. These weights decide what matters most to you. They are balanced to 100% automatically.">
        {WEIGHTS.map(([k, label, hint]) => <Row key={k} label={label} hint={hint}><div className="flex w-64 items-center gap-3"><Commit label={label} value={w[k]} max={60} onSave={(v) => { if (total - w[k] + v > 0) void updateSettings({ weights: { ...w, [k]: v } }); else toast({ title: "At least one weight has to count", tone: "error" }); }} /><span className="w-11 text-right text-[0.87rem] tabular">{Math.round((w[k] / total) * 100)}%</span></div></Row>)}
        <Button size="sm" variant="ghost" icon={RotateCcw} className="mt-2 -ml-3" onClick={() => void updateSettings({ weights: { ...DEFAULT_WEIGHTS } })}>Restore defaults</Button>
      </Group>
      <Group title="Goals and defaults">
        <Row label="Weekly study goal" hint={`${s.weeklyGoalHours} hours`}><div className="w-64"><Commit label="Weekly study goal" min={1} max={60} step={1} value={s.weeklyGoalHours} onSave={(weeklyGoalHours) => void updateSettings({ weeklyGoalHours })} /></div></Row>
        <Row label="New tasks take about" hint={`${s.defaultTaskMinutes} minutes`}><div className="w-64"><Commit label="Default estimate" min={15} max={240} step={15} value={s.defaultTaskMinutes} onSave={(defaultTaskMinutes) => void updateSettings({ defaultTaskMinutes })} /></div></Row>
        <Row label="Timer lengths and sounds"><Button size="sm" onClick={() => navigate("focus")}>Open Focus Studio</Button></Row>
      </Group>
    </>
  );
}

function Data() {
  const data = useData();
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [sample, setSample] = useState(false);
  const [busy, setBusy] = useState(false);
  const refresh = () => Promise.all([listBackups().then(setBackups), hasSampleData().then(setSample)]).catch(fail("Couldn't read your backups"));
  useEffect(() => { void refresh(); }, []);
  const run = async (title: string, fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); } catch (e) { fail(title)(e); } finally { setBusy(false); void refresh(); } };
  const stamp = todayKey();

  const exportJson = () => run("Couldn't export", async () => { if (await saveTextFile(`studie-export-${stamp}.json`, JSON.stringify(await exportSnapshot(), null, 2), "json")) toast({ title: "Data exported", tone: "success" }); });
  const exportCsv = () => run("Couldn't export", async () => { if (await saveTextFile(`studie-tasks-${stamp}.csv`, tasksToCsv(data), "csv")) toast({ title: "Tasks exported", tone: "success" }); });
  const importJson = () => run("Couldn't import this file", async () => {
    const text = await openJsonFile();
    if (!text) return;
    const snap = parseSnapshot(text);
    const n = (k: "tasks" | "courses" | "notes") => snap.data[k]?.length ?? 0;
    if (!(await confirmAction({ title: "Replace everything with this file?", description: `It holds ${plural(n("tasks"), "task")}, ${plural(n("courses"), "course")} and ${plural(n("notes"), "note")}, exported ${format(new Date(snap.exportedAt), "d MMM yyyy")}. Your current data is backed up first.`, confirmLabel: "Import and replace", tone: "danger" }))) return;
    await applySnapshot(snap);
    toast({ title: "Import complete", tone: "success" });
  });
  const restore = (b: BackupInfo) => run("Couldn't restore that backup", async () => {
    if (!(await confirmAction({ title: "Restore this backup?", description: `STUDIÉ goes back to how it was on ${format(b.createdAt, "d MMMM")} at ${formatClock(b.createdAt)}. The current state is backed up first, so you can return to it.`, confirmLabel: "Restore" }))) return;
    await restoreBackup(b.name);
    toast({ title: "Backup restored", tone: "success" });
  });
  const reset = () => run("Couldn't reset", async () => {
    if (!(await confirmAction({ title: "Erase all data?", description: `Courses, tasks, projects, exams, notes, sessions and settings are removed and STUDIÉ starts over. A final backup is kept on this ${DEVICE}.`, confirmLabel: "Erase everything", tone: "danger", requireText: "ERASE" }))) return;
    await createBackup(true);
    await clearAll();
    await reload();
    useUI.setState({ route: { page: "dashboard" }, history: [] });
  });

  return (
    <>
      <Group title="Export and import">
        <Row label="Everything, as JSON" hint={`All your data and settings. Use it to move to another ${DEVICE}.`}><Button size="sm" icon={Download} disabled={busy} onClick={() => void exportJson()}>Export</Button></Row>
        <Row label="Tasks, as a spreadsheet" hint="CSV for Excel, Numbers or Google Sheets."><Button size="sm" icon={Download} disabled={busy} onClick={() => void exportCsv()}>Export CSV</Button></Row>
        <Row label="Import an export or backup" hint="Replaces what is here now, after saving a backup."><Button size="sm" icon={Upload} disabled={busy} onClick={() => void importJson()}>Import…</Button></Row>
      </Group>
      <Group title="Backups" intro="One is made automatically each day you open STUDIÉ, and before anything that replaces your data. The latest eight automatic backups are kept.">
        <Button icon={HardDriveDownload} disabled={busy} onClick={() => void run("Couldn't make a backup", async () => { await createBackup(); toast({ title: "Backup saved", tone: "success" }); })}>Back up now</Button>
        <div className="mt-3">{backups.map((b) => <div key={b.name} className="flex items-center gap-3 border-b border-border py-1.5 text-[0.9rem] last:border-0 phone:gap-2"><span className="w-52 phone:w-auto tabular">{format(b.createdAt, "d MMM yyyy")}, {formatClock(b.createdAt)}</span><span className="flex-1 text-muted">{b.automatic ? "Automatic" : "Manual"}</span><Button size="sm" variant="ghost" disabled={busy} onClick={() => void restore(b)}>Restore</Button><IconButton icon={Trash2} size={15} label="Delete backup" onClick={() => void run("Couldn't delete that backup", async () => { if (await confirmAction({ title: "Delete this backup?", confirmLabel: "Delete", tone: "danger" })) await deleteBackup(b.name); })} /></div>)}{!backups.length && <p className="py-2 text-[0.89rem] text-muted">No backups yet.</p>}</div>
      </Group>
      <Group title="Clear data">
        {sample && <Row label="Remove the sample semester" hint="Deletes only the sample. Anything you added inside a sample project goes with it."><Button size="sm" disabled={busy} onClick={() => void run("Couldn't remove the sample", async () => { if (await confirmAction({ title: "Remove the sample semester?", description: "Your own courses, tasks and notes stay.", confirmLabel: "Remove sample" })) { await createBackup(true); await removeSampleData(); toast({ title: "Sample removed", tone: "success" }); } })}>Remove sample</Button></Row>}
        <Row label="Erase everything" hint="Starts STUDIÉ from the beginning."><Button size="sm" className="text-danger" disabled={busy} onClick={() => void reset()}>Erase…</Button></Row>
      </Group>
    </>
  );
}

function About() {
  const i = dbInfo();
  return (
    <div>
      <div className="mb-8 flex items-center gap-4"><LogoMark size={56} /><div><Wordmark className="text-[1.6rem]" /><p className="text-[0.92rem] text-muted">Your academic life, beautifully organized.</p></div></div>
      <Row label="Version"><span className="text-muted tabular">{APP_VERSION}</span></Row>
      <Row label="Database"><span className="text-muted">SQLite, schema {i.schemaVersion}</span></Row>
      <Row label="Stored in"><span className="text-muted">{i.location}</span></Row>
      <Row label="Privacy" hint="STUDIÉ has no account, no server and no tracking. It never sends your data anywhere; it only opens a web page when you click a link."><span /></Row>
      <Row label="Typefaces" hint="Playfair Display, Cormorant Garamond, Fraunces, DM Sans, Inter, Manrope and Plus Jakarta Sans, all under the SIL Open Font License."><span /></Row>
    </div>
  );
}
