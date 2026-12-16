import type { Database, SqlJsStatic } from 'sql.js';
import initSqlJs from 'sql.js/dist/sql-wasm-inline.js';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { DATABASE_NAME, migrateDb } from '@/db/schema';
import type { BindValue, Db } from '@/db/types';

/*
 * Versión web: SQLite compilado a JavaScript (sql.js).
 *
 * La base se guarda en el computador que corre `npx expo start` (servicio /api/gastos-db,
 * ver metro.config.js), así Safari, Chrome y el iPhone comparten los mismos datos. Cada
 * navegador guarda además una copia en IndexedDB, que se usa si el servidor no responde.
 * Cuando otro navegador guarda un cambio, esta pantalla lo trae sola en pocos segundos.
 */

const IDB_NAME = 'gastos-hogar';
const IDB_STORE = 'files';
const API = '/api/gastos-db';
const POLL_MS = 5000;

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key: string): Promise<Uint8Array | null> {
  const store = (await idb()).transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE);
  return new Promise((resolve, reject) => {
    const req = store.get(key);
    req.onsuccess = () => resolve((req.result as Uint8Array | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(key: string, bytes: Uint8Array): Promise<void> {
  const tx = (await idb()).transaction(IDB_STORE, 'readwrite');
  tx.objectStore(IDB_STORE).put(bytes, key);
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

type ServerCopy = { available: boolean; version: number; bytes: Uint8Array | null };

async function fetchServer(): Promise<ServerCopy> {
  try {
    const res = await fetch(API, { cache: 'no-store' });
    if (res.status === 204) return { available: true, version: 0, bytes: null };
    if (!res.ok) return { available: false, version: 0, bytes: null };
    const version = Number(res.headers.get('X-Db-Version') ?? 0);
    return { available: true, version, bytes: new Uint8Array(await res.arrayBuffer()) };
  } catch {
    return { available: false, version: 0, bytes: null };
  }
}

async function fetchServerVersion(): Promise<number | null> {
  try {
    const res = await fetch(`${API}/version`, { cache: 'no-store' });
    if (!res.ok) return null;
    return Number((await res.json()).version ?? 0);
  } catch {
    return null;
  }
}

/** Cuántos datos ingresados por la persona tiene una base (gastos, cuentas, cuotas, sueldo). */
function userDataCount(db: Database): number {
  let total = 0;
  for (const table of ['expenses', 'bills', 'installments', 'incomes']) {
    try {
      const r = db.exec(`SELECT COUNT(*) FROM ${table}`);
      total += Number(r[0]?.values[0]?.[0] ?? 0);
    } catch {
      // La tabla aún no existe en una base antigua.
    }
  }
  return total;
}

class WebDb implements Db {
  private inTransaction = false;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private pushing: Promise<void> | null = null;
  private dirty = false;
  /** Versión del servidor que esta copia ya incluye (null: servidor no disponible). */
  serverVersion: number | null = null;

  constructor(
    private db: Database,
    private onReplaced: () => void,
  ) {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          if (this.dirty) this.flush();
        }
        else this.checkServer();
      });
      window.addEventListener('focus', () => this.checkServer());
      setInterval(() => {
        if (document.visibilityState === 'visible') this.checkServer();
      }, POLL_MS);
    }
  }

  private scheduleSave() {
    if (this.inTransaction) return;
    this.dirty = true;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 300);
  }

  flush() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    const bytes = this.db.export();
    idbPut(DATABASE_NAME, bytes).catch((e) => console.warn('No se pudo guardar la base de datos', e));
    if (this.serverVersion !== null) this.push(bytes);
    else this.dirty = false;
  }

  saveLocalOnly() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.dirty = false;
    idbPut(DATABASE_NAME, this.db.export()).catch(() => {});
  }

  /** Sube la base al computador. Los envíos van en orden, uno a la vez. */
  private push(bytes: Uint8Array) {
    const previous = this.pushing ?? Promise.resolve();
    const current = previous.then(async () => {
      try {
        const res = await fetch(API, {
          method: 'PUT',
          body: bytes as unknown as BodyInit,
          headers: { 'Content-Type': 'application/octet-stream' },
          keepalive: bytes.byteLength < 60000,
        });
        if (res.ok) {
          this.serverVersion = Number((await res.json()).version ?? this.serverVersion);
        }
      } catch (e) {
        console.warn('No se pudo guardar en el computador', e);
      }
    });
    this.pushing = current;
    current.finally(() => {
      if (this.pushing === current) {
        this.pushing = null;
        if (!this.saveTimer) this.dirty = false;
      }
    });
  }

  /** Si otro navegador guardó algo, trae esa versión. */
  async checkServer() {
    if (this.serverVersion === null || this.dirty || this.inTransaction || this.pushing) return;
    const version = await fetchServerVersion();
    if (version === null || version <= this.serverVersion) return;
    const copy = await fetchServer();
    if (!copy.bytes || this.dirty || this.inTransaction || this.pushing) return;
    const SQL = await sqlJs();
    const next = new SQL.Database(copy.bytes);
    this.db.close();
    this.db = next;
    this.serverVersion = copy.version;
    idbPut(DATABASE_NAME, copy.bytes).catch(() => {});
    console.info(`[gastos] Datos actualizados desde el computador (versión ${copy.version})`);
    this.onReplaced();
  }

  async execAsync(source: string) {
    this.db.exec(source);
    this.scheduleSave();
  }

  async runAsync(source: string, ...params: BindValue[]) {
    this.db.run(source, params);
    const changes = this.db.getRowsModified();
    const r = this.db.exec('SELECT last_insert_rowid()');
    const lastInsertRowId = Number(r[0]?.values[0]?.[0] ?? 0);
    this.scheduleSave();
    return { lastInsertRowId, changes };
  }

  async getAllAsync<T>(source: string, ...params: BindValue[]): Promise<T[]> {
    const stmt = this.db.prepare(source);
    try {
      stmt.bind(params);
      const rows: T[] = [];
      while (stmt.step()) rows.push(stmt.getAsObject() as T);
      return rows;
    } finally {
      stmt.free();
    }
  }

  async getFirstAsync<T>(source: string, ...params: BindValue[]): Promise<T | null> {
    const rows = await this.getAllAsync<T>(source, ...params);
    return rows[0] ?? null;
  }

  async withTransactionAsync(task: () => Promise<void>) {
    this.db.exec('BEGIN');
    this.inTransaction = true;
    try {
      await task();
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    } finally {
      this.inTransaction = false;
      this.scheduleSave();
    }
  }
}

let sqlPromise: Promise<SqlJsStatic> | null = null;
function sqlJs() {
  sqlPromise ??= initSqlJs();
  return sqlPromise;
}

async function openDatabase(onReplaced: () => void): Promise<WebDb> {
  const SQL = await sqlJs();
  const [server, localBytes] = await Promise.all([fetchServer(), idbGet(DATABASE_NAME).catch(() => null)]);
  const local = localBytes ? new SQL.Database(localBytes) : null;
  const remote = server.bytes ? new SQL.Database(server.bytes) : null;

  // Se usa la copia del computador, salvo que esté vacía y este navegador sí tenga datos
  // (por ejemplo, la primera vez que se activa el guardado compartido).
  let chosen: Database;
  let mustUpload = false;
  if (remote && (userDataCount(remote) > 0 || !local || userDataCount(local) === 0)) {
    chosen = remote;
    if (local && userDataCount(local) > 0) {
      // Respaldo de lo que había en este navegador antes de usar la copia compartida.
      idbPut(`${DATABASE_NAME}.respaldo`, localBytes!).catch(() => {});
    }
    local?.close();
  } else if (local) {
    chosen = local;
    mustUpload = server.available;
    remote?.close();
  } else {
    chosen = new SQL.Database();
    mustUpload = server.available;
  }

  const userVersion = (d: Database) => Number(d.exec('PRAGMA user_version')[0]?.values[0]?.[0] ?? 0);
  const before = userVersion(chosen);
  const web = new WebDb(chosen, onReplaced);
  web.serverVersion = server.available ? server.version : null;
  await migrateDb(web);
  // Solo se sube si hace falta (primera vez o la app agregó tablas nuevas), para no hacer
  // que los otros navegadores recarguen cada vez que alguien abre la app.
  if (mustUpload || userVersion(chosen) !== before) web.flush();
  else web.saveLocalOnly();
  return web;
}

type Ctx = { db: WebDb; revision: number };
const DbContext = createContext<Ctx | null>(null);

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<WebDb | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    openDatabase(() => setRevision((r) => r + 1))
      .then(setDb)
      .catch((e) => setError(String(e)));
  }, []);

  if (error) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text>No se pudo abrir la base de datos: {error}</Text>
      </View>
    );
  }
  if (!db) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </View>
    );
  }
  return <DbContext.Provider value={{ db, revision }}>{children}</DbContext.Provider>;
}

export function useDb(): Db {
  const ctx = useContext(DbContext);
  if (!ctx) throw new Error('useDb debe usarse dentro de DatabaseProvider');
  return ctx.db;
}

/** Cambia cada vez que llegan datos nuevos desde otro navegador; sirve para recargar pantallas. */
export function useDbRevision(): number {
  return useContext(DbContext)?.revision ?? 0;
}
