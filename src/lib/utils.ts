import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  differenceInCalendarDays,
  format,
  formatDistanceToNowStrict,
  isValid,
  parse,
  parseISO,
} from "date-fns";
import type { Task } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export const nowISO = () => new Date().toISOString();
export const todayKey = (d: Date = new Date()) => format(d, "yyyy-MM-dd");

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

/** Parse a yyyy-MM-dd (+ optional HH:mm) into a local Date. */
export function parseDay(day: string | null | undefined, time?: string | null): Date | null {
  if (!day) return null;
  const d = time ? parse(`${day} ${time}`, "yyyy-MM-dd HH:mm", new Date()) : parse(day, "yyyy-MM-dd", new Date());
  return isValid(d) ? d : null;
}

/** The moment a task is due. Date-only deadlines are treated as end of day. */
export function taskDueAt(t: Pick<Task, "dueDate" | "dueTime">): Date | null {
  if (!t.dueDate) return null;
  if (t.dueTime) return parseDay(t.dueDate, t.dueTime);
  const d = parseDay(t.dueDate);
  if (!d) return null;
  d.setHours(23, 59, 0, 0);
  return d;
}

export function safeParseISO(s: string | null | undefined): Date | null {
  if (!s) return null;
  const d = parseISO(s);
  return isValid(d) ? d : null;
}

export function daysUntil(day: string | null | undefined, from = new Date()): number | null {
  const d = parseDay(day);
  if (!d) return null;
  return differenceInCalendarDays(d, from);
}

export function relativeDue(day: string | null | undefined, time?: string | null): string {
  const n = daysUntil(day);
  if (n === null) return "No deadline";
  const t = time ? ` · ${formatTime(time)}` : "";
  if (n < -1) return `${Math.abs(n)} days overdue`;
  if (n === -1) return "Yesterday";
  if (n === 0) return `Today${t}`;
  if (n === 1) return `Tomorrow${t}`;
  if (n < 7) return `${format(parseDay(day)!, "EEEE")}${t}`;
  return formatDay(day, daysFar(n) ? "d MMM yyyy" : "d MMM");
}

const daysFar = (n: number) => n > 300;

/** 12 or 24 hour time, whichever this device uses. */
const hour12 = (() => {
  try {
    return new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12 ?? false;
  } catch {
    return false;
  }
})();
export const formatClock = (d: Date) => format(d, hour12 ? "h:mm a" : "HH:mm");
export const formatHour = (d: Date) => format(d, hour12 ? "h a" : "HH:mm");

export function formatTime(time: string | null | undefined) {
  if (!time) return "";
  const d = parse(time, "HH:mm", new Date());
  return isValid(d) ? formatClock(d) : time;
}

export function formatDay(day: string | null | undefined, pattern = "EEE d MMM") {
  const d = parseDay(day);
  return d ? format(d, pattern) : "—";
}

export function fromNow(iso: string) {
  const d = safeParseISO(iso);
  return d ? formatDistanceToNowStrict(d, { addSuffix: true }) : "";
}

export function formatMinutes(min: number): string {
  if (!min || min <= 0) return "0m";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

export function formatHours(seconds: number, digits = 1) {
  return (seconds / 3600).toFixed(digits).replace(/\.0$/, "");
}

export function plural(n: number, one: string, many = one + "s") {
  return `${n} ${n === 1 ? one : many}`;
}

export function listJoin(parts: string[]) {
  if (parts.length <= 1) return parts.join("");
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
}

export function isValidUrl(s: string) {
  try {
    const u = new URL(s);
    return ["http:", "https:", "mailto:"].includes(u.protocol);
  } catch {
    return false;
  }
}

/** Normalises a user typed link: adds https:// when missing. Returns null when invalid. */
export function normaliseUrl(s: string): string | null {
  const v = s.trim();
  if (!v) return null;
  if (isValidUrl(v)) return v;
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(v) && isValidUrl("https://" + v)) return "https://" + v;
  return null;
}

/** Light validation for stored local file references. */
export function isSafeFilePath(p: string) {
  if (!p || p.length > 1024) return false;
  if (p.includes("\0")) return false;
  const absUnix = p.startsWith("/");
  const absWin = /^[a-zA-Z]:[\\/]/.test(p);
  if (!absUnix && !absWin) return false;
  return !p.split(/[\\/]/).includes("..");
}

export function fileNameOf(p: string) {
  return p.split(/[\\/]/).pop() || p;
}

export function hashString(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function downloadText(filename: string, text: string, mime = "application/json") {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const modKey = isMac ? "⌘" : "Ctrl";
