/**
 * En el navegador la foto o el PDF llegan como un enlace temporal (blob:) que se pierde al recargar.
 * Las fotos se reducen a máximo 1200 px; los PDF se guardan tal cual (hasta 5 MB).
 * Ambos quedan como texto (data URL) dentro del gasto.
 */
const MAX_PDF_BYTES = 5 * 1024 * 1024;

function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export async function storeReceiptImage(uri: string): Promise<string> {
  if (uri.startsWith('data:') && uri.length < 400_000) return uri;
  const blob = await (await fetch(uri)).blob();
  if (blob.type === 'application/pdf') {
    if (blob.size > MAX_PDF_BYTES) throw new Error('El PDF pesa más de 5 MB.');
    return blobToDataURL(blob);
  }
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', 0.7);
  } catch {
    // Formato que el navegador no puede redimensionar: guardarlo tal cual si no es muy grande.
    if (blob.size > MAX_PDF_BYTES) throw new Error('El archivo pesa más de 5 MB.');
    return blobToDataURL(blob);
  }
}

export function deleteReceiptImage(_uri: string | null) {
  // Se guarda dentro del gasto; al borrar el gasto se borra el archivo.
}

export function isPdf(uri: string | null): boolean {
  return !!uri && (uri.startsWith('data:application/pdf') || /\.pdf($|\?)/i.test(uri));
}

/** Abre el comprobante en una pestaña nueva del navegador. */
export async function openReceipt(uri: string) {
  const blob = await (await fetch(uri)).blob();
  window.open(URL.createObjectURL(blob), '_blank');
}
