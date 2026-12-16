import { scanFromURLAsync } from 'expo-camera';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { Button, Card, Screen, T } from '@/components/ui';
import { notify } from '@/lib/dialog';
import { goBack } from '@/lib/nav';
import { parseTimbre, TimbreData } from '@/lib/receipt';
import { setScanResult } from '@/lib/scan-store';

/**
 * Abre el selector de archivos del navegador.
 * Con capture="environment", Safari del iPhone abre directo la cámara trasera.
 */
function chooseFile(accept: string, capture: boolean): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    if (capture) input.setAttribute('capture', 'environment');
    input.style.display = 'none';
    input.onchange = () => {
      resolve(input.files?.[0] ?? null);
      input.remove();
    };
    document.body.appendChild(input);
    input.click();
  });
}

/**
 * Versión web del escáner: se toma o elige una foto de la boleta y se busca
 * el timbre electrónico (código PDF417) en la imagen.
 */
export default function ScanScreenWeb() {
  const [busy, setBusy] = useState(false);

  const handleFile = async (file: File | null) => {
    if (!file) return;
    const uri = URL.createObjectURL(file);
    if (file.type === 'application/pdf') {
      setScanResult({ timbre: null, imageUri: uri });
      goBack();
      return;
    }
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
          <Button title="Tomar foto" icon="camera" onPress={async () => handleFile(await chooseFile('image/*', true))} />
          <Button
            title="Elegir de la galería"
            icon="images"
            kind="secondary"
            onPress={async () => handleFile(await chooseFile('image/*', false))}
          />
          <Button
            title="Subir archivo (foto o PDF)"
            icon="document-attach"
            kind="secondary"
            onPress={async () => handleFile(await chooseFile('image/*,application/pdf', false))}
          />
          <T variant="caption">
            Con un PDF se guarda el archivo, pero el monto y la fecha hay que escribirlos a mano.
          </T>
        </>
      )}
    </Screen>
  );
}
