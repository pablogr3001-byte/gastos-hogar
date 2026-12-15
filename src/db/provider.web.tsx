import type { Database } from 'sql.js';
import initSqlJs from 'sql.js/dist/sql-wasm-inline.js';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { DATABASE_NAME, migrateDb } from '@/db/schema';
import type { BindValue, Db } from '@/db/types';

/*
 * Versión web: SQLite compilado a JavaScript (sql.js). La base vive en memoria y se
 * guarda en IndexedDB del navegador después de cada cambio, así los datos se mantienen
 * al recargar. No necesita HTTPS, por lo que funciona también desde el iPhone en la red local.
 */

const IDB_NAME = 'gastos-hogar';
const IDB_STORE = 'files';

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadBytes(): Promise<Uint8Array | null> {
  const store = (await idb()).transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE);
  return new Promise((resolve, reject) => {
    const req = store.get(DATABASE_NAME);
    req.onsuccess = () => resolve((req.result as Uint8Array | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function saveBytes(bytes: Uint8Array): Promise<void> {
  const tx = (await idb()).transaction(IDB_STORE, 'readwrite');
  tx.objectStore(IDB_STORE).put(bytes, DATABASE_NAME);
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

class WebDb implements Db {
  private inTransaction = false;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private db: Database) {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') this.flush();
      });
    }
  }

  private scheduleSave() {
    if (this.inTransaction) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 300);
  }

  flush() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    saveBytes(this.db.export()).catch((e) => console.warn('No se pudo guardar la base de datos', e));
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

const DbContext = createContext<Db | null>(null);

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<WebDb | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const SQL = await initSqlJs();
        const bytes = await loadBytes().catch(() => null);
        const web = new WebDb(bytes ? new SQL.Database(bytes) : new SQL.Database());
        await migrateDb(web);
        web.flush();
        setDb(web);
      } catch (e) {
        setError(String(e));
      }
    })();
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
  return <DbContext.Provider value={db}>{children}</DbContext.Provider>;
}

export function useDb(): Db {
  const db = useContext(DbContext);
  if (!db) throw new Error('useDb debe usarse dentro de DatabaseProvider');
  return db;
}
