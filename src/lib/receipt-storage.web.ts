/**
 * En el navegador la foto llega como un enlace temporal (blob:) que se pierde al recargar.
 * La reducimos a máximo 1200 px y la guardamos como texto (data URL) junto al gasto.
 */
export async function storeReceiptImage(uri: string): Promise<string> {
  if (uri.startsWith('data:') && uri.length < 400_000) return uri;
  const blob = await (await fetch(uri)).blob();
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.7);
}

export function deleteReceiptImage(_uri: string | null) {
  // Se guarda dentro del gasto; al borrar el gasto se borra la foto.
}
