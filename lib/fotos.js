// Foto de la ficha de la tarjeta de visita.
// El navegador la recorta en cuadrado y la convierte a JPEG (js/pedido.js, js/cuenta.js) y la envía
// como data URL. Aquí se comprueba que de verdad es un JPEG pequeño y se sube al almacenamiento
// público de Supabase (bucket «fonotap-fotos», ver supabase/migrations/20261206120000_fonotap_fotos_visita.sql).
// El nombre del archivo es aleatorio: la URL solo la conoce quien tiene la tarjeta.

export const BUCKET = 'fonotap-fotos';
export const MAX_PHOTO_BYTES = 400 * 1024;

const fail = (code) => { const e = new Error(code); e.code = code; throw e; };

/** data:image/jpeg;base64,… → Buffer. Lanza invalid_photo o photo_too_large. */
export function parsePhoto(dataUrl) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(dataUrl || ''));
  if (!m) fail('invalid_photo');
  if (m[1].length > Math.ceil(MAX_PHOTO_BYTES / 3) * 4) fail('photo_too_large');
  const buf = Buffer.from(m[1], 'base64');
  // Firma de un JPEG (FF D8 FF) y fin de imagen (FF D9).
  if (buf.length < 100 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff
      || buf[buf.length - 2] !== 0xff || buf[buf.length - 1] !== 0xd9) fail('invalid_photo');
  return buf;
}

/** Sube la foto y devuelve su URL pública. Lanza photo_upload_failed si el almacenamiento falla. */
export async function uploadPhoto(buf) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) fail('photo_upload_failed');
  const base = url.replace(/\/$/, '');
  const name = `${crypto.randomUUID()}.jpg`;
  const res = await fetch(`${base}/storage/v1/object/${BUCKET}/${name}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'image/jpeg', 'Cache-Control': '31536000', 'x-upsert': 'false' },
    body: buf,
  });
  if (!res.ok) {
    console.error('photo_upload_failed', res.status, (await res.text()).slice(0, 200));
    fail('photo_upload_failed');
  }
  return `${base}/storage/v1/object/public/${BUCKET}/${name}`;
}

/** Descarga la foto para meterla en el vCard (máx. 2 s). Devuelve { type, base64 } o null. */
export async function photoForVcard(photoUrl) {
  if (!photoUrl) return null;
  try {
    const res = await fetch(photoUrl, { signal: AbortSignal.timeout(2000) });
    if (!res.ok) return null;
    const type = (res.headers.get('content-type') || '').split(';')[0].trim();
    const kind = { 'image/jpeg': 'JPEG', 'image/png': 'PNG' }[type];
    if (!kind) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length && buf.length <= 1024 * 1024 ? { type: kind, base64: buf.toString('base64') } : null;
  } catch {
    return null;
  }
}
