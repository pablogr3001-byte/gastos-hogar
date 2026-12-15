import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, Pressable, View } from 'react-native';

import { Chip, Row, T } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, fromISODate, toISODate } from '@/lib/format';

/** Selector de fecha. Guarda y devuelve "AAAA-MM-DD". */
export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const t = useTheme();
  const today = toISODate(new Date());
  const yesterday = toISODate(new Date(Date.now() - 864e5));

  const openAndroid = () =>
    DateTimePickerAndroid.open({
      value: fromISODate(value),
      mode: 'date',
      onValueChange: (_e, d) => onChange(toISODate(d)),
    });

  return (
    <View style={{ gap: 4 }}>
      <T variant="caption">{label}</T>
      <Row style={{ flexWrap: 'wrap' }}>
        {Platform.OS === 'ios' ? (
          <DateTimePicker
            value={fromISODate(value)}
            mode="date"
            display="compact"
            locale="es-CL"
            onValueChange={(_e, d) => onChange(toISODate(d))}
          />
        ) : (
          <Pressable
            onPress={openAndroid}
            style={{ borderWidth: 1, borderColor: t.border, borderRadius: 10, padding: 10, backgroundColor: t.card }}>
            <T>{formatDate(value)}</T>
          </Pressable>
        )}
        <Chip label="Hoy" selected={value === today} onPress={() => onChange(today)} />
        <Chip label="Ayer" selected={value === yesterday} onPress={() => onChange(yesterday)} />
      </Row>
    </View>
  );
}
