import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Tap } from '@/components/ui';

import { useTheme } from '@/hooks/use-theme';

/** Botones flotantes: escanear boleta y "+" para registrar un gasto nuevo. */
export function AddButton({ categoryId }: { categoryId?: number } = {}) {
  const t = useTheme();
  const newExpense = () =>
    categoryId ? router.push({ pathname: '/gasto', params: { categoryId: String(categoryId) } }) : router.push('/gasto');
  const scan = () => {
    newExpense();
    router.push('/escanear');
  };
  return (
    <>
    <Tap
      accessibilityLabel="Escanear boleta"
      onPress={scan}
      pressedScale={0.88}
      style={[styles.fab, styles.small, { backgroundColor: t.card, borderColor: t.primary }]}>
      <Ionicons name="scan" size={24} color={t.primary} />
    </Tap>
    <Tap
      accessibilityLabel="Nuevo gasto"
      onPress={newExpense}
      pressedScale={0.88}
      style={[styles.fab, { backgroundColor: t.primary }]}>
      <Ionicons name="add" size={32} color={t.primaryText} />
    </Tap>
    </>
  );
}

const styles = StyleSheet.create({
  small: { bottom: 96, right: 26, width: 48, height: 48, borderRadius: 24, borderWidth: 1.5 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
});
