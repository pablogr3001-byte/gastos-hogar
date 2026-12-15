import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

/** Muestra la foto del comprobante en pantalla completa. */
export default function ReceiptImageScreen() {
  const { uri } = useLocalSearchParams<{ uri: string }>();
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <Stack.Screen options={{ title: 'Comprobante' }} />
      <Image source={{ uri }} style={{ flex: 1 }} contentFit="contain" />
    </View>
  );
}
