import { useState } from "react";
import { ArchiveRestore, Trash2 } from "lucide-react";
import { Button, EmptyState, IconButton, Input, PageHeader, SectionTitle } from "@/components/ui";
import { CourseTag } from "@/features/task-parts";
import { createBackup } from "@/data/backup";
import { formatDay, fromNow } from "@/lib/utils";
import { deleteCourse, deleteExam, deleteProject, deleteTask, unarchiveTask, updateCourse, updateExam, updateProject, updateTask, useData } from "@/store/data";
import { confirmAction, useUI } from "@/store/ui";

interface Item { id: string; title: string; meta: string; courseId: string | null; open: () => void; restore: () => void; remove: () => void }

export function ArchivePage() {
  const s = useData();
  const { openTask, navigate } = useUI.getState();
  const [q, setQ] = useState("");
  const sure = async (title: string, description: string, fn: () => Promise<unknown>) => {
    if (await confirmAction({ title: `Delete “${title}” for good?`, description, confirmLabel: "Delete", tone: "danger" })) await fn();
  };
  const groups: { label: string; items: Item[] }[] = [
    { label: "Tasks", items: s.tasks.filter((t) => t.status === "archived").sort((a, b) => (b.archivedAt ?? "").localeCompare(a.archivedAt ?? "")).map((t) => ({ id: t.id, title: t.title, courseId: t.courseId, meta: t.archivedAt ? `Archived ${fromNow(t.archivedAt)}` : "", open: () => openTask(t.id), restore: () => void unarchiveTask(t.id), remove: () => void deleteTask(t.id) })) },
    { label: "Completed tasks", items: s.tasks.filter((t) => t.status === "completed").sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")).map((t) => ({ id: t.id, title: t.title, courseId: t.courseId, meta: t.completedAt ? `Finished ${fromNow(t.completedAt)}` : "", open: () => openTask(t.id), restore: () => void updateTask(t.id, { status: "in_progress" }), remove: () => void deleteTask(t.id) })) },
    { label: "Projects", items: s.projects.filter((p) => p.status === "archived").map((p) => ({ id: p.id, title: p.name, courseId: p.courseId, meta: "", open: () => navigate("projects", p.id), restore: () => void updateProject(p.id, { status: "active" }), remove: () => void sure(p.name, "Its tasks and milestones are deleted too. A backup is saved first.", async () => { await createBackup(true); await deleteProject(p.id); }) })) },
    { label: "Exams", items: s.exams.filter((e) => e.archived).map((e) => ({ id: e.id, title: e.name, courseId: e.courseId, meta: formatDay(e.date, "d MMM yyyy"), open: () => navigate("exams", e.id), restore: () => void updateExam(e.id, { archived: false }), remove: () => void sure(e.name, "Its topics are deleted too.", () => deleteExam(e.id)) })) },
    { label: "Courses", items: s.courses.filter((c) => c.archived).map((c) => ({ id: c.id, title: c.name, courseId: null, meta: c.semester, open: () => navigate("courses", c.id), restore: () => void updateCourse(c.id, { archived: false }), remove: () => void sure(c.name, "Its work is kept without a course.", () => deleteCourse(c.id)) })) },
  ];
  const text = q.trim().toLowerCase();
  const shown = groups.map((g) => ({ ...g, items: g.items.filter((i) => i.title.toLowerCase().includes(text)) })).filter((g) => g.items.length);
  const any = groups.some((g) => g.items.length);
  return (
    <div>
      <PageHeader title="Archive" description="Finished and set-aside work. Restore anything you need again." actions={any && <Input aria-label="Search the archive" placeholder="Search the archive" value={q} onChange={(e) => setQ(e.target.value)} className="w-60" />} />
      {shown.length ? shown.map((g) => (
        <section key={g.label} className="mb-9">
          <SectionTitle>{g.label}<span className="ml-2.5 font-sans text-[0.85rem] font-normal tracking-normal text-subtle tabular">{g.items.length}</span></SectionTitle>
          <div className="surface divide-y divide-border px-5">
            {g.items.map((i) => (
              <div key={i.id} className="flex items-center gap-4 py-2 phone:gap-1">
                <button type="button" onClick={i.open} className="min-w-0 flex-1 cursor-pointer truncate rounded-sm text-left text-[0.92rem] hover:underline hover:underline-offset-4">{i.title}{i.meta && <span className="hidden truncate text-[0.81rem] text-subtle phone:block">{i.meta}</span>}</button>
                <CourseTag courseId={i.courseId} className="phone:hidden" />
                <span className="w-36 phone:hidden text-right text-[0.81rem] text-subtle">{i.meta}</span>
                <Button size="sm" variant="ghost" icon={ArchiveRestore} onClick={i.restore}>Restore</Button>
                <IconButton icon={Trash2} size={15} label={`Delete ${i.title}`} onClick={i.remove} />
              </div>
            ))}
          </div>
        </section>
      )) : <EmptyState art={any ? "search" : "archive"} title={any ? "Nothing matches" : "The archive is empty"} description={any ? undefined : "Completed tasks and anything you archive will rest here, out of the way but never lost."} />}
    </div>
  );
}
