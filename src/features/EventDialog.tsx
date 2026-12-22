import { useState } from "react";
import { format } from "date-fns";
import { Button, Field, Input, Modal, Select, Switch, Textarea } from "@/components/ui";
import { EVENT_KINDS } from "@/lib/constants";
import type { CalendarEvent, EventKind } from "@/lib/types";
import { deleteEvent, updateEvent, useData } from "@/store/data";
import { startTimer } from "@/store/timer";
import { confirmAction, useUI } from "@/store/ui";
import { CourseSelect } from "./task-parts";

export function EventDialog() {
  const id = useUI((s) => s.openEventId);
  const event = useData((s) => s.events.find((e) => e.id === id));
  return event ? <Form key={event.id} event={event} /> : null;
}

function Form({ event }: { event: CalendarEvent }) {
  const close = () => useUI.getState().openEvent(null);
  const [first] = useState({ ...event, start: format(new Date(event.start), "yyyy-MM-dd'T'HH:mm"), end: format(new Date(event.end), "yyyy-MM-dd'T'HH:mm") });
  const [e, setE] = useState(first);
  const [error, setError] = useState("");
  const leave = async () => {
    const changed = e.title !== event.title || e.notes !== event.notes || e.kind !== event.kind || e.courseId !== event.courseId || e.allDay !== event.allDay || e.start !== first.start || e.end !== first.end;
    if (changed && !(await confirmAction({ title: "Discard your changes?", description: "This event goes back to how it was.", confirmLabel: "Discard", tone: "danger" }))) return;
    close();
  };
  const save = async () => {
    const start = new Date(e.start);
    const end = new Date(e.end);
    if (!e.title.trim()) return setError("Give the event a title.");
    if (isNaN(+start) || isNaN(+end) || (e.allDay ? end < start : end <= start)) return setError("The end has to be after the start.");
    await updateEvent(event.id, { title: e.title.trim(), kind: e.kind, courseId: e.courseId, notes: e.notes, allDay: e.allDay, start: start.toISOString(), end: end.toISOString() });
    close();
  };
  return (
    <Modal open onClose={() => void leave()} title="Edit event" width={500} footer={
      <>
        <Button variant="ghost" className="mr-auto text-danger" onClick={() => { close(); void deleteEvent(event.id); }}>Delete</Button>
        {event.kind === "study" && <Button onClick={() => { startTimer({ taskId: event.taskId }); close(); useUI.getState().navigate("focus"); }}>Start focus</Button>}
        <Button variant="primary" onClick={() => void save()}>Save</Button>
      </>}>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Title" className="col-span-2"><Input autoFocus value={e.title} onChange={(x) => setE({ ...e, title: x.target.value })} onKeyDown={(x) => x.key === "Enter" && void save()} /></Field>
        <Field label="Starts" className="phone:col-span-2"><Input type="datetime-local" value={e.start} onChange={(x) => setE({ ...e, start: x.target.value })} /></Field>
        <Field label="Ends" className="phone:col-span-2"><Input type="datetime-local" value={e.end} onChange={(x) => setE({ ...e, end: x.target.value })} /></Field>
        <Field label="Kind"><Select<EventKind> label="Kind" value={e.kind} options={EVENT_KINDS} onChange={(v) => v && setE({ ...e, kind: v })} /></Field>
        <Field label="Course"><CourseSelect value={e.courseId} onChange={(courseId) => setE({ ...e, courseId })} /></Field>
        <div className="col-span-2 flex items-center justify-between text-[0.9rem]">All day<Switch label="All day" checked={e.allDay} onChange={(allDay) => setE({ ...e, allDay })} /></div>
        <Field label="Notes" className="col-span-2"><Textarea value={e.notes} onChange={(x) => setE({ ...e, notes: x.target.value })} /></Field>
      </div>
      {error && <p role="alert" className="mt-3 text-[0.84rem] text-danger">{error}</p>}
    </Modal>
  );
}
