// Thin, typed repository over the SQL driver. All writes go through the
// column allow-lists in schema.ts and always use bound parameters.

import { createDriver, type SqlDriver, type SqlValue } from "./driver";
import { migrate, LATEST_SCHEMA_VERSION } from "./migrations";
import { fromRow, RESTORE_ORDER, snake, TABLES, toRow, type TableKey } from "./schema";

let driver: SqlDriver | null = null;

export async function openDatabase(custom?: SqlDriver): Promise<SqlDriver> {
  driver = custom ?? (await createDriver());
  await migrate(driver);
  return driver;
}

export function db(): SqlDriver {
  if (!driver) throw new Error("Database is not open yet.");
  return driver;
}

export function dbInfo() {
  return { kind: driver?.kind ?? "unknown", location: driver?.location ?? "", schemaVersion: LATEST_SCHEMA_VERSION };
}

export async function selectAll<T>(key: TableKey): Promise<T[]> {
  const def = TABLES[key];
  const rows = await db().select<Record<string, unknown>>(`SELECT * FROM ${def.table}`);
  return rows.map((r) => fromRow<T>(def, r));
}

export async function insert(key: TableKey, obj: object) {
  const def = TABLES[key];
  const { cols, values } = toRow(def, obj as Record<string, unknown>);
  const sql = `INSERT INTO ${def.table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`;
  await db().execute(sql, values);
}

/** Saves several rows together: either all of them are stored or none. */
export async function saveMany(rows: [TableKey, object][], mode: "INSERT" | "INSERT OR REPLACE" = "INSERT") {
  if (!rows.length) return;
  await db().batch(
    rows.map(([key, obj]) => {
      const { cols, values } = toRow(TABLES[key], obj as Record<string, unknown>);
      return { sql: `${mode} INTO ${TABLES[key].table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, params: values };
    }),
  );
}

export async function upsert(key: TableKey, obj: object) {
  const def = TABLES[key];
  const { cols, values } = toRow(def, obj as Record<string, unknown>);
  const sql = `INSERT OR REPLACE INTO ${def.table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`;
  await db().execute(sql, values);
}

export async function update(key: TableKey, id: string, patch: object) {
  const def = TABLES[key];
  const p = { ...(patch as Record<string, unknown>) };
  for (const k of def.pk) delete p[k];
  const { cols, values } = toRow(def, p);
  if (!cols.length) return;
  const sql = `UPDATE ${def.table} SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE ${snake(def.pk[0])} = ?`;
  await db().execute(sql, [...values, id]);
}

export async function remove(key: TableKey, where: Record<string, SqlValue>) {
  const def = TABLES[key];
  const clauses: string[] = [];
  const values: SqlValue[] = [];
  for (const [k, v] of Object.entries(where)) {
    if (!(k in def.cols)) throw new Error(`Unknown column ${k}`);
    clauses.push(`${snake(k)} = ?`);
    values.push(v);
  }
  if (!clauses.length) throw new Error("Refusing to delete without a condition.");
  await db().execute(`DELETE FROM ${def.table} WHERE ${clauses.join(" AND ")}`, values);
}

// ---------------------------------------------------------------------------
// Preferences (key/value JSON)
// ---------------------------------------------------------------------------

export async function getPref<T>(key: string): Promise<T | null> {
  const rows = await db().select<{ value: string }>("SELECT value FROM user_preferences WHERE key = ?", [key]);
  if (!rows.length) return null;
  try {
    return JSON.parse(rows[0].value) as T;
  } catch {
    return null;
  }
}

export async function setPref(key: string, value: unknown) {
  await db().execute(
    "INSERT INTO user_preferences (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
    [key, JSON.stringify(value), new Date().toISOString()],
  );
}

// ---------------------------------------------------------------------------
// Snapshots (export / import / backups)
// ---------------------------------------------------------------------------

export interface Snapshot {
  app: "STUDIÉ";
  format: 1;
  schemaVersion: number;
  exportedAt: string;
  preferences: Record<string, unknown>;
  data: Partial<Record<TableKey, Record<string, unknown>[]>>;
}

export async function exportSnapshot(): Promise<Snapshot> {
  const data: Snapshot["data"] = {};
  for (const key of RESTORE_ORDER) data[key] = await selectAll<Record<string, unknown>>(key);
  const prefRows = await db().select<{ key: string; value: string }>("SELECT key, value FROM user_preferences");
  const preferences: Record<string, unknown> = {};
  for (const r of prefRows) {
    try {
      preferences[r.key] = JSON.parse(r.value);
    } catch {
      /* skip malformed */
    }
  }
  return { app: "STUDIÉ", format: 1, schemaVersion: LATEST_SCHEMA_VERSION, exportedAt: new Date().toISOString(), preferences, data };
}

const MAX_ROWS_PER_TABLE = 100_000;

/** Validates an untrusted backup file. Throws a helpful error when invalid. */
export function validateSnapshot(input: unknown): Snapshot {
  if (!input || typeof input !== "object") throw new Error("This file is not a STUDIÉ backup.");
  const s = input as Partial<Snapshot>;
  if (s.app !== "STUDIÉ" || s.format !== 1) throw new Error("This file is not a STUDIÉ backup (missing app signature).");
  if (typeof s.schemaVersion !== "number" || s.schemaVersion > LATEST_SCHEMA_VERSION)
    throw new Error("This backup was made by a newer version of STUDIÉ. Please update the app first.");
  if (!s.data || typeof s.data !== "object") throw new Error("The backup has no data section.");
  for (const [key, rows] of Object.entries(s.data)) {
    if (!(key in TABLES)) throw new Error(`Unknown table “${key}” in backup.`);
    if (!Array.isArray(rows)) throw new Error(`Table “${key}” is malformed.`);
    if (rows.length > MAX_ROWS_PER_TABLE) throw new Error(`Table “${key}” is unreasonably large.`);
    for (const r of rows) if (!r || typeof r !== "object" || Array.isArray(r)) throw new Error(`A row in “${key}” is malformed.`);
  }
  if (s.preferences && typeof s.preferences !== "object") throw new Error("Preferences are malformed.");
  return s as Snapshot;
}

export async function clearAll(keepPreferences = false) {
  const stmts = [...RESTORE_ORDER].reverse().map((k) => ({ sql: `DELETE FROM ${TABLES[k].table}` }));
  if (!keepPreferences) stmts.push({ sql: "DELETE FROM user_preferences" });
  await db().batch(stmts);
}

export async function restoreSnapshot(snapshot: Snapshot) {
  const s = validateSnapshot(snapshot);
  // Clearing and restoring share one transaction, so a bad file changes nothing.
  const stmts: { sql: string; params: SqlValue[] }[] = [
    ...[...RESTORE_ORDER].reverse().map((k) => ({ sql: `DELETE FROM ${TABLES[k].table}`, params: [] })),
    { sql: "DELETE FROM user_preferences", params: [] },
  ];
  for (const key of RESTORE_ORDER) {
    const def = TABLES[key];
    for (const row of s.data[key] ?? []) {
      const { cols, values } = toRow(def, row);
      if (!cols.length) continue;
      stmts.push({ sql: `INSERT OR REPLACE INTO ${def.table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, params: values });
    }
  }
  for (const [k, v] of Object.entries(s.preferences ?? {})) {
    stmts.push({
      sql: "INSERT OR REPLACE INTO user_preferences (key, value, updated_at) VALUES (?, ?, ?)",
      params: [k, JSON.stringify(v), new Date().toISOString()],
    });
  }
  await db().batch(stmts);
}
