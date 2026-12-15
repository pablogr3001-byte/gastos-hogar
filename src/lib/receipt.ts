import { Directory, File, Paths } from 'expo-file-system';

/**
 * Datos del Timbre Electrónico (TED) de una boleta o factura electrónica chilena (SII).
 * El timbre es el código PDF417 impreso al pie del documento; contiene un XML con:
 *   RE = RUT del emisor, TD = tipo de documento, F = folio, FE = fecha de emisión,
 *   MNT = monto total, IT1 = descripción del primer ítem.
 */
export type TimbreData = {
  rut: string;
  docType: string;
  folio: string;
  date: string; // AAAA-MM-DD
  amount: number;
  firstItem: string | null;
};

const DOC_TYPES: Record<string, string> = {
  '33': 'Factura electrónica',
  '34': 'Factura exenta electrónica',
  '39': 'Boleta electrónica',
  '41': 'Boleta exenta electrónica',
  '52': 'Guía de despacho',
  '61': 'Nota de crédito',
};

export function docTypeName(code: string): string {
  return DOC_TYPES[code] ?? `Documento tipo ${code}`;
}

function tag(xml: string, name: string): string | null {
  const m = xml.match(new RegExp(`<${name}>([^<]*)</${name}>`));
  return m ? decodeXml(m[1].trim()) : null;
}

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** Devuelve los datos del timbre o null si el código leído no es un timbre del SII. */
export function parseTimbre(raw: string): TimbreData | null {
  if (!raw.includes('<TED') || !raw.includes('<DD>')) return null;
  const dd = raw.slice(raw.indexOf('<DD>'), raw.indexOf('</DD>') + 5);
  const rut = tag(dd, 'RE');
  const folio = tag(dd, 'F');
  const date = tag(dd, 'FE');
  const amount = Number(tag(dd, 'MNT'));
  if (!rut || !folio || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !(amount >= 0)) return null;
  return {
    rut: rut.toUpperCase(),
    docType: tag(dd, 'TD') ?? '',
    folio,
    date,
    amount,
    firstItem: tag(dd, 'IT1'),
  };
}

/** "76123456-7" -> "76.123.456-7" */
export function formatRut(rut: string): string {
  const [body, dv] = rut.split('-');
  if (!dv) return rut;
  return `${body.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${dv}`;
}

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

/** Palabras clave de comercios chilenos frecuentes -> nombre de categoría por defecto. */
const KEYWORDS: [RegExp, string][] = [
  [/copec|shell|aramco|petrobras|terpel|enex/i, 'Combustible'],
  [/l[ií]der|jumbo|unimarc|tottus|santa isabel|acuenta|ekono|alvi|mayorista|supermercado/i, 'Supermercado'],
  [/enel|cge|chilquinta|saesa|frontel|luz/i, 'Luz'],
  [/aguas|essbio|esval|nuevosur|smapa/i, 'Agua'],
  [/metrogas|abastible|gasco|lipigas|gasvalpo/i, 'Gas'],
  [/vtr|movistar|entel|claro|wom|mundo|gtd|internet|fibra/i, 'Internet'],
  [/netflix|disney|spotify|hbo|max|prime video|paramount|apple tv|youtube/i, 'Plataformas de TV'],
  [/starbucks|juan valdez|caf[eé]|coffee/i, 'Café'],
  [/panader[ií]a|amasander[ií]a|\bpan\b/i, 'Pan'],
  [/feria|verduler[ií]a/i, 'Feria'],
  [/restaurant|restor[aá]n|sushi|pizza|burger|mcdonald|kfc|domino|sanguch|bar\b/i, 'Salidas a comer'],
  [/edificio|condominio|comunidad|gastos comunes|administraci[oó]n/i, 'Gastos comunes'],
];

export function categoryNameFromKeywords(text: string): string | null {
  for (const [re, name] of KEYWORDS) if (re.test(text)) return name;
  return null;
}
