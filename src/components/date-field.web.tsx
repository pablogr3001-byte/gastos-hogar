import { createElement } from 'react';
import { View } from 'react-native';

import { Chip, Row, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { toISODate } from '@/lib/format';

/** Selector de fecha para el navegador (usa el calendario nativo del navegador). */
export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const t = useTheme();
  const today = toISODate(new Date());
  const yesterday = toISODate(new Date(Date.now() - 864e5));
  return (
    <View style={{ gap: 4 }}>
      <T variant="caption">{label}</T>
      <Row style={{ flexWrap: 'wrap' }}>
        {createElement('input', {
          type: 'date',
          value,
          onChange: (e: { target: { value: string } }) => e.target.value && onChange(e.target.value),
          style: {
            fontSize: 16,
            padding: 10,
            borderRadius: 10,
            border: `1px solid ${t.border}`,
            background: t.card,
            color: t.text,
          },
        })}
        <Chip label="Hoy" selected={value === today} onPress={() => onChange(today)} />
        <Chip label="Ayer" selected={value === yesterday} onPress={() => onChange(yesterday)} />
      </Row>
    </View>
  );
}
