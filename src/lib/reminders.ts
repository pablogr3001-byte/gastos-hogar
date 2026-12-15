import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

if (Platform.OS !== 'web') Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const CHANNEL = 'vencimientos';

async function ensurePermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Vencimientos',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

/**
 * Programa un aviso mensual el día anterior al vencimiento, a las 10:00.
 * Usa un identificador fijo por cuenta, así al editarla se reemplaza el aviso anterior.
 */
export async function scheduleDueReminder(kind: 'bill' | 'installment', id: number, name: string, dueDay: number) {
  try {
    if (!(await ensurePermission())) return;
    const identifier = `${kind}-${id}`;
    await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
    // Días 29 a 31 no existen en todos los meses: se avisa el 28 como máximo.
    const day = Math.min(Math.max(dueDay - 1, 1), 28);
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title: `Mañana vence: ${name}`,
        body: dueDay - 1 > 28 ? `Vence el día ${dueDay}.` : 'Toca para registrar el pago.',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
        day,
        hour: 10,
        minute: 0,
        channelId: CHANNEL,
      },
    });
  } catch (e) {
    console.warn('No se pudo programar el recordatorio', e);
  }
}

export async function cancelDueReminder(kind: 'bill' | 'installment', id: number) {
  if (Platform.OS === 'web') return;
  await Notifications.cancelScheduledNotificationAsync(`${kind}-${id}`).catch(() => {});
}
