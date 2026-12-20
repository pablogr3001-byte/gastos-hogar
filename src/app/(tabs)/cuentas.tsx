import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Button, Card, CategoryIcon, Chip, Empty, MonthSwitcher, ProgressBar, Row, Screen, T, Tap } from '@/components/ui';
import { useDb as useSQLiteContext, useDbRevision } from '@/db/provider';
import {
  listBillStatus,
  listCategories,
  listInstallmentStatus,
  monthCommitments,
  MonthCommitments,
  pendingNotices,
  totalsByCategory,
} from '@/db/queries';
import { useTheme } from '@/hooks/use-theme';
import { formatCLP, formatDate, monthKey } from '@/lib/format';

type Tone = 'ok' | 'warn' | 'danger' | 'muted';
type Filter = 'todos' | 'pendientes' | 'pagados' | 'diario';

type Tile = {
  key: string;
  kind: 'bill' | 'installment' | 'category';
  name: string;
  icon: string;
  color: string;
  amount: number;
  /** Texto bajo el monto: estado de la cuenta o cuota. */
  status: string;
  tone: Tone;
  pending: boolean;
  paid: boolean;
  daily: boolean;
  sort: number;
  progress?: { value: number; max: number };
  open: () => void;
  edit?: () => void;
};

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'pendientes', label: 'Por pagar' },
  { id: 'pagados', label: 'Pagados' },
  { id: 'diario', label: 'Día a día' },
];

export default function BillsScreen() {
  const db = useSQLiteContext();
  const revision = useDbRevision();
  const t = useTheme();
  const [month, setMonth] = useState(monthKey(new Date()));
  const [filter, setFilter] = useState<Filter>('todos');
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [totals, setTotals] = useState<MonthCommitments | null>(null);
  const [spent, setSpent] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (revision < 0) return; // se vuelve a cargar cuando llegan datos de otro navegador
      let alive = true;
      (async () => {
        const [cats, catTotals, bills, inst, tot, notices, lastPaid] = await Promise.all([
          listCategories(db),
          totalsByCategory(db, month),
          listBillStatus(db, month),
          listInstallmentStatus(db, month),
          monthCommitments(db, month),
          pendingNotices(db),
          db.getAllAsync<{ bill_id: number; amount: number }>(
            `SELECT bill_id, amount FROM expenses e
             WHERE bill_id IS NOT NULL AND id = (SELECT id FROM expenses WHERE bill_id = e.bill_id ORDER BY date DESC, id DESC LIMIT 1)`,
          ),
        ]);
        const lastPaidOf = new Map(lastPaid.map((r) => [r.bill_id, r.amount]));
        const now = new Date();
        const current = monthKey(now);
        const isPast = month < current;
        const isCurrent = month === current;
        const today = now.getDate();
        const late = (day: number) => isPast || (isCurrent && today > day);
        const sortOf = new Map(cats.map((c, i) => [c.id, i]));
        const totalOf = new Map(catTotals.map((c) => [c.category_id, c.total]));

        const list: Tile[] = [];
        const covered = new Set<number>();

        for (const b of bills) {
          covered.add(b.category_id);
          const paid = b.paid_amount !== null;
          const overdue = !paid && late(b.due_day);
          const notice = !paid && isCurrent ? notices.get(b.id) : undefined;
          list.push({
            key: `b${b.id}`,
            kind: 'bill',
            name: b.name,
            icon: b.category_icon,
            color: b.category_color,
            amount: paid
              ? (b.paid_amount ?? 0)
              : (notice?.amount ?? lastPaidOf.get(b.id) ?? b.amount_estimate ?? 0),
            status: paid
              ? 'Pagada ✓'
              : notice
                ? `📩 Llegó${notice.due_date ? ` · vence ${formatDate(notice.due_date).slice(0, 5)}` : ''}`
                : overdue
                  ? `Vencida (día ${b.due_day})`
                  : `Vence el día ${b.due_day}`,
            tone: paid ? 'ok' : overdue ? 'danger' : 'warn',
            pending: !paid,
            paid,
            daily: false,
            sort: sortOf.get(b.category_id) ?? 999,
            open: () =>
              paid && b.paid_expense_id
                ? router.push({ pathname: '/gasto', params: { id: String(b.paid_expense_id) } })
                : router.push({ pathname: '/gasto', params: { billId: String(b.id) } }),
            edit: () => router.push({ pathname: '/cuenta', params: { id: String(b.id) } }),
          });
        }

        for (const i of inst) {
          const left = i.total_count - i.paid_count;
          if (left <= 0 && i.paid_this_month === 0) continue;
          covered.add(i.category_id);
          const paid = i.paid_this_month > 0;
          const overdue = !paid && late(i.due_day);
          const number = paid ? i.paid_count : i.paid_count + 1;
          list.push({
            key: `i${i.id}`,
            kind: 'installment',
            name: i.name,
            icon: i.category_icon,
            color: i.category_color,
            amount: paid ? i.paid_amount_month : i.amount,
            status: paid
              ? `Cuota ${number} de ${i.total_count} ✓`
              : `Cuota ${number} de ${i.total_count} · ${overdue ? 'vencida' : `día ${i.due_day}`}`,
            tone: paid ? 'ok' : overdue ? 'danger' : 'warn',
            pending: !paid,
            paid,
            daily: false,
            sort: sortOf.get(i.category_id) ?? 999,
            progress: { value: i.paid_count, max: i.total_count },
            open: () =>
              paid
                ? router.push({ pathname: '/cuota', params: { id: String(i.id) } })
                : router.push({ pathname: '/gasto', params: { installmentId: String(i.id) } }),
            edit: () => router.push({ pathname: '/cuota', params: { id: String(i.id) } }),
          });
        }

        for (const c of cats) {
          if (covered.has(c.id)) continue;
          const total = totalOf.get(c.id) ?? 0;
          const daily = !c.has_due;
          list.push({
            key: `c${c.id}`,
            kind: 'category',
            name: c.name,
            icon: c.icon,
            color: c.color,
            amount: total,
            status: total > 0 ? 'Gastado este mes' : daily ? 'Día a día' : 'Sin gastos',
            tone: total > 0 ? 'ok' : 'muted',
            pending: false,
            paid: total > 0,
            daily,
            sort: sortOf.get(c.id) ?? 999,
            // Si ya hay gastos este mes, se muestran; si no, se abre un gasto nuevo con los datos del último.
            open: () =>
              total > 0
                ? router.push({ pathname: '/movimientos', params: { categoryId: String(c.id), month } })
                : router.push({ pathname: '/gasto', params: { categoryId: String(c.id) } }),
          });
        }

        list.sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
        if (!alive) return;
        setTiles(list);
        setTotals(tot);
        setSpent(catTotals.reduce((s, c) => s + c.total, 0));
      })();
      return () => {
        alive = false;
      };
    }, [db, month, revision]),
  );

  const visible = tiles.filter((x) =>
    filter === 'pendientes' ? x.pending : filter === 'pagados' ? x.paid : filter === 'diario' ? x.daily : true,
  );
  const pendingTotal = totals?.pendingTotal ?? 0;

  return (
    <Screen>
      <MonthSwitcher month={month} onChange={setMonth} />

      <Card>
        <T variant="caption">Total del mes (gastado + por pagar)</T>
        <T variant="amount">{formatCLP(spent + pendingTotal)}</T>
        <ProgressBar value={spent} max={spent + pendingTotal} color={t.success} />
        <Row style={{ justifyContent: 'space-between' }}>
          <View>
            <T variant="caption">Gastado</T>
            <T style={{ fontWeight: '700', color: t.success }}>{formatCLP(spent)}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T variant="caption">Por pagar ({totals?.pendingCount ?? 0})</T>
            <T style={{ fontWeight: '700', color: pendingTotal > 0 ? t.warning : t.text }}>{formatCLP(pendingTotal)}</T>
          </View>
        </Row>
        {totals?.pending.some((p) => !p.amount) && (
          <T variant="caption">Algunas cuentas no tienen monto aproximado; agrégalo para que el total sea exacto.</T>
        )}
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {FILTERS.map((f) => (
          <Chip key={f.id} label={f.label} selected={filter === f.id} onPress={() => setFilter(f.id)} />
        ))}
      </View>

      <Card>
        <T variant="subtitle">Mis gastos del mes</T>
        <T variant="caption">
          Toca uno para registrar o ver su pago. En cuentas y cuotas, el lápiz sirve para editarlas o crear el
          recordatorio por correo.
        </T>
        {visible.length === 0 ? (
          <Empty
            icon="checkmark-circle-outline"
            text={filter === 'pendientes' ? '¡Nada por pagar este mes!' : 'No hay nada que mostrar aquí.'}
          />
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {visible.map((x) => (
              <TileView key={x.key} tile={x} />
            ))}
          </View>
        )}
      </Card>

      <Row>
        <View style={{ flex: 1 }}>
          <Button title="Cuenta fija" kind="secondary" icon="add" onPress={() => router.push('/cuenta')} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Compra en cuotas" kind="secondary" icon="add" onPress={() => router.push('/cuota')} />
        </View>
      </Row>
    </Screen>
  );
}

function TileView({ tile }: { tile: Tile }) {
  const t = useTheme();
  const toneColor = { ok: t.success, warn: t.warning, danger: t.danger, muted: t.textSecondary }[tile.tone];
  return (
    <View style={{ width: '31.5%', minWidth: 96, flexGrow: 1, maxWidth: 200 }}>
      <Tap
        onPress={tile.open}
        onLongPress={tile.edit}
        accessibilityLabel={`${tile.name}, ${tile.status}`}
        style={{
          flex: 1,
          alignItems: 'center',
          gap: 4,
          paddingVertical: 12,
          paddingHorizontal: 6,
          borderRadius: 14,
          backgroundColor: t.background,
          borderWidth: 1.5,
          borderColor: tile.pending ? toneColor + '88' : 'transparent',
        }}>
        <CategoryIcon icon={tile.icon} color={tile.color} size={48} />
        <T numberOfLines={2} style={{ fontSize: 13, fontWeight: '600', textAlign: 'center' }}>
          {tile.name}
        </T>
        <T style={{ fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
          {tile.amount > 0 ? formatCLP(tile.amount) : '—'}
        </T>
        <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: toneColor + '1F' }}>
          <T numberOfLines={1} style={{ fontSize: 11, fontWeight: '600', color: toneColor }}>
            {tile.status}
          </T>
        </View>
        {tile.progress && (
          <View style={{ alignSelf: 'stretch', paddingHorizontal: 6 }}>
            <ProgressBar value={tile.progress.value} max={tile.progress.max} color={tile.color} />
          </View>
        )}
      </Tap>
      {tile.edit && (
        <Tap
          onPress={tile.edit}
          hitSlop={10}
          accessibilityLabel={`Editar ${tile.name}`}
          pressedScale={0.85}
          style={{
            position: 'absolute',
            top: 4,
            right: 4,
            width: 26,
            height: 26,
            borderRadius: 13,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: t.card,
          }}>
          <Ionicons name="pencil" size={13} color={t.textSecondary} />
        </Tap>
      )}
    </View>
  );
}
