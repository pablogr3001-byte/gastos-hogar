/** Montos en pesos chilenos, sin decimales: 45990 -> "$45.990" */
export function formatCLP(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const digits = Math.round(Math.abs(amount))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}$${digits}`;
}

/** "45.990", "$ 45990", "45990,00" -> 45990. Devuelve NaN si no hay número. */
export function parseCLP(text: string): number {
  const clean = text.replace(/[^\d,]/g, '').split(',')[0];
  return clean ? parseInt(clean, 10) : NaN;
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/** Fecha local a "AAAA-MM-DD" (formato guardado en la base de datos). */
export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** "AAAA-MM-DD" a Date local (sin desfase de zona horaria). */
export function fromISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** "AAAA-MM-DD" -> "12-12-2026" */
export function formatDate(s: string): string {
  const [y, m, d] = s.split('-');
  return `${d}-${m}-${y}`;
}

export const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

/** "AAAA-MM" del mes de una fecha. */
export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  return monthKey(new Date(y, m - 1 + delta, 1));
}

export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** Último día del mes "AAAA-MM". */
export function daysInMonth(key: string): number {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/** Primer y último día (inclusive) de un mes, para consultas por rango. */
export function monthRange(key: string): [string, string] {
  return [`${key}-01`, `${key}-${pad2(daysInMonth(key))}`];
}
