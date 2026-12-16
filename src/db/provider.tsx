import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import type { ReactNode } from 'react';

import { DATABASE_NAME, migrateDb } from '@/db/schema';
import type { Db } from '@/db/types';

/** Base de datos en el teléfono (expo-sqlite). */
export function DatabaseProvider({ children }: { children: ReactNode }) {
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={(db) => migrateDb(db)}>
      {children}
    </SQLiteProvider>
  );
}

export function useDb(): Db {
  return useSQLiteContext() as unknown as Db;
}

/** En el teléfono los datos no llegan desde otro lado, así que nunca cambia. */
export function useDbRevision(): number {
  return 0;
}
