import { router, useFocusEffect } from 'expo-router';
import { useDb as useSQLiteContext } from '@/db/provider';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Card, CategoryIcon, Empty, MonthSwitcher, ProgressBar, Row, Screen, T } from '@/components/ui';
import {
  BillStatus,
  InstallmentStatus,
  listBillStatus,
  listInstallmentStatus,
  monthCommitments,
  MonthCommitments,
} from '@/db/queries';
import { useTheme } from '@/hooks/use-theme';
import { openCalendarReminder } from '@/lib/calendar-reminder';
import { formatCLP, monthKey } from '@/lib/format';

export default function BillsScreen() {
  const db = useSQLiteContext();
  const t = useTheme();
  const [month, setMonth] = useState(monthKey(new Date()));
  const [bills, setBills] = useState<BillStatus[]>([]);
  const [installments, setInstallments] = useState<InstallmentStatus[]>([]);
  const [totals, setTotals] = useState<MonthCommitments | null>(null);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const [b, i, tot] = await Promise.all([
          listBillStatus(db, month),
          listInstallmentStatus(db, month),
          monthCommitments(db, month),
        ]);
        setTotals(tot);
        setBills(b);
        setInstallments(i.filter((x) => x.paid_count < x.total_count || x.paid_this_month > 0));
      })();
    }, [db, month]),
  );

  const isCurrent = month === monthKey(new Date());
  const today = new Date().getDate();
  return (
    <Screen>
      <MonthSwitcher month={month} onChange={setMonth} />
      {totals && totals.paidCount + totals.pendingCount > 0 && (
        <Card>
          <T variant="caption">Cuentas y cuotas del mes</T>
          <T variant="amount">{formatCLP(totals.paidTotal + totals.pendingTotal)}</T>
          <ProgressBar
            value={totals.paidTotal}
            max={totals.paidTotal + totals.pendingTotal}
            color={t.success}
          />
          <Row style={{ justifyContent: 'space-between' }}>
            <View>
              <T variant="caption">Pagado ({totals.paidCount})</T>
              <T style={{ fontWeight: '700', color: t.success }}>{formatCLP(totals.paidTotal)}</T>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T variant="caption">Por pagar ({totals.pendingCount})</T>
              <T style={{ fontWeight: '700', color: totals.pendingTotal > 0 ? t.warning : t.text }}>
                {formatCLP(totals.pendingTotal)}
              </T>
            </View>
          </Row>
          {totals.pending.some((p) => !p.amount) && (
            <T variant="caption">Algunas cuentas no tienen monto aproximado; agrégalo para que el total sea exacto.</T>
          )}
        </Card>
      )}

      {(bills.length > 0 || installments.length > 0) && (
        <Card>
          <Row>
            <Ionicons name="mail-outline" size={20} color={t.primary} />
            <T variant="subtitle">Recordatorios por correo</T>
          </Row>
          <T variant="caption">
            Toca el sobre de cada cuenta o cuota para crear un recordatorio mensual en Google Calendar. Para que te llegue
            por correo, en Google Calendar elige la notificación "Correo, 1 día antes".
          </T>
        </Card>
      )}

      <Card>
        <T variant="subtitle">Cuentas fijas</T>
        {bills.length === 0 && (
          <Empty icon="calendar-outline" text="Agrega tus cuentas de cada mes: luz, agua, gas, internet, gastos comunes..." />
        )}
        {bills.map((b) => {
          const paid = b.paid_amount !== null;
          const overdue = !paid && isCurrent && today > b.due_day;
          return (
            <Row key={b.id} style={{ paddingVertical: 6 }}>
              <Pressable onPress={() => router.push({ pathname: '/cuenta', params: { id: String(b.id) } })}>
                <CategoryIcon icon={b.category_icon} color={b.category_color} />
              </Pressable>
              <Pressable
                style={{ flex: 1 }}
                onPress={() => router.push({ pathname: '/cuenta', params: { id: String(b.id) } })}>
                <T>{b.name}</T>
                <T variant="caption" style={overdue ? { color: t.danger } : undefined}>
                  {paid
                    ? `Pagada · ${formatCLP(b.paid_amount ?? 0)}`
                    : `${overdue ? 'Vencida' : 'Vence'} el día ${b.due_day}${
                        b.amount_estimate ? ` · aprox. ${formatCLP(b.amount_estimate)}` : ''
                      }`}
                </T>
              </Pressable>
              <Pressable
                hitSlop={8}
                accessibilityLabel={`Recordatorio por correo de ${b.name}`}
                onPress={() => openCalendarReminder({ name: b.name, dueDay: b.due_day, amount: b.amount_estimate })}>
                <Ionicons name="mail-outline" size={22} color={t.textSecondary} />
              </Pressable>
              {paid ? (
                <Pressable
                  onPress={() =>
                    b.paid_expense_id &&
                    router.push({ pathname: '/gasto', params: { id: String(b.paid_expense_id) } })
                  }>
                  <T style={{ color: t.success, fontWeight: '600' }}>✓</T>
                </Pressable>
              ) : (
                <Pressable onPress={() => router.push({ pathname: '/gasto', params: { billId: String(b.id) } })}>
                  <T style={{ color: t.primary, fontWeight: '600' }}>Pagar</T>
                </Pressable>
              )}
            </Row>
          );
        })}
        <Button title="Agregar cuenta fija" kind="secondary" icon="add" onPress={() => router.push('/cuenta')} />
      </Card>

      <Card>
        <T variant="subtitle">Compras en cuotas</T>
        {installments.length === 0 && (
          <Empty icon="card-outline" text="Registra tus compras en cuotas (tiendas, vehículo) para saber cuánto te queda." />
        )}
        {installments.map((i) => {
          const left = i.total_count - i.paid_count;
          return (
            <View key={i.id} style={{ gap: 4, paddingVertical: 6 }}>
              <Row>
                <Pressable onPress={() => router.push({ pathname: '/cuota', params: { id: String(i.id) } })}>
                  <CategoryIcon icon={i.category_icon} color={i.category_color} />
                </Pressable>
                <Pressable
                  style={{ flex: 1 }}
                  onPress={() => router.push({ pathname: '/cuota', params: { id: String(i.id) } })}>
                  <T>{i.name}</T>
                  <T variant="caption">
                    {i.paid_count} de {i.total_count} pagadas · {formatCLP(i.amount)} c/u · día {i.due_day}
                  </T>
                  <T variant="caption">Te quedan {formatCLP(left * i.amount)}</T>
                </Pressable>
                {left > 0 && (
                  <Pressable
                    hitSlop={8}
                    accessibilityLabel={`Recordatorio por correo de ${i.name}`}
                    onPress={() =>
                      openCalendarReminder({ name: i.name, dueDay: i.due_day, amount: i.amount, remaining: left })
                    }>
                    <Ionicons name="mail-outline" size={22} color={t.textSecondary} />
                  </Pressable>
                )}
                {i.paid_this_month > 0 ? (
                  <T style={{ color: t.success, fontWeight: '600' }}>✓</T>
                ) : left > 0 ? (
                  <Pressable
                    onPress={() => router.push({ pathname: '/gasto', params: { installmentId: String(i.id) } })}>
                    <T style={{ color: t.primary, fontWeight: '600' }}>Pagar</T>
                  </Pressable>
                ) : null}
              </Row>
              <ProgressBar value={i.paid_count} max={i.total_count} color={i.category_color} />
            </View>
          );
        })}
        <Button title="Agregar compra en cuotas" kind="secondary" icon="add" onPress={() => router.push('/cuota')} />
      </Card>
    </Screen>
  );
}
