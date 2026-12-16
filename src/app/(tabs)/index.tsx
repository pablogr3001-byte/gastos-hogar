import { router, useFocusEffect } from 'expo-router';
import { useDb as useSQLiteContext, useDbRevision } from '@/db/provider';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AddButton } from '@/components/add-button';
import { ExpenseRow } from '@/components/expense-row';
import { Card, CategoryIcon, Empty, MonthSwitcher, ProgressBar, Row, Screen, T } from '@/components/ui';
import {
  BillStatus,
  CategoryTotal,
  ExpenseRow as ExpenseRowType,
  getIncome,
  listBillStatus,
  listExpenses,
  monthTotal,
  totalsByCategory,
} from '@/db/queries';
import { useTheme } from '@/hooks/use-theme';
import { formatCLP, monthKey, shiftMonth } from '@/lib/format';

export default function HomeScreen() {
  const db = useSQLiteContext();
  const revision = useDbRevision();
  const t = useTheme();
  const [month, setMonth] = useState(monthKey(new Date()));
  const [total, setTotal] = useState(0);
  const [prevTotal, setPrevTotal] = useState(0);
  const [byCat, setByCat] = useState<CategoryTotal[]>([]);
  const [bills, setBills] = useState<BillStatus[]>([]);
  const [recent, setRecent] = useState<ExpenseRowType[]>([]);
  const [income, setIncome] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (revision < 0) return; // se vuelve a cargar cuando llegan datos de otro navegador
      let alive = true;
      (async () => {
        const [tot, prev, cats, b, r, inc] = await Promise.all([
          monthTotal(db, month),
          monthTotal(db, shiftMonth(month, -1)),
          totalsByCategory(db, month),
          listBillStatus(db, month),
          listExpenses(db, { month, limit: 5 }),
          getIncome(db, month),
        ]);
        setIncome(inc.amount);
        if (!alive) return;
        setTotal(tot);
        setPrevTotal(prev);
        setByCat(cats);
        setBills(b);
        setRecent(r);
      })();
      return () => {
        alive = false;
      };
    }, [db, month, revision]),
  );

  const budget = byCat.reduce((s, c) => s + (c.budget ?? 0), 0);
  const spent = byCat.filter((c) => c.total > 0);
  const maxCat = spent[0]?.total ?? 0;
  const pending = bills.filter((b) => b.paid_amount === null);
  const diff = total - prevTotal;

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <MonthSwitcher month={month} onChange={setMonth} />

        <Card>
          <T variant="caption">Gastado este mes</T>
          <T variant="amount">{formatCLP(total)}</T>
          {income > 0 && (
            <Pressable onPress={() => router.push('/presupuesto')}>
              <T style={{ color: income - total < 0 ? t.danger : t.success, fontWeight: '600' }}>
                Disponible del sueldo: {formatCLP(income - total)}
              </T>
            </Pressable>
          )}
          {budget > 0 && (
            <>
              <ProgressBar value={total} max={budget} />
              <T variant="caption">
                {total <= budget
                  ? `Quedan ${formatCLP(budget - total)} de ${formatCLP(budget)} presupuestados`
                  : `Te pasaste ${formatCLP(total - budget)} del presupuesto de ${formatCLP(budget)}`}
              </T>
            </>
          )}
          {prevTotal > 0 && (
            <T variant="caption" style={{ color: diff > 0 ? t.danger : t.success }}>
              {diff > 0 ? '▲' : '▼'} {formatCLP(Math.abs(diff))} vs. mes anterior ({formatCLP(prevTotal)})
            </T>
          )}
        </Card>

        {pending.length > 0 && (
          <Card>
            <T variant="subtitle">Por pagar</T>
            {pending.map((b) => (
              <Pressable key={b.id} onPress={() => router.push('/cuentas')}>
                <Row style={{ paddingVertical: 4 }}>
                  <CategoryIcon icon={b.category_icon} color={b.category_color} size={28} />
                  <T style={{ flex: 1 }}>{b.name}</T>
                  <T variant="caption">vence el {b.due_day}</T>
                </Row>
              </Pressable>
            ))}
          </Card>
        )}

        <Card>
          <T variant="subtitle">En qué se fue el dinero</T>
          {spent.length === 0 ? (
            <Empty icon="wallet-outline" text="Aún no hay gastos este mes. Toca + para registrar el primero." />
          ) : (
            spent.map((c) => (
              <Pressable
                key={c.category_id}
                onPress={() =>
                  router.push({ pathname: '/movimientos', params: { categoryId: String(c.category_id), month } })
                }>
                <View style={{ gap: 4, paddingVertical: 4 }}>
                  <Row>
                    <CategoryIcon icon={c.icon} color={c.color} size={28} />
                    <T style={{ flex: 1 }}>{c.name}</T>
                    <T style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{formatCLP(c.total)}</T>
                  </Row>
                  <ProgressBar value={c.total} max={maxCat} color={c.color} />
                </View>
              </Pressable>
            ))
          )}
        </Card>

        {recent.length > 0 && (
          <Card>
            <Row style={{ justifyContent: 'space-between' }}>
              <T variant="subtitle">Últimos gastos</T>
              <Pressable onPress={() => router.push('/movimientos')}>
                <T style={{ color: t.primary }}>Ver todos</T>
              </Pressable>
            </Row>
            {recent.map((e) => (
              <ExpenseRow key={e.id} e={e} />
            ))}
          </Card>
        )}
      </Screen>
      <AddButton />
    </View>
  );
}
