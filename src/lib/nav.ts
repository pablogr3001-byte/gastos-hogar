import { router } from 'expo-router';

/** Vuelve a la pantalla anterior; si no hay (página abierta directo o recargada), va a Inicio. */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}
