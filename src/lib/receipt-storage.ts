import { Directory, File, Paths } from 'expo-file-system';

/**
 * Copia la foto de la boleta a la carpeta de la app, para que no se pierda
 * si el usuario la borra de la galería. Devuelve la nueva ruta.
 */
export async function storeReceiptImage(uri: string): Promise<string> {
  const dir = new Directory(Paths.document, 'boletas');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase() || 'jpg';
  const dest = new File(dir, `boleta-${Date.now()}.${ext.length <= 4 ? ext : 'jpg'}`);
  await new File(uri).copy(dest);
  return dest.uri;
}

export function deleteReceiptImage(uri: string | null) {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // Si no se puede borrar no es grave: solo ocupa espacio.
  }
}

export function isPdf(uri: string | null): boolean {
  return !!uri && /\.pdf($|\?)/i.test(uri);
}

/** En el teléfono el comprobante se abre en la pantalla de la app. */
export async function openReceipt(uri: string) {
  const { router } = await import('expo-router');
  router.push({ pathname: '/boleta', params: { uri } });
}
