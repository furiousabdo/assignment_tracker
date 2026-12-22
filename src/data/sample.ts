// Optional sample semester, offered during onboarding. Ids are remembered so
// the sample can be removed later without touching the user's own entries.

import { addDays, format, setHours, setMinutes, subDays } from "date-fns";
import { clamp } from "@/lib/utils";
import * as d from "@/store/data";
import * as repo from "./repo";
import type { TableKey } from "./schema";

type SampleIds = Partial<Record<TableKey, string[]>>;

const TRACKED: TableKey[] = ["events", "focusSessions", "notes", "resources", "tasks", "exams", "projects", "courses", "tags"];

export async function hasSampleData() {
  return !!(await repo.getPref<SampleIds>("sample"));
}

export async function addSampleData() {
  const ids = () => Object.fromEntries(TRACKED.map((k) => [k, (d.useData.getState()[k as "tasks"] as { id: string }[]).map((x) => x.id)])) as SampleIds;
  const before = ids();
  const now = new Date();
  const day = (n: number) => format(addDays(now, n), "yyyy-MM-dd");
  const at = (n: number, h: number, m = 0) => setMinutes(setHours(addDays(now, n), h), m).toISOString();

  const studio = await d.addCourse({ name: "Architecture Studio III", code: "ARC 301", instructor: "Prof. Lina Haddad", semester: "Current", color: "#B4835A", credits: 6, description: "Housing and the shared courtyard." });
  const history = await d.addCourse({ name: "History of Modern Art", code: "ART 210", instructor: "Dr. Marcus Bell", semester: "Current", color: "#B56576", credits: 3 });
  const typo = await d.addCourse({ name: "Typography & Layout", code: "DES 204", instructor: "Ana Ruiz", semester: "Current", color: "#7B6FA8", credits: 4 });
  const structures = await d.addCourse({ name: "Structural Systems", code: "ENG 220", instructor: "Dr. Omar Nasser", semester: "Current", color: "#5D8AA8", credits: 3 });

  const research = await d.createTag("research", "#5D8AA8");
  const print = await d.createTag("to print", "#C49A3C");

  const housing = await d.addProject({ name: "Courtyard Housing", description: "Twelve units around a shared garden. Final review with external jury.", courseId: studio.id, startDate: day(-21), dueDate: day(24), priority: "high" });
  const m1 = await d.addMilestone(housing.id, "Site analysis", day(-9));
  const m2 = await d.addMilestone(housing.id, "Concept review", day(4));
  await d.addMilestone(housing.id, "Model and drawings", day(16));
  await d.addMilestone(housing.id, "Final jury", day(24));
  const zine = await d.addProject({ name: "Type Specimen Zine", description: "A 24-page specimen for a single typeface.", courseId: typo.id, startDate: day(-6), dueDate: day(13), priority: "medium" });
  await d.addMilestone(zine.id, "Dummy layout", day(5));
  await d.addMilestone(zine.id, "Print-ready PDF", day(12));

  const plans = await d.addTask({ title: "Draw ground floor plan at 1:100", type: "assignment", courseId: studio.id, projectId: housing.id, milestoneId: m2?.id, dueDate: day(1), dueTime: "17:00", importance: 5, difficulty: 4, estimatedMinutes: 300, plannedFor: day(0) }, { subtasks: ["Fix structural grid", "Lay out unit types", "Furniture and thresholds", "Line weights and export"], assignment: { gradeWeight: 15, submissionMethod: "Studio pin-up" } });
  const essay = await d.addTask({ title: "Essay: Bauhaus and the everyday object", type: "essay", courseId: history.id, dueDate: day(3), dueTime: "23:59", importance: 4, difficulty: 4, estimatedMinutes: 420, description: "2,000 words, Chicago style." }, { subtasks: ["Collect six sources", "Outline", "First draft", "Edit and footnotes"], tagIds: research ? [research.id] : [], assignment: { gradeWeight: 25, submissionMethod: "Upload" } });
  await d.addTask({ title: "Problem set 6: trusses", type: "assignment", courseId: structures.id, dueDate: day(-1), importance: 3, difficulty: 3, estimatedMinutes: 90 }, { assignment: { gradeWeight: 5 } });
  await d.addTask({ title: "Read Frampton, chapter 4", type: "reading", courseId: history.id, dueDate: day(2), importance: 2, difficulty: 2, estimatedMinutes: 60, plannedFor: day(0) });
  const model = await d.addTask({ title: "Laser-cut 1:200 massing model", type: "assignment", courseId: studio.id, projectId: housing.id, milestoneId: m2?.id, dueDate: day(4), importance: 4, difficulty: 3, estimatedMinutes: 240 }, { tagIds: print ? [print.id] : [] });
  await d.addDependency(model.id, plans.id);
  await d.addTask({ title: "Kerning exercise", type: "assignment", courseId: typo.id, dueDate: day(6), importance: 2, difficulty: 2, estimatedMinutes: 45, recurrence: "weekly" }, { assignment: true });
  await d.addTask({ title: "Dummy layout for zine spreads", type: "assignment", courseId: typo.id, projectId: zine.id, dueDate: day(5), importance: 3, difficulty: 3, estimatedMinutes: 180 }, { subtasks: ["Grid", "Six test spreads"], tagIds: print ? [print.id] : [] });
  await d.addTask({ title: "Prepare group presentation on shell structures", type: "presentation", courseId: structures.id, dueDate: day(9), dueTime: "10:00", importance: 4, difficulty: 3, estimatedMinutes: 200 }, { assignment: { gradeWeight: 10 } });
  await d.addTask({ title: "Renew library books", type: "personal", importance: 1, difficulty: 1, estimatedMinutes: 10, dueDate: day(7) });

  const subs = d.useData.getState().subtasks;
  for (const s of subs.filter((x) => x.taskId === plans.id).slice(0, 2)) await d.updateSubtask(s.id, { done: true });
  for (const s of subs.filter((x) => x.taskId === essay.id).slice(0, 1)) await d.updateSubtask(s.id, { done: true });

  // Finished work over the past weeks, so charts have something to show.
  const finished: [string, string, string | null, number, number][] = [
    ["Site photographs and mapping", studio.id, housing.id, -17, 120],
    ["Solar study", studio.id, housing.id, -12, 150],
    ["Response paper: Cubism", history.id, null, -11, 90],
    ["Problem set 4", structures.id, null, -10, 80],
    ["Typeface shortlist", typo.id, zine.id, -5, 40],
    ["Problem set 5", structures.id, null, -4, 100],
    ["Precedent sheet", studio.id, housing.id, -3, 130],
    ["Slide test preparation", history.id, null, -2, 70],
    ["Interview the module coordinator", studio.id, null, -1, 30],
  ];
  for (const [title, courseId, projectId, offset, minutes] of finished) {
    const done = subDays(now, -offset).toISOString();
    await d.addTask({ title, courseId, projectId, type: "assignment", status: "completed", progress: 100, dueDate: day(offset), estimatedMinutes: minutes, actualMinutes: minutes, completedAt: done, createdAt: subDays(now, 5 - offset).toISOString() });
  }
  if (m1) await repo.update("milestones", m1.id, { done: true, completedAt: subDays(now, 9).toISOString() });

  const exam = await d.addExam({ name: "Modern Art midterm", courseId: history.id, date: day(12), time: "10:00", durationMinutes: 90, location: "Hall B", importance: 5 }, ["Impressionism to Cubism", "Dada and Surrealism", "The Bauhaus", "Abstract Expressionism", "Reading list essays"]);
  const topics = d.useData.getState().examTopics.filter((t) => t.examId === exam.id);
  for (const t of topics.slice(0, 2)) await d.updateExamTopic(t.id, { done: true, confidence: 2 });
  await d.addExam({ name: "Structures quiz", courseId: structures.id, date: day(6), time: "14:00", durationMinutes: 45, location: "Room 2.14", format: "multiple_choice", importance: 3 }, ["Trusses", "Moment diagrams"]);

  const pattern = [2, 3, 1, 0, 2, 4, 2, 1, 3, 2, 0, 1, 3, 2, 2, 1, 0, 3, 2, 1];
  const linked = [{ taskId: plans.id, projectId: housing.id, courseId: studio.id }, { taskId: essay.id, projectId: null, courseId: history.id }, { taskId: null, projectId: zine.id, courseId: typo.id }, { taskId: null, projectId: null, courseId: structures.id }];
  for (let i = 1; i < pattern.length; i++) {
    for (let k = 0; k < pattern[i]; k++) {
      const start = setMinutes(setHours(subDays(now, i), clamp(10 + k * 3 + (i % 3), 8, 22)), 10);
      const link = linked[(i + k) % linked.length];
      const f = { id: crypto.randomUUID(), ...link, startedAt: start.toISOString(), endedAt: new Date(start.getTime() + 25 * 60000).toISOString(), durationSeconds: 1500, completed: true };
      await repo.insert("focusSessions", f);
    }
  }

  await d.addNote({ title: "Jury feedback, week 5", courseId: studio.id, projectId: housing.id, pinned: true, body: "## What landed\n\n- The courtyard reads as the **main room** of the building\n- Clear structural rhythm\n\n## To rework\n\n1. Entry sequence feels like a corridor\n2. Test a two-storey gallery on the north side\n\n> Draw the shadow, not the wall." });
  await d.addNote({ title: "Bauhaus essay: thesis", courseId: history.id, taskId: essay.id, body: "The Bauhaus did not make objects *simple*; it made simplicity an **argument** about who objects were for.\n\n- [x] Dessau workshops\n- [ ] Marianne Brandt, tea infuser\n- [ ] Compare with Werkbund" });
  await d.addResource({ title: "MoMA collection: Bauhaus", kind: "reference", url: "https://www.moma.org/collection/", courseId: history.id });
  await d.addResource({ title: "Butterick's Practical Typography", kind: "link", url: "https://practicaltypography.com", courseId: typo.id });
  await d.addEvent({ title: "Studio", kind: "class", start: at(1, 9), end: at(1, 12), courseId: studio.id });
  await d.addEvent({ title: "Essay writing block", kind: "study", start: at(1, 15), end: at(1, 17), courseId: history.id, taskId: essay.id });
  await d.addEvent({ title: "Gallery visit with friends", kind: "personal", start: at(4, 18), end: at(4, 20) });

  await d.reload();
  const after = ids();
  const added = Object.fromEntries(TRACKED.map((k) => [k, after[k]!.filter((id) => !before[k]!.includes(id))]));
  await repo.setPref("sample", added);
}

export async function removeSampleData() {
  const ids = await repo.getPref<SampleIds>("sample");
  if (!ids) return;
  for (const k of TRACKED) for (const id of ids[k] ?? []) await repo.remove(k, { id });
  await repo.db().execute("DELETE FROM user_preferences WHERE key = ?", ["sample"]);
  await d.reload();
}
