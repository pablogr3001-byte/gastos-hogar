import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';

import { DatabaseProvider } from '@/db/provider';

export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
      <DatabaseProvider>
        <Stack screenOptions={{ headerBackTitle: 'Volver' }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="gasto" options={{ presentation: 'modal', title: 'Gasto' }} />
          <Stack.Screen name="cuenta" options={{ presentation: 'modal', title: 'Cuenta fija' }} />
          <Stack.Screen name="cuota" options={{ presentation: 'modal', title: 'Compra en cuotas' }} />
          <Stack.Screen name="escanear" options={{ title: 'Escanear boleta' }} />
        </Stack>
        <StatusBar style="auto" />
      </DatabaseProvider>
    </ThemeProvider>
  );
}
