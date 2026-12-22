// Database drivers.
//
// • Desktop (Tauri): native SQLite through tauri-plugin-sql. The database file
//   lives in the per-user app config directory and survives restarts/updates.
// • Browser preview (`npm run dev` without Tauri): the same SQLite engine
//   compiled to WebAssembly (sql.js), persisted to IndexedDB. This keeps the
//   web preview fully functional for development and automated testing.
//
// Both drivers execute the exact same SQL, so there is one schema, one set of
// migrations and no mock data layer.

export type SqlValue = string | number | null;

export interface SqlDriver {
  kind: "tauri" | "browser" | "memory";
  execute(sql: string, params?: SqlValue[]): Promise<void>;
  select<T = Record<string, unknown>>(sql: string, params?: SqlValue[]): Promise<T[]>;
  /** Run several statements atomically where the backend allows it. */
  batch(statements: { sql: string; params?: SqlValue[] }[]): Promise<void>;
  location: string;
}

export const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function createTauriDriver(): Promise<SqlDriver> {
  const { default: Database } = await import("@tauri-apps/plugin-sql");
  const db = await Database.load("sqlite:studie.db");
  await db.execute("PRAGMA foreign_keys = ON");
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
      // tauri-plugin-sql uses a connection pool, so BEGIN/COMMIT across calls
      // cannot be guaranteed to share a connection. Statements run in order;
      // callers take a backup before any destructive multi-step operation.
      for (const s of statements) await db.execute(s.sql, s.params ?? []);
    },
  };
}

// ---------------------------------------------------------------------------
// sql.js (WASM SQLite) driver
// ---------------------------------------------------------------------------

const IDB_NAME = "studie";
const IDB_STORE = "db";
const IDB_KEY = "main";

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(): Promise<Uint8Array | null> {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readonly");
    const r = tx.objectStore(IDB_STORE).get(IDB_KEY);
    r.onsuccess = () => resolve((r.result as Uint8Array) ?? null);
    r.onerror = () => reject(r.error);
  });
}

async function idbPut(data: Uint8Array) {
  const db = await idb();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(data, IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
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
  const saved = await idbGet().catch(() => null);
  const db = saved ? new SQL.Database(saved) : new SQL.Database();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => idbPut(db.export()).catch((e) => console.error("[studie] persist failed", e));
  const persist = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, 250);
  };
  window.addEventListener("beforeunload", () => {
    if (timer) {
      clearTimeout(timer);
      void flush();
    }
  });
  return wrapSqlJs(db, "browser", persist, "IndexedDB (browser preview)");
}

export async function createDriver(): Promise<SqlDriver> {
  return isTauri() ? createTauriDriver() : createBrowserDriver();
}
