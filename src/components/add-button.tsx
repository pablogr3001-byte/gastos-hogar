import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/** Botón flotante "+" para registrar un gasto nuevo. */
export function AddButton() {
  const t = useTheme();
  return (
    <Pressable
      accessibilityLabel="Nuevo gasto"
      onPress={() => router.push('/gasto')}
      style={({ pressed }) => [styles.fab, { backgroundColor: t.primary }, pressed && { opacity: 0.8 }]}>
      <Ionicons name="add" size={32} color={t.primaryText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
