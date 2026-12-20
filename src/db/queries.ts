import type { Db as SQLiteDatabase } from '@/db/types';

import { monthRange } from '@/lib/format';

export type Category = {
  id: number;
  name: string;
  grp: string;
  icon: string;
  color: string;
  budget: number | null;
  hidden: number;
  sort: number;
  /** 1 si la categoría admite cuentas fijas o cuotas con fecha de vencimiento. */
  has_due: number;
};

export type Expense = {
  id: number;
  amount: number;
  date: string;
  category_id: number;
  merchant: string | null;
  payment_method: string | null;
  note: string | null;
  receipt_uri: string | null;
  bill_id: number | null;
  installment_id: number | null;
  merchant_rut: string | null;
  doc_folio: string | null;
};

export type ExpenseRow = Expense & {
  category_name: string;
  category_icon: string;
  category_color: string;
};

export type ExpenseItem = {
  id?: number;
  description: string;
  quantity: number;
  total: number;
};

export type ExpenseInput = Omit<Expense, 'id'> & { items?: ExpenseItem[] };

export type Bill = {
  id: number;
  name: string;
  category_id: number;
  due_day: number;
  amount_estimate: number | null;
  active: number;
};

export type BillStatus = Bill & {
  category_icon: string;
  category_color: string;
  paid_amount: number | null;
  paid_expense_id: number | null;
};

export type Installment = {
  id: number;
  name: string;
  category_id: number;
  merchant: string | null;
  total_count: number;
  amount: number;
  due_day: number;
  first_date: string;
  active: number;
};

export type InstallmentStatus = Installment & {
  category_icon: string;
  category_color: string;
  paid_count: number;
  paid_this_month: number;
  paid_amount_month: number;
};

export const PAYMENT_METHODS = ['Débito', 'Crédito', 'Efectivo', 'Transferencia'] as const;

// ---------- Categorías ----------

export function listCategories(db: SQLiteDatabase, includeHidden = false) {
  return db.getAllAsync<Category>(
    `SELECT * FROM categories ${includeHidden ? '' : 'WHERE hidden = 0'} ORDER BY sort, name`,
  );
}

export async function addCategory(db: SQLiteDatabase, name: string, grp: string) {
  const r = await db.runAsync(
    `INSERT INTO categories (name, grp, icon, sort) VALUES (?, ?, '🏷️', (SELECT COALESCE(MAX(sort), 0) + 1 FROM categories))`,
    name, grp,
  );
  return r.lastInsertRowId;
}

export function updateCategory(
  db: SQLiteDatabase,
  id: number,
  fields: Partial<Pick<Category, 'name' | 'budget' | 'hidden' | 'has_due'>>,
) {
  const keys = Object.keys(fields) as (keyof typeof fields)[];
  if (keys.length === 0) return Promise.resolve();
  const set = keys.map((k) => `${k} = ?`).join(', ');
  const values = keys.map((k) => fields[k] ?? null);
  return db.runAsync(`UPDATE categories SET ${set} WHERE id = ?`, ...values, id);
}

// ---------- Gastos ----------

const EXPENSE_SELECT = `
  SELECT e.*, c.name AS category_name, c.icon AS category_icon, c.color AS category_color
  FROM expenses e JOIN categories c ON c.id = e.category_id`;

export type ExpenseFilter = {
  month?: string; // "AAAA-MM"
  categoryId?: number;
  paymentMethod?: string;
  search?: string; // busca en comercio, nota e ítems de la boleta
  limit?: number;
};

export function listExpenses(db: SQLiteDatabase, f: ExpenseFilter = {}) {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (f.month) {
    const [from, to] = monthRange(f.month);
    where.push('e.date BETWEEN ? AND ?');
    params.push(from, to);
  }
  if (f.categoryId) {
    where.push('e.category_id = ?');
    params.push(f.categoryId);
  }
  if (f.paymentMethod) {
    where.push('e.payment_method = ?');
    params.push(f.paymentMethod);
  }
  const q = f.search?.trim();
  if (q) {
    const like = `%${q}%`;
    where.push(`(e.merchant LIKE ? OR e.note LIKE ? OR c.name LIKE ?
      OR EXISTS (SELECT 1 FROM expense_items i WHERE i.expense_id = e.id AND i.description LIKE ?))`);
    params.push(like, like, like, like);
  }
  const sql = `${EXPENSE_SELECT}
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY e.date DESC, e.id DESC
    ${f.limit ? `LIMIT ${Math.floor(f.limit)}` : ''}`;
  return db.getAllAsync<ExpenseRow>(sql, ...params);
}

export function getExpense(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<ExpenseRow>(`${EXPENSE_SELECT} WHERE e.id = ?`, id);
}

export function getExpenseItems(db: SQLiteDatabase, expenseId: number) {
  return db.getAllAsync<ExpenseItem>(
    'SELECT id, description, quantity, total FROM expense_items WHERE expense_id = ? ORDER BY id',
    expenseId,
  );
}

/** Crea (id undefined) o actualiza un gasto con sus ítems. Devuelve el id. */
export async function saveExpense(db: SQLiteDatabase, input: ExpenseInput, id?: number): Promise<number> {
  let expenseId = id ?? 0;
  await db.withTransactionAsync(async () => {
    // Si el gasto es de una categoría con una sola cuenta fija sin pagar ese mes,
    // se marca automáticamente como el pago de esa cuenta.
    if (!id && !input.bill_id && !input.installment_id) {
      const month = input.date.slice(0, 7);
      const [from, to] = monthRange(month);
      const open = await db.getAllAsync<{ id: number }>(
        `SELECT b.id FROM bills b WHERE b.active = 1 AND b.category_id = ?
           AND NOT EXISTS (SELECT 1 FROM expenses e WHERE e.bill_id = b.id AND e.date BETWEEN ? AND ?)`,
        input.category_id, from, to,
      );
      if (open.length === 1) input = { ...input, bill_id: open[0].id };
    }
    const values = [
      input.amount, input.date, input.category_id, input.merchant, input.payment_method,
      input.note, input.receipt_uri, input.bill_id, input.installment_id,
      input.merchant_rut, input.doc_folio,
    ];
    if (id) {
      await db.runAsync(
        `UPDATE expenses SET amount = ?, date = ?, category_id = ?, merchant = ?, payment_method = ?,
          note = ?, receipt_uri = ?, bill_id = ?, installment_id = ?, merchant_rut = ?, doc_folio = ?
         WHERE id = ?`,
        ...values, id,
      );
    } else {
      const r = await db.runAsync(
        `INSERT INTO expenses (amount, date, category_id, merchant, payment_method, note, receipt_uri,
           bill_id, installment_id, merchant_rut, doc_folio)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ...values,
      );
      expenseId = r.lastInsertRowId;
    }
    // Recordar el comercio por su RUT para sugerir nombre y categoría la próxima vez.
    if (input.merchant_rut) {
      await db.runAsync(
        `INSERT INTO merchants (rut, name, category_id) VALUES (?, ?, ?)
         ON CONFLICT(rut) DO UPDATE SET name = COALESCE(excluded.name, merchants.name), category_id = excluded.category_id`,
        input.merchant_rut, input.merchant, input.category_id,
      );
    }
    if (input.items) {
      await db.runAsync('DELETE FROM expense_items WHERE expense_id = ?', expenseId);
      for (const it of input.items) {
        await db.runAsync(
          'INSERT INTO expense_items (expense_id, description, quantity, total) VALUES (?, ?, ?, ?)',
          expenseId, it.description, it.quantity, it.total,
        );
      }
    }
  });
  return expenseId;
}

export function deleteExpense(db: SQLiteDatabase, id: number) {
  return db.runAsync('DELETE FROM expenses WHERE id = ?', id);
}

// ---------- Boletas y sugerencias ----------

export type Merchant = { rut: string; name: string | null; category_id: number | null };

export function getMerchant(db: SQLiteDatabase, rut: string) {
  return db.getFirstAsync<Merchant>('SELECT * FROM merchants WHERE rut = ?', rut);
}

/** Busca si ya se registró una boleta con el mismo RUT y folio. */
export function findDuplicateReceipt(db: SQLiteDatabase, rut: string, folio: string, exceptId?: number) {
  return db.getFirstAsync<{ id: number; date: string; amount: number }>(
    'SELECT id, date, amount FROM expenses WHERE merchant_rut = ? AND doc_folio = ? AND id != ?',
    rut, folio, exceptId ?? 0,
  );
}

/** Categoría usada la última vez con un comercio del mismo nombre. */
export async function lastCategoryForMerchant(db: SQLiteDatabase, merchant: string): Promise<number | null> {
  const r = await db.getFirstAsync<{ category_id: number }>(
    'SELECT category_id FROM expenses WHERE LOWER(merchant) = LOWER(?) ORDER BY date DESC, id DESC LIMIT 1',
    merchant.trim(),
  );
  return r?.category_id ?? null;
}

/** Último gasto de una cuenta fija (o, si no hay, de su categoría), para completar el formulario. */
export async function lastExpenseFor(
  db: SQLiteDatabase,
  opts: { billId?: number; categoryId?: number },
): Promise<Expense | null> {
  if (opts.billId) {
    const e = await db.getFirstAsync<Expense>(
      'SELECT * FROM expenses WHERE bill_id = ? ORDER BY date DESC, id DESC LIMIT 1',
      opts.billId,
    );
    if (e) return e;
  }
  if (opts.categoryId) {
    return db.getFirstAsync<Expense>(
      'SELECT * FROM expenses WHERE category_id = ? ORDER BY date DESC, id DESC LIMIT 1',
      opts.categoryId,
    );
  }
  return null;
}

// ---------- Cuentas que llegan por correo ----------

export type BillNotice = {
  id: number;
  bill_id: number | null;
  category_id: number | null;
  issuer: string | null;
  subject: string | null;
  amount: number | null;
  due_date: string | null;
  received_at: string;
  expense_id: number | null;
};

/** Aviso de cobro más reciente de una cuenta que todavía no se ha pagado. */
export function getBillNotice(db: SQLiteDatabase, billId: number) {
  return db.getFirstAsync<BillNotice>(
    `SELECT n.* FROM bill_notices n
     WHERE n.bill_id = ? AND n.expense_id IS NULL
       AND n.received_at >= date('now', '-60 days')
       AND NOT EXISTS (SELECT 1 FROM expenses e WHERE e.bill_id = n.bill_id AND e.date >= substr(n.received_at, 1, 10))
     ORDER BY n.received_at DESC LIMIT 1`,
    billId,
  );
}

/** Avisos sin pagar de todas las cuentas, por cuenta. */
export async function pendingNotices(db: SQLiteDatabase): Promise<Map<number, BillNotice>> {
  const rows = await db.getAllAsync<BillNotice>(
    `SELECT n.* FROM bill_notices n
     WHERE n.bill_id IS NOT NULL AND n.expense_id IS NULL
       AND n.received_at >= date('now', '-60 days')
       AND NOT EXISTS (SELECT 1 FROM expenses e WHERE e.bill_id = n.bill_id AND e.date >= substr(n.received_at, 1, 10))
     ORDER BY n.received_at ASC`,
  );
  const map = new Map<number, BillNotice>();
  for (const r of rows) map.set(r.bill_id!, r);
  return map;
}

// ---------- Resumen del mes ----------

export type CategoryTotal = {
  category_id: number;
  name: string;
  icon: string;
  color: string;
  budget: number | null;
  total: number;
};

export function totalsByCategory(db: SQLiteDatabase, month: string) {
  const [from, to] = monthRange(month);
  return db.getAllAsync<CategoryTotal>(
    `SELECT c.id AS category_id, c.name, c.icon, c.color, c.budget,
            COALESCE(SUM(e.amount), 0) AS total
     FROM categories c
     LEFT JOIN expenses e ON e.category_id = c.id AND e.date BETWEEN ? AND ?
     WHERE c.hidden = 0 OR e.id IS NOT NULL
     GROUP BY c.id
     ORDER BY total DESC, c.sort`,
    from, to,
  );
}

export async function monthTotal(db: SQLiteDatabase, month: string): Promise<number> {
  const [from, to] = monthRange(month);
  const r = await db.getFirstAsync<{ total: number }>(
    'SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE date BETWEEN ? AND ?',
    from, to,
  );
  return r?.total ?? 0;
}

// ---------- Cuentas fijas ----------

export function listBillStatus(db: SQLiteDatabase, month: string) {
  const [from, to] = monthRange(month);
  return db.getAllAsync<BillStatus>(
    `SELECT b.*, c.icon AS category_icon, c.color AS category_color,
       (SELECT SUM(e.amount) FROM expenses e WHERE e.bill_id = b.id AND e.date BETWEEN ? AND ?) AS paid_amount,
       (SELECT MAX(e.id) FROM expenses e WHERE e.bill_id = b.id AND e.date BETWEEN ? AND ?) AS paid_expense_id
     FROM bills b JOIN categories c ON c.id = b.category_id
     WHERE b.active = 1
     ORDER BY b.due_day, b.name`,
    from, to, from, to,
  );
}

export function getBill(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<Bill>('SELECT * FROM bills WHERE id = ?', id);
}

export async function saveBill(db: SQLiteDatabase, b: Omit<Bill, 'id' | 'active'>, id?: number) {
  if (id) {
    await db.runAsync(
      'UPDATE bills SET name = ?, category_id = ?, due_day = ?, amount_estimate = ? WHERE id = ?',
      b.name, b.category_id, b.due_day, b.amount_estimate, id,
    );
    return id;
  }
  const r = await db.runAsync(
    'INSERT INTO bills (name, category_id, due_day, amount_estimate) VALUES (?, ?, ?, ?)',
    b.name, b.category_id, b.due_day, b.amount_estimate,
  );
  return r.lastInsertRowId;
}

export function archiveBill(db: SQLiteDatabase, id: number) {
  return db.runAsync('UPDATE bills SET active = 0 WHERE id = ?', id);
}

// ---------- Cuotas ----------

export function listInstallmentStatus(db: SQLiteDatabase, month: string) {
  const [from, to] = monthRange(month);
  return db.getAllAsync<InstallmentStatus>(
    `SELECT i.*, c.icon AS category_icon, c.color AS category_color,
       (SELECT COUNT(*) FROM expenses e WHERE e.installment_id = i.id) AS paid_count,
       (SELECT COUNT(*) FROM expenses e WHERE e.installment_id = i.id AND e.date BETWEEN ? AND ?) AS paid_this_month,
       (SELECT COALESCE(SUM(e.amount), 0) FROM expenses e WHERE e.installment_id = i.id AND e.date BETWEEN ? AND ?)
         AS paid_amount_month
     FROM installments i JOIN categories c ON c.id = i.category_id
     WHERE i.active = 1 AND i.first_date <= ?
     ORDER BY i.due_day, i.name`,
    from, to, from, to, to,
  );
}

export function getInstallment(db: SQLiteDatabase, id: number) {
  return db.getFirstAsync<Installment>('SELECT * FROM installments WHERE id = ?', id);
}

export async function saveInstallment(
  db: SQLiteDatabase,
  i: Omit<Installment, 'id' | 'active'>,
  id?: number,
) {
  if (id) {
    await db.runAsync(
      `UPDATE installments SET name = ?, category_id = ?, merchant = ?, total_count = ?, amount = ?,
         due_day = ?, first_date = ? WHERE id = ?`,
      i.name, i.category_id, i.merchant, i.total_count, i.amount, i.due_day, i.first_date, id,
    );
    return id;
  }
  const r = await db.runAsync(
    `INSERT INTO installments (name, category_id, merchant, total_count, amount, due_day, first_date)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    i.name, i.category_id, i.merchant, i.total_count, i.amount, i.due_day, i.first_date,
  );
  return r.lastInsertRowId;
}

export function archiveInstallment(db: SQLiteDatabase, id: number) {
  return db.runAsync('UPDATE installments SET active = 0 WHERE id = ?', id);
}

// ---------- Sueldo y saldo del mes ----------

/** Sueldo del mes. Si no se ingresó para ese mes, usa el último mes anterior que lo tenga. */
export async function getIncome(db: SQLiteDatabase, month: string): Promise<{ amount: number; inherited: boolean }> {
  const r = await db.getFirstAsync<{ month: string; amount: number }>(
    'SELECT month, amount FROM incomes WHERE month <= ? ORDER BY month DESC LIMIT 1',
    month,
  );
  return { amount: r?.amount ?? 0, inherited: !!r && r.month !== month };
}

export function setIncome(db: SQLiteDatabase, month: string, amount: number) {
  return db.runAsync(
    'INSERT INTO incomes (month, amount) VALUES (?, ?) ON CONFLICT(month) DO UPDATE SET amount = excluded.amount',
    month, amount,
  );
}

export type MonthCommitments = {
  paidTotal: number;
  paidCount: number;
  pendingTotal: number;
  pendingCount: number;
  pending: { name: string; amount: number; dueDay: number }[];
};

/** Cuentas fijas y cuotas del mes: lo pagado y lo que falta por pagar (estimado). */
export async function monthCommitments(db: SQLiteDatabase, month: string): Promise<MonthCommitments> {
  const [bills, inst] = await Promise.all([listBillStatus(db, month), listInstallmentStatus(db, month)]);
  const r: MonthCommitments = { paidTotal: 0, paidCount: 0, pendingTotal: 0, pendingCount: 0, pending: [] };
  for (const b of bills) {
    if (b.paid_amount !== null) {
      r.paidTotal += b.paid_amount;
      r.paidCount += 1;
    } else {
      r.pendingTotal += b.amount_estimate ?? 0;
      r.pendingCount += 1;
      r.pending.push({ name: b.name, amount: b.amount_estimate ?? 0, dueDay: b.due_day });
    }
  }
  for (const i of inst) {
    if (i.paid_this_month > 0) {
      r.paidTotal += i.paid_amount_month;
      r.paidCount += 1;
    } else if (i.paid_count < i.total_count) {
      r.pendingTotal += i.amount;
      r.pendingCount += 1;
      r.pending.push({ name: i.name, amount: i.amount, dueDay: i.due_day });
    }
  }
  r.pending.sort((a, b) => a.dueDay - b.dueDay);
  return r;
}

// ---------- Exportar ----------

function csvCell(v: string | number | null): string {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV separado por ";" (lo abre bien Excel en español). */
export async function exportCSV(db: SQLiteDatabase): Promise<string> {
  const rows = await listExpenses(db);
  const header = ['Fecha', 'Monto', 'Categoría', 'Comercio', 'Medio de pago', 'Nota'];
  const lines = rows.map((r) =>
    [r.date, r.amount, r.category_name, r.merchant, r.payment_method, r.note].map(csvCell).join(';'),
  );
  return '﻿' + [header.join(';'), ...lines].join('\n');
}
