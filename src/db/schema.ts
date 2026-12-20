import type { Db as SQLiteDatabase } from '@/db/types';

export const DATABASE_NAME = 'gastos.db';

type SeedCategory = { name: string; group: string; icon: string; color: string };

/** Categorías iniciales. El usuario puede renombrarlas, ocultarlas o crear nuevas. */
export const DEFAULT_CATEGORIES: SeedCategory[] = [
  { name: 'Luz', group: 'Cuentas del hogar', icon: '💡', color: '#F4B400' },
  { name: 'Agua', group: 'Cuentas del hogar', icon: '💧', color: '#3B8BEB' },
  { name: 'Gas', group: 'Cuentas del hogar', icon: '🔥', color: '#E8710A' },
  { name: 'Internet', group: 'Cuentas del hogar', icon: '📶', color: '#7E57C2' },
  { name: 'Telefonía móvil', group: 'Cuentas del hogar', icon: '📱', color: '#00897B' },
  { name: 'Gastos comunes', group: 'Cuentas del hogar', icon: '🏢', color: '#607D8B' },
  { name: 'Plataformas de TV', group: 'Cuentas del hogar', icon: '📺', color: '#D81B60' },
  { name: 'Supermercado', group: 'Alimentación', icon: '🛒', color: '#1F7A5C' },
  { name: 'Feria', group: 'Alimentación', icon: '🥕', color: '#43A047' },
  { name: 'Pan', group: 'Alimentación', icon: '🥖', color: '#A1887F' },
  { name: 'Combustible', group: 'Transporte', icon: '⛽', color: '#455A64' },
  { name: 'TAG / Peajes', group: 'Transporte', icon: '🛣️', color: '#F57C00' },
  { name: 'Cuota vehículo', group: 'Transporte', icon: '🚗', color: '#546E7A' },
  { name: 'Cuotas en tiendas', group: 'Compromisos', icon: '🛍️', color: '#5C6BC0' },
  { name: 'Imprevistos', group: 'Otros', icon: '🩹', color: '#C0392B' },
  { name: 'Salidas a comer', group: 'Otros', icon: '🍽️', color: '#EF6C00' },
  { name: 'Café', group: 'Otros', icon: '☕', color: '#795548' },
  { name: 'Vacaciones', group: 'Otros', icon: '🏖️', color: '#00ACC1' },
  { name: 'Otros', group: 'Otros', icon: '📦', color: '#9E9E9E' },
];

const MIGRATIONS: string[] = [
  // Versión 1: estructura inicial
  `
  CREATE TABLE categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    grp TEXT NOT NULL DEFAULT 'Otros',
    icon TEXT NOT NULL DEFAULT 'pricetag',
    color TEXT NOT NULL DEFAULT '#9E9E9E',
    budget INTEGER,
    hidden INTEGER NOT NULL DEFAULT 0,
    sort INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE bills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    due_day INTEGER NOT NULL,
    amount_estimate INTEGER,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE installments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    merchant TEXT,
    total_count INTEGER NOT NULL,
    amount INTEGER NOT NULL,
    due_day INTEGER NOT NULL,
    first_date TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    amount INTEGER NOT NULL,
    date TEXT NOT NULL,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    merchant TEXT,
    payment_method TEXT,
    note TEXT,
    receipt_uri TEXT,
    bill_id INTEGER REFERENCES bills(id) ON DELETE SET NULL,
    installment_id INTEGER REFERENCES installments(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX idx_expenses_date ON expenses(date);
  CREATE INDEX idx_expenses_category ON expenses(category_id);

  CREATE TABLE expense_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 1,
    total INTEGER NOT NULL
  );
  CREATE INDEX idx_items_expense ON expense_items(expense_id);
  `,
  // Versión 2: datos de boletas electrónicas y memoria de comercios
  `
  ALTER TABLE expenses ADD COLUMN merchant_rut TEXT;
  ALTER TABLE expenses ADD COLUMN doc_folio TEXT;
  CREATE INDEX idx_expenses_doc ON expenses(merchant_rut, doc_folio);

  CREATE TABLE merchants (
    rut TEXT PRIMARY KEY,
    name TEXT,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL
  );
  `,
  // Versión 3: categoría Telefonía móvil, después de Internet (solo si no existe)
  `
  UPDATE categories SET sort = sort + 1
    WHERE sort > (SELECT sort FROM categories WHERE name = 'Internet')
    AND NOT EXISTS (SELECT 1 FROM categories WHERE name = 'Telefonía móvil');
  INSERT INTO categories (name, grp, icon, color, sort)
    SELECT 'Telefonía móvil', 'Cuentas del hogar', 'phone-portrait', '#00897B',
           COALESCE((SELECT sort FROM categories WHERE name = 'Internet'), 0) + 1
    WHERE NOT EXISTS (SELECT 1 FROM categories WHERE name = 'Telefonía móvil');
  `,
  // Versión 4: categoría TAG / Peajes, después de Combustible (solo si no existe)
  `
  UPDATE categories SET sort = sort + 1
    WHERE sort > (SELECT sort FROM categories WHERE name = 'Combustible')
    AND NOT EXISTS (SELECT 1 FROM categories WHERE name = 'TAG / Peajes');
  INSERT INTO categories (name, grp, icon, color, sort)
    SELECT 'TAG / Peajes', 'Transporte', 'speedometer', '#F57C00',
           COALESCE((SELECT sort FROM categories WHERE name = 'Combustible'), 0) + 1
    WHERE NOT EXISTS (SELECT 1 FROM categories WHERE name = 'TAG / Peajes');
  `,
  // Versión 5: gastos variables sin fecha de vencimiento
  `
  ALTER TABLE categories ADD COLUMN has_due INTEGER NOT NULL DEFAULT 1;
  UPDATE categories SET has_due = 0
    WHERE name IN ('Combustible', 'Café', 'Feria', 'Supermercado', 'Salidas a comer', 'Pan', 'Vacaciones');
  UPDATE bills SET active = 0
    WHERE category_id IN (SELECT id FROM categories WHERE has_due = 0);
  UPDATE installments SET active = 0
    WHERE category_id IN (SELECT id FROM categories WHERE has_due = 0);
  `,
  // Versión 6: sueldo (ingreso) mensual
  `
  CREATE TABLE incomes (
    month TEXT PRIMARY KEY,
    amount INTEGER NOT NULL
  );
  `,
  // Versión 7: íconos más cercanos (emoji) para las categorías de siempre
  `
  UPDATE categories SET icon = '💡' WHERE name = 'Luz';
  UPDATE categories SET icon = '💧' WHERE name = 'Agua';
  UPDATE categories SET icon = '🔥' WHERE name = 'Gas';
  UPDATE categories SET icon = '📶' WHERE name = 'Internet';
  UPDATE categories SET icon = '📱' WHERE name = 'Telefonía móvil';
  UPDATE categories SET icon = '🏢' WHERE name = 'Gastos comunes';
  UPDATE categories SET icon = '📺' WHERE name = 'Plataformas de TV';
  UPDATE categories SET icon = '🛒' WHERE name = 'Supermercado';
  UPDATE categories SET icon = '🥕' WHERE name = 'Feria';
  UPDATE categories SET icon = '🥖' WHERE name = 'Pan';
  UPDATE categories SET icon = '⛽' WHERE name = 'Combustible';
  UPDATE categories SET icon = '🛣️' WHERE name = 'TAG / Peajes';
  UPDATE categories SET icon = '🚗' WHERE name = 'Cuota vehículo';
  UPDATE categories SET icon = '🛍️' WHERE name = 'Cuotas en tiendas';
  UPDATE categories SET icon = '🩹' WHERE name = 'Imprevistos';
  UPDATE categories SET icon = '🍽️' WHERE name = 'Salidas a comer';
  UPDATE categories SET icon = '☕' WHERE name = 'Café';
  UPDATE categories SET icon = '🏖️' WHERE name = 'Vacaciones';
  UPDATE categories SET icon = '📦' WHERE name = 'Otros';
  UPDATE categories SET icon = '🏷️' WHERE icon = 'pricetag';
  `,
  // Versión 8: cuentas que llegan por correo (monto y vencimiento leídos del aviso)
  `
  CREATE TABLE bill_notices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_key TEXT UNIQUE,
    bill_id INTEGER REFERENCES bills(id) ON DELETE SET NULL,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    issuer TEXT,
    subject TEXT,
    amount INTEGER,
    due_date TEXT,
    received_at TEXT NOT NULL,
    expense_id INTEGER REFERENCES expenses(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX bill_notices_bill ON bill_notices(bill_id, received_at);
  `,
];

/** Crea o actualiza la base de datos. Se ejecuta al abrir la app. */
export async function migrateDb(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;

  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version];
    const isFirst = version === 0;
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
      if (isFirst) {
        for (const [i, c] of DEFAULT_CATEGORIES.entries()) {
          await db.runAsync(
            'INSERT INTO categories (name, grp, icon, color, sort) VALUES (?, ?, ?, ?, ?)',
            c.name, c.group, c.icon, c.color, i,
          );
        }
      }
    });
    version += 1;
    await db.execAsync(`PRAGMA user_version = ${version}`);
  }
}
