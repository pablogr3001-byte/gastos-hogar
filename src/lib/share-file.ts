import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { notify } from '@/lib/dialog';

/** Guarda un texto como archivo y abre el menú de compartir del teléfono. */
export async function shareTextFile(name: string, content: string, mimeType: string) {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(content);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name });
  } else {
    notify('Archivo listo', file.uri);
  }
}
