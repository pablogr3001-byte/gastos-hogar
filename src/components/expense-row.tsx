import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { CategoryIcon, Row, T } from '@/components/ui';
import type { ExpenseRow as ExpenseRowType } from '@/db/queries';
import { formatCLP, formatDate } from '@/lib/format';

export function ExpenseRow({ e }: { e: ExpenseRowType }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/gasto', params: { id: String(e.id) } })}
      style={({ pressed }) => [{ paddingVertical: 8 }, pressed && { opacity: 0.6 }]}>
      <Row>
        <CategoryIcon icon={e.category_icon} color={e.category_color} />
        <View style={{ flex: 1 }}>
          <T numberOfLines={1}>{e.merchant || e.category_name}</T>
          <T variant="caption" numberOfLines={1}>
            {formatDate(e.date)} · {e.category_name}
            {e.payment_method ? ` · ${e.payment_method}` : ''}
          </T>
        </View>
        <T style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{formatCLP(e.amount)}</T>
      </Row>
    </Pressable>
  );
}
