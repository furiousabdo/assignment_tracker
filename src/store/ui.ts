// Transient UI state: navigation, modals, toasts, confirmations, celebration.

import { create } from "zustand";
import type { EntityType, TaskType } from "@/lib/types";
import { uid } from "@/lib/utils";

export type Page =
  | "dashboard"
  | "tasks"
  | "assignments"
  | "projects"
  | "exams"
  | "calendar"
  | "courses"
  | "focus"
  | "analytics"
  | "notes"
  | "archive"
  | "settings"
  | "plan"
  | "review";

export interface Route {
  page: Page;
  id?: string | null;
  tab?: string | null;
}

export type QuickAddKind = "task" | "assignment" | "project" | "exam" | "note" | "event" | "course";

export interface QuickAddPreset {
  kind: QuickAddKind;
  dueDate?: string | null;
  dueTime?: string | null;
  courseId?: string | null;
  projectId?: string | null;
  type?: TaskType;
  start?: string;
  end?: string;
}

export interface Toast {
  id: string;
  title: string;
  description?: string;
  tone?: "default" | "success" | "error";
  action?: { label: string; onClick: () => void };
  duration?: number;
}

export interface ConfirmRequest {
  title: string;
  description?: string;
  confirmLabel?: string;
  tone?: "danger" | "default";
  requireText?: string;
  resolve: (ok: boolean) => void;
}

interface UIState {
  route: Route;
  history: Route[];
  navigate: (page: Page, id?: string | null, tab?: string | null) => void;
  back: () => void;

  paletteOpen: boolean;
  setPaletteOpen: (v: boolean) => void;

  quickAdd: QuickAddPreset | null;
  openQuickAdd: (p?: Partial<QuickAddPreset>) => void;
  closeQuickAdd: () => void;
  /** What the phone's floating button fills in, such as the day open in the calendar. */
  addPreset: Partial<QuickAddPreset> | null;

  openTaskId: string | null;
  openTask: (id: string | null) => void;

  openEventId: string | null;
  openEvent: (id: string | null) => void;

  notificationsOpen: boolean;
  setNotificationsOpen: (v: boolean) => void;

  shortcutsOpen: boolean;
  setShortcutsOpen: (v: boolean) => void;

  focusMode: boolean;
  setFocusMode: (v: boolean) => void;

  toasts: Toast[];
  toast: (t: Omit<Toast, "id">) => string;
  dismissToast: (id: string) => void;
  /** Keeps messages on screen while someone is reading them or reaching for a button. */
  holdToasts: (hold: boolean) => void;

  confirm: ConfirmRequest | null;
  ask: (r: Omit<ConfirmRequest, "resolve">) => Promise<boolean>;
  settleConfirm: (ok: boolean) => void;

  celebration: { id: number; message: string } | null;
  celebrate: (message: string) => void;
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();
const lifetime = (t: Omit<Toast, "id">) => t.duration ?? (t.action ? 7000 : 3800);

export const useUI = create<UIState>((set, get) => ({
  route: { page: "dashboard" },
  history: [],
  navigate: (page, id = null, tab = null) => {
    const cur = get().route;
    if (cur.page === page && cur.id === id && cur.tab === tab) return;
    set({ route: { page, id, tab }, history: [...get().history.slice(-30), cur] });
  },
  back: () => {
    const h = [...get().history];
    const prev = h.pop();
    if (prev) set({ route: prev, history: h });
  },

  paletteOpen: false,
  setPaletteOpen: (v) => set({ paletteOpen: v }),

  quickAdd: null,
  openQuickAdd: (p) => set({ quickAdd: { kind: "task", ...p } }),
  closeQuickAdd: () => set({ quickAdd: null }),
  addPreset: null,

  openTaskId: null,
  openTask: (id) => set({ openTaskId: id }),

  openEventId: null,
  openEvent: (id) => set({ openEventId: id }),

  notificationsOpen: false,
  setNotificationsOpen: (v) => set({ notificationsOpen: v }),

  shortcutsOpen: false,
  setShortcutsOpen: (v) => set({ shortcutsOpen: v }),

  focusMode: false,
  setFocusMode: (v) => set({ focusMode: v }),

  toasts: [],
  toast: (t) => {
    const id = uid();
    set({ toasts: [...get().toasts.slice(-3), { ...t, id }] });
    timers.set(id, setTimeout(() => get().dismissToast(id), lifetime(t)));
    return id;
  },
  dismissToast: (id) => {
    clearTimeout(timers.get(id));
    timers.delete(id);
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },
  holdToasts: (hold) => {
    for (const t of get().toasts) {
      clearTimeout(timers.get(t.id));
      if (!hold) timers.set(t.id, setTimeout(() => get().dismissToast(t.id), lifetime(t)));
    }
  },

  confirm: null,
  ask: (r) =>
    new Promise<boolean>((resolve) => {
      set({ confirm: { ...r, resolve } });
    }),
  settleConfirm: (ok) => {
    const c = get().confirm;
    c?.resolve(ok);
    set({ confirm: null });
  },

  celebration: null,
  celebrate: (message) => {
    const id = Date.now();
    set({ celebration: { id, message } });
    setTimeout(() => {
      if (get().celebration?.id === id) set({ celebration: null });
    }, 2600);
  },
}));

export const toast = (t: Omit<Toast, "id">) => useUI.getState().toast(t);
export const confirmAction = (r: Omit<ConfirmRequest, "resolve">) => useUI.getState().ask(r);

export function routeForEntity(type: EntityType, id: string): Route {
  switch (type) {
    case "project":
      return { page: "projects", id };
    case "exam":
      return { page: "exams", id };
    case "course":
      return { page: "courses", id };
    case "note":
      return { page: "notes", id };
    default:
      return { page: "tasks", id };
  }
}
