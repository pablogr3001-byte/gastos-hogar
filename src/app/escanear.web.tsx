import { scanFromURLAsync } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { Button, Card, Screen, T } from '@/components/ui';
import { notify } from '@/lib/dialog';
import { parseTimbre, TimbreData } from '@/lib/receipt';
import { setScanResult } from '@/lib/scan-store';

/**
 * Versión web del escáner: se toma o elige una foto de la boleta y se busca
 * el timbre electrónico (código PDF417) en la imagen.
 */
export default function ScanScreenWeb() {
  const [busy, setBusy] = useState(false);

  const handle = async (res: ImagePicker.ImagePickerResult) => {
    if (res.canceled || !res.assets[0]) return;
    const uri = res.assets[0].uri;
    setBusy(true);
    let timbre: TimbreData | null = null;
    try {
      const codes = await scanFromURLAsync(uri, ['pdf417']);
      for (const c of codes) {
        timbre = parseTimbre(c.data);
        if (timbre) break;
      }
    } catch {
      // Sin timbre legible: se adjunta solo la foto.
    }
    if (!timbre) {
      notify(
        'No encontré el timbre',
        'Adjunté la foto. Completa el monto a mano, o prueba con una foto más cerca y nítida del código al pie de la boleta.',
      );
    }
    setScanResult({ timbre, imageUri: uri });
    router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Escanear boleta' }} />
      <Card>
        <T variant="subtitle">Foto de la boleta</T>
        <T variant="caption">
          Saca la foto de cerca al código de barras grande al pie de la boleta (el timbre electrónico). La app lee
          el monto, la fecha y el RUT del comercio.
        </T>
      </Card>
      {busy ? (
        <ActivityIndicator size="large" />
      ) : (
        <>
          <Button
            title="Tomar foto"
            icon="camera"
            onPress={async () => handle(await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 }))}
          />
          <Button
            title="Elegir de la galería"
            icon="images"
            kind="secondary"
            onPress={async () =>
              handle(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 }))
            }
          />
        </>
      )}
    </Screen>
  );
}
