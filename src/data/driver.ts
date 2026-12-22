// Database drivers.
//
// • Desktop (Tauri): native SQLite through tauri-plugin-sql. The database file
//   lives in the per-user app config directory and survives restarts/updates.
// • Browser (the phone web app, and `npm run dev`): the same SQLite engine
//   compiled to WebAssembly (sql.js), persisted to IndexedDB.
//
// Both drivers execute the exact same SQL, so there is one schema, one set of
// migrations and no mock data layer.

export type SqlValue = string | number | null;

export interface SqlDriver {
  kind: "tauri" | "browser" | "memory";
  execute(sql: string, params?: SqlValue[]): Promise<void>;
  select<T = Record<string, unknown>>(sql: string, params?: SqlValue[]): Promise<T[]>;
  /** Run several statements atomically. */
  batch(statements: { sql: string; params?: SqlValue[] }[]): Promise<void>;
  location: string;
}

export const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function createTauriDriver(): Promise<SqlDriver> {
  const [{ default: Database }, { invoke }] = await Promise.all([import("@tauri-apps/plugin-sql"), import("@tauri-apps/api/core")]);
  const db = await Database.load("sqlite:studie.db");
  // Foreign keys are enabled per connection by the native driver.
  await db.select("PRAGMA journal_mode = WAL");
  return {
    kind: "tauri",
    location: "studie.db (app config directory)",
    async execute(sql, params = []) {
      await db.execute(sql, params);
    },
    async select<T>(sql: string, params: SqlValue[] = []) {
      return (await db.select<T[]>(sql, params)) as T[];
    },
    async batch(statements) {
      // One native transaction (see execute_batch in src-tauri/src/lib.rs).
      await invoke("execute_batch", { statements });
    },
  };
}

// ---------------------------------------------------------------------------
// sql.js (WASM SQLite) driver
// ---------------------------------------------------------------------------

const IDB_NAME = "studie";
const IDB_STORE = "db";
const IDB_KEY = "main";

// Kept open, so a save can start at once while the page is being closed.
let connection: IDBDatabase | null = null;

async function idb(): Promise<IDBDatabase> {
  connection ??= await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  connection.onclose = () => (connection = null); // phones may drop it in the background
  return connection;
}

/** Starts a transaction, reopening the connection if the system dropped it. */
function begin(db: IDBDatabase, mode: IDBTransactionMode) {
  try {
    return db.transaction(IDB_STORE, mode);
  } catch (e) {
    connection = null;
    throw e;
  }
}

export async function idbGet<T>(key: string): Promise<T | null> {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const tx = begin(db, "readonly");
    const r = tx.objectStore(IDB_STORE).get(key);
    r.onsuccess = () => resolve((r.result as T) ?? null);
    r.onerror = () => reject(r.error);
  });
}

async function idbWrite(change: (store: IDBObjectStore) => void, retry = true): Promise<void> {
  let tx: IDBTransaction;
  try {
    tx = begin(connection ?? (await idb()), "readwrite");
  } catch (e) {
    if (!retry) throw e;
    return idbWrite(change, false);
  }
  return new Promise<void>((resolve, reject) => {
    change(tx.objectStore(IDB_STORE));
    tx.commit?.();
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
export const idbPut = (key: string, value: unknown) => idbWrite((s) => s.put(value, key));
export const idbDelete = (key: string) => idbWrite((s) => s.delete(key));

export async function idbKeys(): Promise<string[]> {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const r = begin(db, "readonly").objectStore(IDB_STORE).getAllKeys();
    r.onsuccess = () => resolve(r.result.map(String));
    r.onerror = () => reject(r.error);
  });
}

/** Sent on `window` when the browser couldn't store a change. */
export const SAVE_FAILED = "studie:save-failed";
/** Sent on `window` when a newer tab or window has taken over the database. */
export const TAKEN_OVER = "studie:taken-over";

let owner = false;

/**
 * Each tab holds the whole database in memory, so two open tabs would overwrite
 * each other's work. The newest one takes over and the older one stops saving.
 */
async function takeOwnership() {
  if (owner || !navigator.locks) return void (owner = true);
  await new Promise<void>((resolve) => {
    navigator.locks
      .request("studie-db", { steal: true }, () => {
        owner = true;
        resolve();
        return new Promise(() => {}); // held until the page closes
      })
      .catch(() => {
        owner = false;
        window.dispatchEvent(new Event(TAKEN_OVER));
      });
  });
}

type SqlJsDatabase = import("sql.js").Database;

export function wrapSqlJs(db: SqlJsDatabase, kind: SqlDriver["kind"], persist?: () => void, location = "memory"): SqlDriver {
  db.run("PRAGMA foreign_keys = ON");
  const run = (sql: string, params: SqlValue[] = []) => {
    db.run(sql, params as never);
  };
  return {
    kind,
    location,
    async execute(sql, params) {
      run(sql, params);
      persist?.();
    },
    async select<T>(sql: string, params: SqlValue[] = []) {
      const stmt = db.prepare(sql);
      try {
        stmt.bind(params as never);
        const rows: T[] = [];
        while (stmt.step()) rows.push(stmt.getAsObject() as T);
        return rows;
      } finally {
        stmt.free();
      }
    },
    async batch(statements) {
      db.run("BEGIN");
      try {
        for (const s of statements) run(s.sql, s.params);
        db.run("COMMIT");
      } catch (e) {
        db.run("ROLLBACK");
        throw e;
      }
      persist?.();
    },
  };
}

export async function createBrowserDriver(): Promise<SqlDriver> {
  const [{ default: initSqlJs }, { default: wasmUrl }] = await Promise.all([
    import("sql.js"),
    import("sql.js/dist/sql-wasm.wasm?url"),
  ]);
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  await takeOwnership();
  // A failed read must stop here. Starting empty would overwrite the saved data.
  const saved = await idbGet<Uint8Array>(IDB_KEY);
  const db = saved ? new SQL.Database(saved) : new SQL.Database();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!owner) return;
    idbPut(IDB_KEY, db.export()).catch((e) => {
      console.error("[studie] persist failed", e);
      window.dispatchEvent(new Event(SAVE_FAILED));
    });
  };
  const persist = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, 250);
  };
  // Phones close apps in the background without warning, so save on the way out.
  const leaving = () => timer && flush();
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && leaving());
  window.addEventListener("pagehide", leaving);
  return wrapSqlJs(db, "browser", persist, "This browser, on this device");
}

export async function createDriver(): Promise<SqlDriver> {
  return isTauri() ? createTauriDriver() : createBrowserDriver();
}
