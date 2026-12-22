// Backups. On desktop they are JSON files in <app data>/backups; in the browser
// they sit next to the database in IndexedDB.

import { format } from "date-fns";
import { idbDelete, idbGet, idbKeys, idbPut, isTauri } from "./driver";
import { exportSnapshot, restoreSnapshot, validateSnapshot, type Snapshot } from "./repo";
import { reload } from "@/store/data";

export interface BackupInfo {
  name: string;
  createdAt: Date;
  automatic: boolean;
}

const DIR = "backups";
const PREFIX = "backup:";
const KEEP_AUTOMATIC = 8;
const NAME = /^(manual|auto)-(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})(\d{2})(\d{3})\.json$/;

function parseName(name: string): BackupInfo | null {
  const m = NAME.exec(name);
  if (!m) return null;
  const [y, mo, d, h, mi, s, ms] = m.slice(2).map(Number);
  return { name, automatic: m[1] === "auto", createdAt: new Date(y, mo - 1, d, h, mi, s, ms) };
}

async function fs() {
  const m = await import("@tauri-apps/plugin-fs");
  return { ...m, opts: { baseDir: m.BaseDirectory.AppData } };
}

export async function listBackups(): Promise<BackupInfo[]> {
  let names: string[] = [];
  if (isTauri()) {
    const f = await fs();
    if (await f.exists(DIR, f.opts)) names = (await f.readDir(DIR, f.opts)).map((e) => e.name);
  } else {
    names = (await idbKeys()).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length));
  }
  return names.map(parseName).filter((b) => b !== null).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function createBackup(automatic = false): Promise<string> {
  const text = JSON.stringify(await exportSnapshot());
  const name = `${automatic ? "auto" : "manual"}-${format(new Date(), "yyyy-MM-dd_HHmmssSSS")}.json`;
  if (isTauri()) {
    const f = await fs();
    await f.mkdir(DIR, { ...f.opts, recursive: true });
    await f.writeTextFile(`${DIR}/${name}`, text, f.opts);
  } else {
    await idbPut(PREFIX + name, text);
  }
  if (automatic) {
    const old = (await listBackups()).filter((b) => b.automatic).slice(KEEP_AUTOMATIC);
    for (const b of old) await deleteBackup(b.name);
  }
  return name;
}

export async function deleteBackup(name: string) {
  if (!NAME.test(name)) throw new Error("Unknown backup.");
  if (isTauri()) {
    const f = await fs();
    await f.remove(`${DIR}/${name}`, f.opts);
  } else {
    await idbDelete(PREFIX + name);
  }
}

export function parseSnapshot(text: string): Snapshot {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("This file isn't valid JSON, so it can't be a STUDIÉ backup.");
  }
  return validateSnapshot(json);
}

/** Replaces all data with a snapshot, after saving a safety backup of the current state. */
export async function applySnapshot(s: Snapshot) {
  await createBackup(true);
  await restoreSnapshot(s);
  await reload();
}

export async function restoreBackup(name: string) {
  if (!NAME.test(name)) throw new Error("Unknown backup.");
  let text: string | null;
  if (isTauri()) {
    const f = await fs();
    text = await f.readTextFile(`${DIR}/${name}`, f.opts);
  } else {
    text = await idbGet<string>(PREFIX + name);
  }
  if (!text) throw new Error("That backup could not be read.");
  await applySnapshot(parseSnapshot(text));
}

/** One automatic backup per day, taken on launch once there is something to lose. */
export async function dailyBackup() {
  const latest = (await listBackups()).find((b) => b.automatic);
  if (latest && latest.createdAt.toDateString() === new Date().toDateString()) return;
  await createBackup(true);
}
