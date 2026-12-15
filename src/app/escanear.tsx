import Ionicons from '@expo/vector-icons/Ionicons';
import { BarcodeScanningResult, CameraView, scanFromURLAsync, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Screen, T } from '@/components/ui';
import { goBack } from '@/lib/nav';
import { notify } from '@/lib/dialog';
import { useTheme } from '@/hooks/use-theme';
import { parseTimbre, TimbreData } from '@/lib/receipt';
import { setScanResult } from '@/lib/scan-store';

/**
 * Escáner de boletas: lee el timbre electrónico (código PDF417 al pie de la boleta)
 * con la cámara, o desde una foto de la galería. Siempre guarda también la foto.
 */
export default function ScanScreen() {
  const t = useTheme();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const [torch, setTorch] = useState(false);
  const handled = useRef(false);

  const finish = (timbre: TimbreData | null, imageUri: string | null) => {
    setScanResult({ timbre, imageUri });
    goBack();
  };

  const onScanned = async (r: BarcodeScanningResult) => {
    if (handled.current) return;
    const timbre = parseTimbre(r.data);
    if (!timbre) return; // código que no es un timbre del SII: seguir buscando
    handled.current = true;
    setBusy(true);
    let uri: string | null = null;
    try {
      const photo = await camera.current?.takePictureAsync({ quality: 0.6 });
      uri = photo?.uri ?? null;
    } catch {
      // Si la foto falla, igual usamos los datos del timbre.
    }
    finish(timbre, uri);
  };

  const takePhotoOnly = async () => {
    setBusy(true);
    try {
      const photo = await camera.current?.takePictureAsync({ quality: 0.6 });
      finish(null, photo?.uri ?? null);
    } catch (e) {
      setBusy(false);
      notify('No se pudo tomar la foto', String(e));
    }
  };

  const pickFromGallery = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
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
        'Adjunté la foto. Completa el monto a mano o intenta con una foto más nítida del código al pie de la boleta.',
      );
    }
    finish(timbre, uri);
  };

  if (!permission) return <Screen><ActivityIndicator /></Screen>;

  if (!permission.granted) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Escanear boleta' }} />
        <T>Para leer la boleta necesito usar la cámara.</T>
        <Button title="Permitir cámara" icon="camera" onPress={requestPermission} />
        <Button title="Elegir foto de la galería" icon="images" kind="secondary" onPress={pickFromGallery} />
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <Stack.Screen options={{ title: 'Escanear boleta' }} />
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: ['pdf417'] }}
        onBarcodeScanned={busy ? undefined : onScanned}
      />
      <View style={styles.guide} pointerEvents="none">
        <View style={styles.frame} />
        <Text style={styles.hint}>
          Apunta al código de barras grande al pie de la boleta (el timbre electrónico)
        </Text>
      </View>
      {busy && (
        <View style={styles.busy}>
          <ActivityIndicator size="large" color="#fff" />
        </View>
      )}
      <View style={styles.bar}>
        <Pressable style={styles.barBtn} onPress={pickFromGallery} disabled={busy}>
          <Ionicons name="images" size={26} color="#fff" />
          <Text style={styles.barText}>Galería</Text>
        </Pressable>
        <Pressable style={[styles.shutter, { borderColor: t.primary }]} onPress={takePhotoOnly} disabled={busy}>
          <Ionicons name="camera" size={30} color="#fff" />
        </Pressable>
        <Pressable style={styles.barBtn} onPress={() => setTorch((v) => !v)}>
          <Ionicons name={torch ? 'flash' : 'flash-off'} size={26} color="#fff" />
          <Text style={styles.barText}>Luz</Text>
        </Pressable>
      </View>
      <Text style={styles.footer}>Sin timbre: toca el botón del centro para guardar solo la foto</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  guide: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 16 },
  frame: { width: '85%', height: 140, borderWidth: 2, borderColor: '#ffffffcc', borderRadius: 12 },
  hint: { color: '#fff', textAlign: 'center', paddingHorizontal: 32, fontSize: 15 },
  busy: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#0008', alignItems: 'center', justifyContent: 'center' },
  bar: {
    position: 'absolute',
    bottom: 56,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  barBtn: { alignItems: 'center', gap: 4, width: 70 },
  barText: { color: '#fff', fontSize: 12 },
  shutter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    backgroundColor: '#ffffff33',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { position: 'absolute', bottom: 20, left: 0, right: 0, textAlign: 'center', color: '#ffffffaa', fontSize: 12 },
});
