import { Linking } from 'react-native';

import { formatCLP, pad2 } from '@/lib/format';

/** Próxima fecha (desde hoy) en que cae el día de vencimiento. */
function nextDueDate(dueDay: number, from = new Date()): Date {
  const pick = (y: number, m: number) => new Date(y, m, Math.min(dueDay, new Date(y, m + 1, 0).getDate()));
  const thisMonth = pick(from.getFullYear(), from.getMonth());
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  return thisMonth >= today ? thisMonth : pick(from.getFullYear(), from.getMonth() + 1);
}

function ymd(d: Date): string {
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
}

/**
 * Abre Google Calendar con un evento mensual ya completado para el vencimiento.
 * Google Calendar envía el aviso por correo según las notificaciones de la cuenta
 * (se recomienda "Correo, 1 día antes").
 */
export function openCalendarReminder(opts: {
  name: string;
  dueDay: number;
  amount?: number | null;
  /** Para cuotas: cuántos pagos quedan. Sin valor, se repite cada mes sin fin. */
  remaining?: number;
}) {
  const start = nextDueDate(opts.dueDay);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
  // Días 29 a 31: usar "último día del mes" para que no se salte febrero.
  const byDay = opts.dueDay > 28 ? -1 : opts.dueDay;
  let rule = `RRULE:FREQ=MONTHLY;BYMONTHDAY=${byDay}`;
  if (opts.remaining && opts.remaining > 0) rule += `;COUNT=${opts.remaining}`;
  const details = [
    `Vence el día ${opts.dueDay} de cada mes.`,
    opts.amount ? `Monto aproximado: ${formatCLP(opts.amount)}.` : '',
    'Recordatorio creado desde la app Gastos del Hogar.',
  ]
    .filter(Boolean)
    .join('\n');
  const params = [
    ['action', 'TEMPLATE'],
    ['text', `Vence: ${opts.name}`],
    ['dates', `${ymd(start)}/${ymd(end)}`],
    ['recur', rule],
    ['details', details],
  ]
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  return Linking.openURL(`https://calendar.google.com/calendar/render?${params}`);
}
