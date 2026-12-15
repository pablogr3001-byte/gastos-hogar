import { useFocusEffect } from 'expo-router';
import { useDb as useSQLiteContext } from '@/db/provider';
import { useCallback, useState } from 'react';
import { TextInput, View } from 'react-native';

import { Card, CategoryIcon, ProgressBar, Row, Screen, T } from '@/components/ui';
import { CategoryTotal, totalsByCategory, updateCategory } from '@/db/queries';
import { useTheme } from '@/hooks/use-theme';
import { formatCLP, monthKey, parseCLP } from '@/lib/format';

export default function BudgetScreen() {
  const db = useSQLiteContext();
  const t = useTheme();
  const month = monthKey(new Date());
  const [rows, setRows] = useState<CategoryTotal[]>([]);
  const [drafts, setDrafts] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    const r = await totalsByCategory(db, month);
    r.sort((a, b) => (b.budget ?? 0) - (a.budget ?? 0) || b.total - a.total);
    setRows(r);
  }, [db, month]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const commit = async (id: number) => {
    const text = drafts[id];
    if (text === undefined) return;
    const v = parseCLP(text);
    await updateCategory(db, id, { budget: v > 0 ? v : null });
    setDrafts((d) => {
      const { [id]: _, ...rest } = d;
      return rest;
    });
    load();
  };

  const budget = rows.reduce((s, c) => s + (c.budget ?? 0), 0);
  const spent = rows.filter((c) => c.budget).reduce((s, c) => s + c.total, 0);

  return (
    <Screen>
      <Card>
        <T variant="caption">Presupuesto mensual total</T>
        <T variant="amount">{formatCLP(budget)}</T>
        {budget > 0 && (
          <>
            <ProgressBar value={spent} max={budget} />
            <T variant="caption">
              Llevas {formatCLP(spent)} este mes en las categorías con presupuesto.
            </T>
          </>
        )}
      </Card>
      <T variant="caption">
        Escribe un límite mensual por categoría. Te mostraremos la barra en amarillo al llegar al 80% y en rojo si te pasas.
      </T>
      <Card>
        {rows.map((c) => (
          <View key={c.category_id} style={{ gap: 4, paddingVertical: 6 }}>
            <Row>
              <CategoryIcon icon={c.icon} color={c.color} size={28} />
              <T style={{ flex: 1 }}>{c.name}</T>
              <TextInput
                value={drafts[c.category_id] ?? (c.budget ? String(c.budget) : '')}
                onChangeText={(v) => setDrafts((d) => ({ ...d, [c.category_id]: v }))}
                onEndEditing={() => commit(c.category_id)}
                onBlur={() => commit(c.category_id)}
                placeholder="Sin límite"
                placeholderTextColor={t.textSecondary}
                keyboardType="number-pad"
                style={{
                  width: 110,
                  textAlign: 'right',
                  color: t.text,
                  borderBottomWidth: 1,
                  borderColor: t.border,
                  paddingVertical: 4,
                }}
              />
            </Row>
            {c.budget ? (
              <>
                <ProgressBar value={c.total} max={c.budget} />
                <T variant="caption">
                  {formatCLP(c.total)} de {formatCLP(c.budget)}
                </T>
              </>
            ) : null}
          </View>
        ))}
      </Card>
    </Screen>
  );
}
