import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';

import { DATABASE_NAME, migrateDb } from '@/db/schema';

export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
      <SQLiteProvider databaseName={DATABASE_NAME} onInit={migrateDb}>
        <Stack screenOptions={{ headerBackTitle: 'Volver' }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="gasto" options={{ presentation: 'modal', title: 'Gasto' }} />
          <Stack.Screen name="cuenta" options={{ presentation: 'modal', title: 'Cuenta fija' }} />
          <Stack.Screen name="cuota" options={{ presentation: 'modal', title: 'Compra en cuotas' }} />
          <Stack.Screen name="escanear" options={{ title: 'Escanear boleta' }} />
        </Stack>
        <StatusBar style="auto" />
      </SQLiteProvider>
    </ThemeProvider>
  );
}
