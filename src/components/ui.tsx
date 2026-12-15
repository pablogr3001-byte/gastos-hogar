import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextProps,
  View,
  ViewProps,
} from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { monthLabel, shiftMonth } from '@/lib/format';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function Screen({ children, scroll = true }: { children: React.ReactNode; scroll?: boolean }) {
  const t = useTheme();
  if (!scroll) {
    return <View style={[styles.screen, { backgroundColor: t.background }]}>{children}</View>;
  }
  return (
    <ScrollView
      style={{ backgroundColor: t.background }}
      contentContainerStyle={styles.screen}
      keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Card({ style, ...props }: ViewProps) {
  const t = useTheme();
  return (
    <View
      style={[styles.card, { backgroundColor: t.card, borderColor: t.border }, style]}
      {...props}
    />
  );
}

type Variant = 'title' | 'subtitle' | 'body' | 'caption' | 'amount';

export function T({ variant = 'body', style, ...props }: TextProps & { variant?: Variant; muted?: boolean }) {
  const t = useTheme();
  const color = props.muted || variant === 'caption' ? t.textSecondary : t.text;
  return <Text style={[styles[variant], { color }, style]} {...props} />;
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  disabled,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  icon?: IconName;
  disabled?: boolean;
}) {
  const t = useTheme();
  const bg = kind === 'primary' ? t.primary : kind === 'danger' ? t.danger : 'transparent';
  const fg = kind === 'secondary' ? t.primary : t.primaryText;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor: kind === 'secondary' ? t.primary : bg },
        (pressed || disabled) && { opacity: 0.6 },
      ]}>
      {icon && <Ionicons name={icon} size={18} color={fg} />}
      <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: Spacing.xs }}>
      <T variant="caption">{label}</T>
      <TextInput
        placeholderTextColor={t.textSecondary}
        style={[styles.input, { color: t.text, borderColor: t.border, backgroundColor: t.card }]}
        {...props}
      />
    </View>
  );
}

export function CategoryIcon({ icon, color, size = 36 }: { icon: string; color: string; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color + '22',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Ionicons name={icon as IconName} size={size * 0.55} color={color} />
    </View>
  );
}

export function ProgressBar({ value, max, color }: { value: number; max: number; color?: string }) {
  const t = useTheme();
  const ratio = max > 0 ? Math.min(value / max, 1) : 0;
  const over = max > 0 && value > max;
  const near = max > 0 && value / max >= 0.8;
  const fill = color ?? (over ? t.danger : near ? t.warning : t.success);
  return (
    <View style={[styles.track, { backgroundColor: t.border }]}>
      <View style={{ width: `${ratio * 100}%`, height: '100%', backgroundColor: fill, borderRadius: 4 }} />
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        { borderColor: selected ? t.primary : t.border, backgroundColor: selected ? t.primary : t.card },
      ]}>
      <Text style={{ color: selected ? t.primaryText : t.text, fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export function MonthSwitcher({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const t = useTheme();
  return (
    <View style={styles.monthRow}>
      <Pressable onPress={() => onChange(shiftMonth(month, -1))} hitSlop={12} accessibilityLabel="Mes anterior">
        <Ionicons name="chevron-back" size={24} color={t.primary} />
      </Pressable>
      <T variant="subtitle">{monthLabel(month)}</T>
      <Pressable onPress={() => onChange(shiftMonth(month, 1))} hitSlop={12} accessibilityLabel="Mes siguiente">
        <Ionicons name="chevron-forward" size={24} color={t.primary} />
      </Pressable>
    </View>
  );
}

export function Empty({ icon, text }: { icon: IconName; text: string }) {
  const t = useTheme();
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={40} color={t.textSecondary} />
      <T muted style={{ textAlign: 'center' }}>{text}</T>
    </View>
  );
}

export function Row({ style, ...props }: ViewProps) {
  return <View style={[styles.row, style]} {...props} />;
}

const styles = StyleSheet.create({
  screen: { padding: Spacing.md, gap: Spacing.md, paddingBottom: 120, flexGrow: 1 },
  card: { borderRadius: Radius, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.md, gap: Spacing.sm },
  title: { fontSize: 28, fontWeight: '700' },
  subtitle: { fontSize: 18, fontWeight: '600' },
  body: { fontSize: 16 },
  caption: { fontSize: 13 },
  amount: { fontSize: 32, fontWeight: '700', fontVariant: ['tabular-nums'] },
  button: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius,
    borderWidth: 1.5,
  },
  buttonText: { fontSize: 16, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12, fontSize: 16 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  empty: { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
});
