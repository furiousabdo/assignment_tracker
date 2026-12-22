import { useMemo, useRef } from "react";
import { addDays, addMonths, differenceInCalendarDays, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek } from "date-fns";
import { Check } from "lucide-react";
import { cn, formatClock, todayKey } from "@/lib/utils";

export interface PhoneItem {
  id: string;
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  color: string;
  done: boolean;
  meta: string;
}

/** Every day something covers. An event that runs past midnight belongs to each of them. */
export function daysOf(i: { start: Date; end: Date; allDay: boolean }): string[] {
  // An end at exactly midnight belongs to the day before.
  const last = i.end > i.start ? new Date(i.end.getTime() - 1) : i.start;
  const n = Math.min(366, differenceInCalendarDays(last, i.start));
  return Array.from({ length: n + 1 }, (_, k) => todayKey(addDays(i.start, k)));
}

/** The day to select when moving to another month: today if it's in there, else the 1st. */
export const landOn = (month: Date) => (isSameMonth(month, new Date()) ? new Date() : startOfMonth(month));

/** A month you can read on a phone: dots in the grid, and the chosen day's plans in full below. */
export function PhoneMonth<T extends PhoneItem>({ items, date, setDate, weekStartsOn, onOpen }: { items: T[]; date: Date; setDate: (d: Date) => void; weekStartsOn: 0 | 1; onOpen: (i: T) => void }) {
  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(date), { weekStartsOn }), end: endOfWeek(endOfMonth(date), { weekStartsOn }) });
  const byDay = useMemo(() => {
    const m = new Map<string, T[]>();
    for (const i of items) for (const k of daysOf(i)) m.set(k, [...(m.get(k) ?? []), i]);
    return m;
  }, [items]);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const today = todayKey();
  const chosen = todayKey(date);
  const list = (byDay.get(chosen) ?? []).sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime());

  return (
    <>
      <div
        className="grid touch-pan-y grid-cols-7 text-center"
        onTouchStart={(e) => (touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null)}
        onTouchEnd={(e) => {
          const from = touch.current;
          touch.current = null;
          if (!from) return;
          const dx = e.changedTouches[0].clientX - from.x;
          const dy = e.changedTouches[0].clientY - from.y;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) setDate(landOn(addMonths(startOfMonth(date), dx < 0 ? 1 : -1)));
        }}
      >
        {days.slice(0, 7).map((d) => <span key={d.getDay()} aria-hidden className="pb-1.5 text-[0.75rem] text-subtle">{format(d, "EEEEE")}</span>)}
        {days.map((d) => {
          const k = todayKey(d);
          const on = byDay.get(k) ?? [];
          return (
            <button key={k} type="button" aria-pressed={k === chosen} aria-label={`${format(d, "EEEE d MMMM")}, ${on.length ? `${on.length} planned` : "nothing planned"}`} onClick={() => setDate(d)} className={cn("flex h-13 cursor-pointer flex-col items-center gap-1 pt-1", !isSameMonth(d, date) && "opacity-55")}>
              <span className={cn("flex size-8 items-center justify-center rounded-full text-[0.95rem] tabular", k === today && "font-semibold text-accent-ink", k === chosen && "bg-accent font-semibold text-accent-fg")}>{format(d, "d")}</span>
              <span className="flex h-1.5 gap-[3px]">
                {on.slice(0, 3).map((i) => <span key={i.id} className={cn("size-1.5 rounded-full", i.done && "opacity-35")} style={{ background: i.color }} />)}
              </span>
            </button>
          );
        })}
      </div>

      <section className="mt-4 border-t border-border pt-4">
        <h3 className="mb-2.5 font-display text-[calc(1.2rem*var(--display-scale))]">{chosen === today ? "Today" : format(date, "EEEE, d MMMM")}</h3>
        {list.length ? (
          <ul className="surface divide-y divide-border px-4">
            {list.map((i) => (
              <li key={i.id}>
                <button type="button" onClick={() => onOpen(i)} className="flex w-full cursor-pointer items-center gap-3 py-3 text-left">
                  <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: i.color }} />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-[0.97rem] font-medium", i.done && "text-subtle line-through")}>{i.title}</span>
                    <span className="block truncate text-[0.84rem] text-muted">{i.meta}{!i.allDay && `, ${formatClock(i.start)}`}</span>
                  </span>
                  {i.done && <Check size={15} className="shrink-0 text-subtle" aria-label="Done" />}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[0.92rem] text-muted">Nothing planned.</p>
        )}
      </section>
    </>
  );
}
