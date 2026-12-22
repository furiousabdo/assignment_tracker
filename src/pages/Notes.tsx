import { useEffect, useMemo, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bold, Heading2, Italic, Link2, List, ListChecks, ListOrdered, Pin, Plus, Quote, Trash2 } from "lucide-react";
import { AutoText, Button, Dot, EmptyState, IconButton, Input, PageHeader, Segmented, Select } from "@/components/ui";
import { CourseSelect, CourseTag, ProjectSelect, ResourceAdder, ResourceRow, TagPicker } from "@/features/task-parts";
import { RESOURCE_KINDS } from "@/lib/constants";
import { canAttachFiles, openExternal } from "@/lib/native";
import type { Note, ResourceKind } from "@/lib/types";
import { usePhone } from "@/lib/phone";
import { cn, fromNow, plural } from "@/lib/utils";
import { addNote, deleteNote, setNoteTags, trackRecent, updateNote, useData } from "@/store/data";
import { useCourseMap } from "@/store/selectors";
import { toast, useUI } from "@/store/ui";

export function Notes() {
  const route = useUI((s) => s.route);
  const navigate = useUI((s) => s.navigate);
  const tab = route.tab === "library" ? "library" : "notes";
  const phone = usePhone();
  return (
    <div>
      {!(phone && route.id) && <PageHeader title="Notes" actions={<><Segmented label="Section" value={tab} onChange={(t) => navigate("notes", null, t === "library" ? "library" : null)} options={[{ value: "notes", label: "Notes" }, { value: "library", label: "Resource library" }]} />{tab === "notes" && <Button variant="primary" icon={Plus} onClick={() => void addNote().then((n) => navigate("notes", n.id))}>New note</Button>}</>} />}
      {tab === "library" ? <Library /> : <NotesView id={route.id ?? null} />}
    </div>
  );
}

const plain = (s: string) => s.replace(/[#>*_`~-]|\[[ x]\]/g, "").replace(/\s+/g, " ").trim();

function NotesView({ id }: { id: string | null }) {
  const { notes, noteTags, tags } = useData();
  const courses = useCourseMap();
  const navigate = useUI((s) => s.navigate);
  const phone = usePhone();
  const [q, setQ] = useState("");
  const [course, setCourse] = useState<string | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const list = useMemo(() => {
    const text = q.trim().toLowerCase();
    return notes.filter((n) => {
      const names = noteTags.filter((t) => t.noteId === n.id).map((t) => tags.find((x) => x.id === t.tagId)?.name ?? "");
      return (!text || `${n.title} ${n.body} ${names.join(" ")}`.toLowerCase().includes(text)) && (!course || n.courseId === course) && (!tag || noteTags.some((t) => t.noteId === n.id && t.tagId === tag));
    }).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  }, [notes, noteTags, tags, q, course, tag]);
  const current = notes.find((n) => n.id === id) ?? (phone ? undefined : list[0]); // a phone shows the list first

  if (!notes.length) return <EmptyState art="notes" title="A blank page" description="Lecture notes, feedback, half-formed ideas. Write in Markdown and link each note to a course, project or assignment." action={<Button variant="primary" onClick={() => void addNote().then((n) => navigate("notes", n.id))}>Write a note</Button>} />;
  return (
    <div className="surface grid h-[max(34rem,calc(100vh-13.5rem))] grid-cols-[17.5rem_minmax(0,1fr)] overflow-hidden phone:h-auto phone:grid-cols-[minmax(0,1fr)]">
      <div className={cn("flex min-h-0 flex-col border-r border-border phone:border-r-0", current && "phone:hidden")}>
        <div className="space-y-2 p-3">
          <Input aria-label="Search notes" placeholder="Search notes" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex gap-2"><CourseSelect size="sm" noneLabel="All courses" value={course} onChange={setCourse} />{tags.length > 0 && <Select size="sm" label="Tag" noneLabel="All tags" value={tag} onChange={setTag} options={tags.map((t) => ({ value: t.id, label: t.name, color: t.color }))} />}</div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-border">
          {list.map((n) => (
            <button key={n.id} type="button" aria-current={n.id === current?.id || undefined} onClick={() => navigate("notes", n.id)} className={cn("block w-full cursor-pointer border-b border-border px-4 py-3 text-left hover:bg-hover/60", n.id === current?.id && "bg-accent-soft hover:bg-accent-soft")}>
              <span className="flex items-center gap-2 text-[0.92rem] font-medium">{courses.has(n.courseId ?? "") && <Dot size={7} color={courses.get(n.courseId!)!.color} />}<span className="flex-1 truncate">{n.title || "Untitled note"}</span>{n.pinned && <Pin size={12} className="text-accent-ink" aria-label="Pinned" />}</span>
              <span className="mt-1 line-clamp-2 text-[0.81rem] leading-snug text-muted">{plain(n.body) || "Empty"}</span>
              <span className="mt-1 block text-[0.74rem] text-subtle">{fromNow(n.updatedAt)}</span>
            </button>
          ))}
          {!list.length && <p className="p-6 text-center text-[0.87rem] text-muted">No notes match.</p>}
        </div>
      </div>
      {current && <Editor key={current.id} note={current} />}
    </div>
  );
}

function Editor({ note: n }: { note: Note }) {
  const { tasks, noteTags } = useData();
  const navigate = useUI((s) => s.navigate);
  const openTask = useUI((s) => s.openTask);
  const [mode, setMode] = useState<"write" | "read">(n.body ? "read" : "write");
  const box = useRef<HTMLDivElement>(null);
  const tagIds = noteTags.filter((t) => t.noteId === n.id).map((t) => t.tagId);
  useEffect(() => { void trackRecent("note", n.id); }, [n.id]);

  /** Applies Markdown around the selection through the native input path so undo keeps working. */
  const wrap = (before: string, after = "", line = false) => {
    const el = box.current?.querySelector("textarea");
    if (!el) return;
    el.focus();
    const { selectionStart: a, selectionEnd: b, value } = el;
    const from = line ? value.lastIndexOf("\n", a - 1) + 1 : a;
    const text = value.slice(from, b);
    const next = line ? text.split("\n").map((l, i) => before.replace("1.", `${i + 1}.`) + l).join("\n") : before + (text || "text") + after;
    el.setSelectionRange(from, b);
    document.execCommand("insertText", false, next);
  };
  const tools = [
    { icon: Heading2, label: "Heading", run: () => wrap("## ", "", true) }, { icon: Bold, label: "Bold", run: () => wrap("**", "**") }, { icon: Italic, label: "Italic", run: () => wrap("*", "*") },
    { icon: List, label: "Bulleted list", run: () => wrap("- ", "", true) }, { icon: ListOrdered, label: "Numbered list", run: () => wrap("1. ", "", true) }, { icon: ListChecks, label: "Checklist", run: () => wrap("- [ ] ", "", true) },
    { icon: Quote, label: "Quote", run: () => wrap("> ", "", true) }, { icon: Link2, label: "Link", run: () => wrap("[", "](https://)") },
  ];
  const words = n.body.trim() ? n.body.trim().split(/\s+/).length : 0;
  return (
    <article className="flex min-h-0 flex-col">
      <div className="no-bar flex h-12 shrink-0 items-center gap-0.5 border-b border-border px-4 phone:sticky phone:-top-6 phone:z-10 phone:h-14 phone:overflow-x-auto phone:rounded-t-lg phone:bg-card phone:px-2">
        <Segmented label="Mode" value={mode} onChange={setMode} options={[{ value: "write", label: "Write" }, { value: "read", label: "Read" }]} className="mr-2 phone:shrink-0" />
        {mode === "write" && tools.map((t) => <IconButton key={t.label} icon={t.icon} label={t.label} size={15} onMouseDown={(e) => e.preventDefault()} onClick={t.run} />)}
        <span className="flex-1" />
        <IconButton icon={Pin} label={n.pinned ? "Unpin" : "Pin"} active={n.pinned} onClick={() => void updateNote(n.id, { pinned: !n.pinned })} />
        <IconButton icon={Trash2} label="Delete note" onClick={() => { navigate("notes"); void deleteNote(n.id); }} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full max-w-[46rem] flex-col px-9 py-7 phone:px-5 phone:py-5">
          <AutoText aria-label="Note title" placeholder="Untitled note" autoFocus={!n.title && !n.body} value={n.title} maxLength={200} onSave={(title) => void updateNote(n.id, { title })} className="-ml-2 h-auto border-transparent bg-transparent px-2 py-1 font-display text-[1.75rem] leading-tight" />
          {mode === "write" ? (
            <div ref={box} className="flex flex-1 flex-col"><AutoText multiline aria-label="Note" placeholder="Start writing. Markdown works here." value={n.body} onSave={(body) => void updateNote(n.id, { body })} className="mt-3 -ml-2 min-h-72 flex-1 resize-none border-transparent bg-transparent px-2 text-[0.97rem] leading-[1.75] focus:border-transparent focus:ring-0" /></div>
          ) : (
            <div className="prose-studie mt-3 flex-1" onDoubleClick={() => setMode("write")}>
              {n.body ? <Markdown remarkPlugins={[remarkGfm]} components={{ a: ({ href, children }) => <a href={href} onClick={(e) => { e.preventDefault(); if (href) openExternal(href).catch((x: Error) => toast({ title: "Couldn't open that link", description: x.message, tone: "error" })); }}>{children}</a>, img: ({ alt }) => <em>[Image: {alt || "not shown"}]</em> }}>{n.body}</Markdown> : <p className="text-muted">Nothing written yet.</p>}
            </div>
          )}
        </div>
      </div>
      <footer className="grid shrink-0 grid-cols-3 gap-3 border-t border-border px-4 py-3 phone:grid-cols-1 phone:gap-2">
        <CourseSelect size="sm" value={n.courseId} onChange={(courseId) => void updateNote(n.id, { courseId })} />
        <ProjectSelect size="sm" value={n.projectId} onChange={(projectId) => void updateNote(n.id, { projectId })} />
        <Select size="sm" label="Linked task" noneLabel="No linked task" value={tasks.some((t) => t.id === n.taskId) ? n.taskId : null} onChange={(taskId) => void updateNote(n.id, { taskId })} options={tasks.filter((t) => t.status !== "archived" || t.id === n.taskId).map((t) => ({ value: t.id, label: t.title }))} />
        <div className="col-span-3 phone:col-span-1 flex items-center justify-between gap-4"><TagPicker value={tagIds} onChange={(ids) => void setNoteTags(n.id, ids)} /><span className="text-[0.77rem] whitespace-nowrap text-subtle">{n.taskId && <button type="button" className="mr-3 cursor-pointer text-accent-ink hover:underline" onClick={() => openTask(n.taskId)}>Open task</button>}{plural(words, "word")}, saved</span></div>
      </footer>
    </article>
  );
}

function Library() {
  const { resources, tasks, projects } = useData();
  const [kind, setKind] = useState<ResourceKind | null>(null);
  const [course, setCourse] = useState<string | null>(null);
  const [addKind, setAddKind] = useState<ResourceKind>("link");
  const [q, setQ] = useState("");
  const shown = resources.filter((r) => (!kind || r.kind === kind) && (!course || r.courseId === course) && `${r.title} ${r.url} ${r.filePath}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const from = (r: (typeof resources)[number]) => tasks.find((t) => t.id === r.taskId)?.title ?? projects.find((p) => p.id === r.projectId)?.name;
  return (
    <div>
      <div className="mb-8 flex items-start gap-2.5 phone:flex-col phone:items-stretch"><Select<ResourceKind> label="Kind" className="w-48 phone:w-full" value={addKind} onChange={(v) => v && setAddKind(v)} options={RESOURCE_KINDS} /><CourseSelect className="w-52 phone:w-full" value={course} onChange={setCourse} noneLabel="Any course" /><div className="flex-1"><ResourceAdder owner={{ courseId: course }} kind={addKind} /></div></div>
      {resources.length ? (
        <>
          <div className="mb-3 flex gap-2.5"><Input aria-label="Search library" placeholder="Search the library" className="max-w-xs" value={q} onChange={(e) => setQ(e.target.value)} /><Select<ResourceKind> label="Filter kind" className="w-48" noneLabel="All kinds" value={kind} onChange={setKind} options={RESOURCE_KINDS} /></div>
          <div className="surface px-5 py-1">
            {shown.map((r) => <div key={r.id} className="grid grid-cols-[minmax(0,1fr)_11rem] items-center gap-4 border-b border-border last:border-0 phone:grid-cols-[minmax(0,1fr)] phone:gap-0 phone:pb-2.5"><ResourceRow r={r} /><span className="min-w-0 text-[0.8rem] text-muted phone:pl-7"><span className="block">{RESOURCE_KINDS.find((k) => k.value === r.kind)?.label}</span>{from(r) ? <span className="block truncate text-subtle">{from(r)}</span> : <CourseTag courseId={r.courseId} />}</span></div>)}
            {!shown.length && <p className="py-8 text-center text-[0.89rem] text-muted">Nothing matches.</p>}
          </div>
        </>
      ) : <EmptyState art="books" title="Your library is empty" description={`Keep links, papers and course files within reach. ${canAttachFiles() ? "Files stay where they are on your computer; STUDIÉ only remembers the location." : "Attach files in the desktop app."}`} />}
    </div>
  );
}
