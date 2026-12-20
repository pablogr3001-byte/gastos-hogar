import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useDb as useSQLiteContext, useDbRevision } from '@/db/provider';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, ScrollView, TextInput, View } from 'react-native';

import { AddButton } from '@/components/add-button';
import { ExpenseRow } from '@/components/expense-row';
import { Chip, Empty, MonthSwitcher, Row, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { Category, ExpenseRow as ExpenseRowType, listCategories, listExpenses, PAYMENT_METHODS } from '@/db/queries';
import { useTheme } from '@/hooks/use-theme';
import { formatCLP, monthKey } from '@/lib/format';

export default function MovementsScreen() {
  const db = useSQLiteContext();
  const revision = useDbRevision();
  const t = useTheme();
  const params = useLocalSearchParams<{ categoryId?: string; month?: string }>();

  const [month, setMonth] = useState<string | undefined>(params.month ?? monthKey(new Date()));
  const [categoryId, setCategoryId] = useState<number | undefined>(
    params.categoryId ? Number(params.categoryId) : undefined,
  );
  const [payment, setPayment] = useState<string | undefined>();
  const [search, setSearch] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [rows, setRows] = useState<ExpenseRowType[]>([]);

  // Si se llega desde Inicio tocando una categoría, aplicar ese filtro.
  useEffect(() => {
    if (params.categoryId) setCategoryId(Number(params.categoryId));
    if (params.month) setMonth(params.month);
  }, [params.categoryId, params.month]);

  const load = useCallback(async () => {
    if (revision < 0) return; // se vuelve a cargar cuando llegan datos de otro navegador
    const [cats, list] = await Promise.all([
      listCategories(db),
      listExpenses(db, { month, categoryId, paymentMethod: payment, search }),
    ]);
    setCategories(cats);
    setRows(list);
  }, [db, month, categoryId, payment, search, revision]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const total = rows.reduce((s, r) => s + r.amount, 0);

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <FlatList
        data={rows}
        keyExtractor={(e) => String(e.id)}
        contentContainerStyle={{ padding: Spacing.md, paddingBottom: 120 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: Spacing.sm, marginBottom: Spacing.sm }}>
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Buscar comercio, producto o nota"
              placeholderTextColor={t.textSecondary}
              clearButtonMode="while-editing"
              style={{
                borderWidth: 1,
                borderColor: t.border,
                backgroundColor: t.card,
                color: t.text,
                borderRadius: 10,
                padding: 12,
                fontSize: 16,
              }}
            />
            {month ? (
              <MonthSwitcher month={month} onChange={setMonth} />
            ) : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Row>
                <Chip
                  label={month ? 'Todo el historial' : 'Solo un mes'}
                  selected={!month}
                  onPress={() => setMonth(month ? undefined : monthKey(new Date()))}
                />
                {PAYMENT_METHODS.map((p) => (
                  <Chip key={p} label={p} selected={payment === p} onPress={() => setPayment(payment === p ? undefined : p)} />
                ))}
              </Row>
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Row>
                <Chip label="Todas" selected={!categoryId} onPress={() => setCategoryId(undefined)} />
                {categories.map((c) => (
                  <Chip
                    key={c.id}
                    label={c.name}
                    selected={categoryId === c.id}
                    onPress={() => setCategoryId(categoryId === c.id ? undefined : c.id)}
                  />
                ))}
              </Row>
            </ScrollView>
            <T variant="caption">
              {rows.length} {rows.length === 1 ? 'gasto' : 'gastos'} · Total {formatCLP(total)}
            </T>
          </View>
        }
        renderItem={({ item }) => <ExpenseRow e={item} />}
        ListEmptyComponent={<Empty icon="search" text="No hay gastos con estos filtros." />}
      />
      <AddButton categoryId={categoryId} />
    </View>
  );
}
