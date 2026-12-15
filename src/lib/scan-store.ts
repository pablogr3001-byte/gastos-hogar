import type { TimbreData } from '@/lib/receipt';

/**
 * Resultado del escáner, guardado en memoria para que el formulario de gasto
 * lo recoja al volver a mostrarse.
 */
export type ScanResult = { timbre: TimbreData | null; imageUri: string | null };

let pending: ScanResult | null = null;

export function setScanResult(r: ScanResult) {
  pending = r;
}

export function takeScanResult(): ScanResult | null {
  const r = pending;
  pending = null;
  return r;
}
