import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import {
  Platform,
  Pressable,
  PressableProps,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextProps,
  View,
  ViewProps,
  ViewStyle,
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

/**
 * Botón "vivo": se achica un poco al tocarlo y, en el computador, se levanta al pasar
 * el mouse por encima. Úsalo para todo lo que se puede tocar.
 */
export function Tap({
  style,
  pressedScale = 0.95,
  ...props
}: Omit<PressableProps, 'style'> & { style?: ViewStyle | (ViewStyle | false | undefined)[]; pressedScale?: number }) {
  return (
    <Pressable
      accessibilityRole={props.accessibilityRole ?? 'button'}
      {...props}
      style={(state) => {
        const { pressed } = state;
        const hovered = (state as { hovered?: boolean }).hovered;
        return [
          webInteractive,
          style,
          hovered && !pressed && { transform: [{ scale: 1.03 }], ...webLift },
          pressed && { transform: [{ scale: pressedScale }], opacity: 0.85 },
          props.disabled && { opacity: 0.5 },
        ];
      }}
    />
  );
}

const webInteractive = (
  Platform.OS === 'web'
    ? { cursor: 'pointer', transitionProperty: 'transform, opacity, box-shadow', transitionDuration: '140ms' }
    : {}
) as ViewStyle;

const webLift = (Platform.OS === 'web' ? { boxShadow: '0 4px 12px rgba(0,0,0,0.12)' } : {}) as ViewStyle;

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
    <Tap
      onPress={onPress}
      disabled={disabled}
      pressedScale={0.97}
      style={[styles.button, { backgroundColor: bg, borderColor: kind === 'secondary' ? t.primary : bg }]}>
      {icon && <Ionicons name={icon} size={18} color={fg} />}
      <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
    </Tap>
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

/** Ícono de una categoría: un emoji (💡, 🛒, ☕…) sobre un círculo suave de su color. */
export function CategoryIcon({ icon, color, size = 36 }: { icon: string; color: string; size?: number }) {
  const isIonicon = /^[a-z0-9-]+$/.test(icon);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color + '26',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      {isIonicon ? (
        <Ionicons name={icon as IconName} size={size * 0.55} color={color} />
      ) : (
        <Text style={{ fontSize: size * 0.56, lineHeight: size * 0.72, textAlign: 'center' }}>{icon}</Text>
      )}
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
    <Tap
      onPress={onPress}
      accessibilityState={{ selected }}
      style={[
        styles.chip,
        { borderColor: selected ? t.primary : t.border, backgroundColor: selected ? t.primary : t.card },
      ]}>
      <Text style={{ color: selected ? t.primaryText : t.text, fontSize: 14, fontWeight: selected ? '600' : '400' }}>
        {label}
      </Text>
    </Tap>
  );
}

export function MonthSwitcher({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const t = useTheme();
  return (
    <View style={styles.monthRow}>
      <Tap
        onPress={() => onChange(shiftMonth(month, -1))}
        hitSlop={12}
        accessibilityLabel="Mes anterior"
        style={[styles.roundBtn, { backgroundColor: t.primary + '18' }]}>
        <Ionicons name="chevron-back" size={22} color={t.primary} />
      </Tap>
      <T variant="subtitle">{monthLabel(month)}</T>
      <Tap
        onPress={() => onChange(shiftMonth(month, 1))}
        hitSlop={12}
        accessibilityLabel="Mes siguiente"
        style={[styles.roundBtn, { backgroundColor: t.primary + '18' }]}>
        <Ionicons name="chevron-forward" size={22} color={t.primary} />
      </Tap>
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
  roundBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
