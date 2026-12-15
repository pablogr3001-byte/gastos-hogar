import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/** Botones flotantes: escanear boleta y "+" para registrar un gasto nuevo. */
export function AddButton() {
  const t = useTheme();
  const scan = () => {
    router.push('/gasto');
    router.push('/escanear');
  };
  return (
    <>
    <Pressable
      accessibilityLabel="Escanear boleta"
      onPress={scan}
      style={({ pressed }) => [styles.fab, styles.small, { backgroundColor: t.card, borderColor: t.primary }, pressed && { opacity: 0.8 }]}>
      <Ionicons name="scan" size={24} color={t.primary} />
    </Pressable>
    <Pressable
      accessibilityLabel="Nuevo gasto"
      onPress={() => router.push('/gasto')}
      style={({ pressed }) => [styles.fab, { backgroundColor: t.primary }, pressed && { opacity: 0.8 }]}>
      <Ionicons name="add" size={32} color={t.primaryText} />
    </Pressable>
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
