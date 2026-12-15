import { scanFromURLAsync } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { Button, Card, Screen, T } from '@/components/ui';
import { goBack } from '@/lib/nav';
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
    await process(res.assets[0].uri);
  };

  /** Elegir cualquier archivo: foto o PDF (por ejemplo, la boleta que llegó por correo). */
  const pickFile = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*,application/pdf';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const uri = URL.createObjectURL(file);
      if (file.type === 'application/pdf') {
        setScanResult({ timbre: null, imageUri: uri });
        goBack();
        return;
      }
      await process(uri);
    };
    input.click();
  };

  const process = async (uri: string) => {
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
    goBack();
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
          <Button title="Subir archivo (foto o PDF)" icon="document-attach" kind="secondary" onPress={pickFile} />
          <T variant="caption">
            Con un PDF se guarda el archivo, pero el monto y la fecha hay que escribirlos a mano.
          </T>
        </>
      )}
    </Screen>
  );
}
