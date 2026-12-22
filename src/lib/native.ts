// Bridge to native desktop features. Each helper has an honest browser
// fallback so the web preview stays usable; nothing here pretends to succeed.

import { isTauri } from "@/data/driver";
import { downloadText, isSafeFilePath, isValidUrl } from "./utils";

/** What the interface calls the thing it is running on. */
export const DEVICE = isTauri() ? "computer" : "device";
export const ALERTS = isTauri() ? "Desktop alerts" : "Alerts";

// Notifications ---------------------------------------------------------------

export type NotifyPermission = "granted" | "denied" | "default" | "unsupported";

export async function notificationPermission(): Promise<NotifyPermission> {
  try {
    if (isTauri()) {
      const n = await import("@tauri-apps/plugin-notification");
      return (await n.isPermissionGranted()) ? "granted" : "default";
    }
  } catch {
    return "unsupported";
  }
  return "Notification" in window ? Notification.permission : "unsupported";
}

export async function requestNotificationPermission(): Promise<NotifyPermission> {
  try {
    if (isTauri()) {
      const n = await import("@tauri-apps/plugin-notification");
      return await n.requestPermission();
    }
    if ("Notification" in window) return await Notification.requestPermission();
  } catch {
    /* fall through */
  }
  return "unsupported";
}

/** Sends a desktop notification. Returns false when the system did not allow it. */
export async function sendDesktopNotification(title: string, body: string): Promise<boolean> {
  if ((await notificationPermission()) !== "granted") return false;
  try {
    if (isTauri()) {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("notify", { title, body });
    } else {
      // Phones only accept notifications that come from the service worker.
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.showNotification(title, { body, icon: "icons/icon-192.png" });
      else new Notification(title, { body });
    }
    return true;
  } catch {
    return false;
  }
}

// Files -----------------------------------------------------------------------

/** Lets the user choose where to save. Returns false when cancelled. */
export async function saveTextFile(defaultName: string, text: string, ext: "json" | "csv"): Promise<boolean> {
  if (!isTauri()) {
    downloadText(defaultName, text, ext === "csv" ? "text/csv" : "application/json");
    return true;
  }
  const [{ save }, { writeTextFile }] = await Promise.all([import("@tauri-apps/plugin-dialog"), import("@tauri-apps/plugin-fs")]);
  const path = await save({ defaultPath: defaultName, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
  if (!path) return false;
  await writeTextFile(path, text);
  return true;
}

const MAX_IMPORT_BYTES = 100 * 1024 * 1024;

export async function openJsonFile(): Promise<string | null> {
  if (isTauri()) {
    const [{ open }, { readTextFile }] = await Promise.all([import("@tauri-apps/plugin-dialog"), import("@tauri-apps/plugin-fs")]);
    const path = await open({ multiple: false, directory: false, filters: [{ name: "STUDIÉ backup", extensions: ["json"] }] });
    if (!path) return null;
    const text = await readTextFile(path);
    if (text.length > MAX_IMPORT_BYTES) throw new Error("This file is too large to be a STUDIÉ backup.");
    return text;
  }
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.oncancel = () => resolve(null);
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      if (f.size > MAX_IMPORT_BYTES) return reject(new Error("This file is too large to be a STUDIÉ backup."));
      f.text().then(resolve, reject);
    };
    input.click();
  });
}

export const canAttachFiles = () => isTauri();

/** Picks a file to reference. Only the path is stored; the file stays where it is. */
export async function pickFilePath(): Promise<string | null> {
  if (!isTauri()) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const path = await open({ multiple: false, directory: false, title: "Attach a file" });
  return typeof path === "string" && isSafeFilePath(path) ? path : null;
}

export type FileState = "present" | "missing" | "unknown";

export async function fileState(path: string): Promise<FileState> {
  if (!isTauri() || !isSafeFilePath(path)) return "unknown";
  try {
    const { exists } = await import("@tauri-apps/plugin-fs");
    return (await exists(path)) ? "present" : "missing";
  } catch {
    return "unknown"; // outside the folders STUDIÉ may look at
  }
}

export async function openExternal(url: string) {
  if (!isValidUrl(url)) throw new Error("That link isn't a valid web address.");
  if (isTauri()) {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

export async function openFile(path: string) {
  if (!isTauri()) throw new Error("Files can only be opened from the desktop app.");
  if (!isSafeFilePath(path)) throw new Error("That file path isn't valid.");
  if ((await fileState(path)) === "missing") throw new Error("The file was moved or deleted. Locate it again to fix the reference.");
  const { openPath } = await import("@tauri-apps/plugin-opener");
  await openPath(path);
}

// Window ------------------------------------------------------------------------

export async function setFullscreen(on: boolean) {
  try {
    if (isTauri()) {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().setFullscreen(on);
    } else if (on) {
      await document.documentElement.requestFullscreen?.();
    } else if (document.fullscreenElement) {
      await document.exitFullscreen();
    }
  } catch {
    /* The in-app overlay still works without OS fullscreen. */
  }
}
