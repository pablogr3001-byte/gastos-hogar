import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Button, Card, CategoryIcon, MonthSwitcher, ProgressBar, Row, Screen, T } from '@/components/ui';
import { useDb, useDbRevision } from '@/db/provider';
import {
  CategoryTotal,
  ExpenseRow,
  getIncome,
  listExpenses,
  monthCommitments,
  MonthCommitments,
  setIncome,
  totalsByCategory,
  updateCategory,
} from '@/db/queries';
import { useTheme } from '@/hooks/use-theme';
import { formatCLP, formatDate, monthKey, monthLabel, parseCLP } from '@/lib/format';

function pct(part: number, whole: number): string {
  if (whole <= 0) return '–';
  const v = (part / whole) * 100;
  return `${v < 10 ? v.toFixed(1).replace('.', ',') : Math.round(v)}%`;
}

/**
 * Presupuesto como una cuenta bancaria: el sueldo del mes es el saldo inicial,
 * cada gasto registrado lo rebaja, y las cuentas por pagar muestran cómo quedará a fin de mes.
 */
export default function BudgetScreen() {
  const db = useDb();
  const revision = useDbRevision();
  const t = useTheme();
  const [month, setMonth] = useState(monthKey(new Date()));
  const [income, setIncomeState] = useState(0);
  const [inherited, setInherited] = useState(false);
  const [incomeDraft, setIncomeDraft] = useState<string | null>(null);
  const [cats, setCats] = useState<CategoryTotal[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [commit, setCommit] = useState<MonthCommitments | null>(null);
  const [editLimits, setEditLimits] = useState(false);
  const [limitDrafts, setLimitDrafts] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    if (revision < 0) return; // se vuelve a cargar cuando llegan datos de otro navegador
    const [inc, c, e, m] = await Promise.all([
      getIncome(db, month),
      totalsByCategory(db, month),
      listExpenses(db, { month }),
      monthCommitments(db, month),
    ]);
    setIncomeState(inc.amount);
    setInherited(inc.inherited);
    setCats(c);
    setExpenses(e.slice().reverse()); // más antiguo primero, como una cartola
    setCommit(m);
  }, [db, month, revision]);

  useFocusEffect(
    useCallback(() => {
      setIncomeDraft(null);
      load();
    }, [load]),
  );

  const saveIncome = async () => {
    if (incomeDraft === null) return;
    const v = parseCLP(incomeDraft);
    await setIncome(db, month, v > 0 ? v : 0);
    setIncomeDraft(null);
    load();
  };

  const saveLimit = async (id: number) => {
    const text = limitDrafts[id];
    if (text === undefined) return;
    const v = parseCLP(text);
    await updateCategory(db, id, { budget: v > 0 ? v : null });
    setLimitDrafts(({ [id]: _, ...rest }) => rest);
    load();
  };

  const spent = expenses.reduce((s, e) => s + e.amount, 0);
  const pending = commit?.pendingTotal ?? 0;
  const available = income - spent;
  const endOfMonth = available - pending;
  const used = cats.filter((c) => c.total > 0);

  let balance = income;

  return (
    <Screen>
      <MonthSwitcher
        month={month}
        onChange={(m) => {
          setIncomeDraft(null);
          setMonth(m);
        }}
      />

      {/* Sueldo */}
      <Card>
        <T variant="subtitle">Sueldo de {monthLabel(month).toLowerCase()}</T>
        <Row>
          <TextInput
            value={incomeDraft ?? (income ? String(income) : '')}
            onChangeText={setIncomeDraft}
            onSubmitEditing={saveIncome}
            onBlur={saveIncome}
            placeholder="Ingresa tu sueldo líquido"
            placeholderTextColor={t.textSecondary}
            keyboardType="number-pad"
            style={{
              flex: 1,
              fontSize: 22,
              fontWeight: '700',
              color: t.text,
              borderWidth: 1,
              borderColor: t.border,
              borderRadius: 10,
              padding: 10,
            }}
          />
          {incomeDraft !== null && <Button title="Guardar" onPress={saveIncome} />}
        </Row>
        <T variant="caption">
          {incomeDraft !== null && parseCLP(incomeDraft) > 0
            ? formatCLP(parseCLP(incomeDraft))
            : inherited
              ? 'Mismo sueldo del mes anterior. Cámbialo si este mes es distinto.'
              : 'Es el punto de partida: cada gasto que registras se descuenta de aquí.'}
        </T>
      </Card>

      {/* Saldo, como cuenta bancaria */}
      <Card>
        <T variant="subtitle">Saldo del mes</T>
        <Row style={{ justifyContent: 'space-between' }}>
          <T>Sueldo</T>
          <T style={{ fontVariant: ['tabular-nums'] }}>{formatCLP(income)}</T>
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <T>Gastos realizados ({expenses.length})</T>
          <T style={{ fontVariant: ['tabular-nums'], color: t.danger }}>−{formatCLP(spent)}</T>
        </Row>
        <View style={{ height: 1, backgroundColor: t.border }} />
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={{ fontWeight: '700' }}>Disponible hoy</T>
          <T variant="subtitle" style={{ color: available < 0 ? t.danger : t.success }}>
            {formatCLP(available)}
          </T>
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <T>Cuentas por pagar ({commit?.pendingCount ?? 0})</T>
          <T style={{ fontVariant: ['tabular-nums'], color: t.warning }}>−{formatCLP(pending)}</T>
        </Row>
        <View style={{ height: 1, backgroundColor: t.border }} />
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={{ fontWeight: '700' }}>Quedará a fin de mes</T>
          <T variant="subtitle" style={{ color: endOfMonth < 0 ? t.danger : t.text }}>
            {formatCLP(endOfMonth)}
          </T>
        </Row>
        {income > 0 && (
          <>
            <ProgressBar value={spent} max={income} />
            <T variant="caption">
              Has usado {pct(spent, income)} del sueldo
              {pending > 0 ? `; con lo que falta por pagar llegarás a ${pct(spent + pending, income)}` : ''}.
            </T>
          </>
        )}
      </Card>

      {/* Porcentaje por categoría */}
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="subtitle">En qué se va el sueldo</T>
          <Pressable onPress={() => setEditLimits((v) => !v)}>
            <T style={{ color: t.primary }}>{editLimits ? 'Listo' : 'Límites'}</T>
          </Pressable>
        </Row>
        {used.length === 0 && !editLimits && <T muted>Aún no hay gastos este mes.</T>}
        {(editLimits ? cats : used).map((c) => (
          <View key={c.category_id} style={{ gap: 4, paddingVertical: 4 }}>
            <Row>
              <CategoryIcon icon={c.icon} color={c.color} size={28} />
              <T style={{ flex: 1 }}>{c.name}</T>
              {editLimits ? (
                <TextInput
                  value={limitDrafts[c.category_id] ?? (c.budget ? String(c.budget) : '')}
                  onChangeText={(v) => setLimitDrafts((d) => ({ ...d, [c.category_id]: v }))}
                  onBlur={() => saveLimit(c.category_id)}
                  onSubmitEditing={() => saveLimit(c.category_id)}
                  placeholder="Sin límite"
                  placeholderTextColor={t.textSecondary}
                  keyboardType="number-pad"
                  style={{ width: 110, textAlign: 'right', color: t.text, borderBottomWidth: 1, borderColor: t.border, paddingVertical: 4 }}
                />
              ) : (
                <>
                  <T style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{formatCLP(c.total)}</T>
                  <T variant="caption" style={{ width: 48, textAlign: 'right' }}>
                    {pct(c.total, income || spent)}
                  </T>
                </>
              )}
            </Row>
            {!editLimits && <ProgressBar value={c.total} max={income || spent} color={c.color} />}
            {!editLimits && c.budget ? (
              <T variant="caption" style={{ color: c.total > c.budget ? t.danger : t.textSecondary }}>
                Límite {formatCLP(c.budget)} · {c.total > c.budget ? `te pasaste ${formatCLP(c.total - c.budget)}` : `quedan ${formatCLP(c.budget - c.total)}`}
              </T>
            ) : null}
          </View>
        ))}
        {!income && used.length > 0 && (
          <T variant="caption">Sin sueldo ingresado, el porcentaje es sobre el total gastado.</T>
        )}
      </Card>

      {/* Cartola */}
      <Card>
        <T variant="subtitle">Detalle del mes</T>
        <Row style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
          <T style={{ flex: 1 }}>Sueldo</T>
          <T style={{ color: t.success, fontVariant: ['tabular-nums'] }}>+{formatCLP(income)}</T>
          <T variant="caption" style={{ width: 90, textAlign: 'right' }}>{formatCLP(income)}</T>
        </Row>
        {expenses.map((e) => {
          balance -= e.amount;
          return (
            <Pressable
              key={e.id}
              onPress={() => router.push({ pathname: '/gasto', params: { id: String(e.id) } })}
              style={({ pressed }) => pressed && { opacity: 0.6 }}>
              <Row style={{ paddingVertical: 4 }}>
                <View style={{ flex: 1 }}>
                  <T numberOfLines={1}>{e.merchant || e.category_name}</T>
                  <T variant="caption">
                    {formatDate(e.date)} · {e.category_name}
                    {e.receipt_uri ? ' · con boleta' : ''}
                  </T>
                </View>
                <T style={{ color: t.danger, fontVariant: ['tabular-nums'] }}>−{formatCLP(e.amount)}</T>
                <T
                  variant="caption"
                  style={{ width: 90, textAlign: 'right', color: balance < 0 ? t.danger : t.textSecondary }}>
                  {formatCLP(balance)}
                </T>
              </Row>
            </Pressable>
          );
        })}
        {commit?.pending.map((p, i) => (
          <Row key={`p${i}`} style={{ paddingVertical: 4, opacity: 0.6 }}>
            <View style={{ flex: 1 }}>
              <T numberOfLines={1}>{p.name}</T>
              <T variant="caption">Por pagar · vence el {p.dueDay}</T>
            </View>
            <T style={{ color: t.warning, fontVariant: ['tabular-nums'] }}>−{formatCLP(p.amount)}</T>
            <T variant="caption" style={{ width: 90, textAlign: 'right' }} />
          </Row>
        ))}
        <T variant="caption">La última columna es el saldo después de cada gasto. Toca un gasto para verlo o editarlo.</T>
      </Card>
    </Screen>
  );
}
