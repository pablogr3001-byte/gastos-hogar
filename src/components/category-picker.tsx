import { View } from 'react-native';

import { CategoryIcon, T, Tap } from '@/components/ui';
import type { Category } from '@/db/queries';
import { useTheme } from '@/hooks/use-theme';

/** Cuadrícula de categorías para elegir una. */
export function CategoryPicker({
  categories,
  value,
  onChange,
}: {
  categories: Category[];
  value: number | undefined;
  onChange: (id: number) => void;
}) {
  const t = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <T variant="caption">Categoría</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {categories.map((c) => {
          const selected = c.id === value;
          return (
            <Tap
              key={c.id}
              onPress={() => onChange(c.id)}
              accessibilityState={{ selected }}
              accessibilityLabel={c.name}
              style={{
                width: '23%',
                alignItems: 'center',
                gap: 4,
                paddingVertical: 8,
                borderRadius: 10,
                borderWidth: 1.5,
                borderColor: selected ? c.color : 'transparent',
                backgroundColor: selected ? c.color + '18' : t.card,
              }}>
              <CategoryIcon icon={c.icon} color={c.color} size={38} />
              <T variant="caption" numberOfLines={2} style={{ textAlign: 'center', color: t.text, fontSize: 11 }}>
                {c.name}
              </T>
            </Tap>
          );
        })}
      </View>
    </View>
  );
}
