import { Alert, Platform } from 'react-native';

/** Aviso simple que funciona en el teléfono y en el navegador. */
export function notify(title: string, message?: string) {
  if (Platform.OS === 'web') {
    window.alert(message ? `${title}\n\n${message}` : title);
  } else {
    Alert.alert(title, message);
  }
}

/** Pide confirmación antes de una acción (por ejemplo, eliminar). */
export function confirmAction(title: string, message: string, okLabel: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancelar', style: 'cancel' },
    { text: okLabel, style: 'destructive', onPress: onOk },
  ]);
}

/** Pide un texto. En Android no hay diálogo nativo de texto, así que no hace nada. */
export function promptText(title: string, initial: string, onOk: (value: string) => void) {
  if (Platform.OS === 'web') {
    const v = window.prompt(title, initial);
    if (v !== null) onOk(v);
  } else if (Platform.OS === 'ios') {
    Alert.prompt(title, undefined, (v) => onOk(v ?? ''), 'plain-text', initial);
  }
}
