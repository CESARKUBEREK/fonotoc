// Adónde lleva cada tarjeta. /t/<código> usa esto para redirigir.
// Devuelve una URL http(s), 'page' si Fonotap muestra una ficha propia (tarjeta de visita)
// o null si la tarjeta no pasa por la web (Wi‑Fi y visita «contacto en el chip").

const NETWORKS = {
  Instagram: 'https://www.instagram.com/',
  TikTok: 'https://www.tiktok.com/@',
  Facebook: 'https://www.facebook.com/',
};

/** Convierte lo que escribió el cliente en una URL https segura, o null. */
export function safeUrl(value) {
  let v = String(value || '').trim();
  if (!v) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) {
    if (v.startsWith('@')) return null;
    if (!/^[^\s/]+\.[^\s]+/.test(v)) return null; // ni esquema ni dominio
    v = 'https://' + v;
  }
  let u;
  try { u = new URL(v); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password) return null;
  return u.toString();
}

export function destinationFor(use, data = {}) {
  switch (use) {
    case 'wifi':
      return null;
    case 'visita':
      return data.variant === 'chip' ? null : 'page';
    case 'whatsapp': {
      const digits = String(data.phone || '').replace(/\D/g, '');
      if (digits.length < 6) return null;
      const text = data.message ? '?text=' + encodeURIComponent(data.message) : '';
      return `https://wa.me/${digits}${text}`;
    }
    case 'resenas':
      return safeUrl(data.google)
        || (data.google ? 'https://www.google.com/maps/search/' + encodeURIComponent(data.google) : null);
    case 'redes': {
      // «@usuario» o «usuario» (sin barra ni www.) con una red conocida = perfil de esa red.
      const raw = String(data.url || '').trim();
      const base = NETWORKS[data.network];
      if (base && /^@?[\w.]+$/.test(raw) && !/^www\./i.test(raw)) return base + raw.replace(/^@/, '');
      return safeUrl(raw);
    }
    case 'reservas':
    case 'citas':
    case 'evento':
    case 'propinas':
      return safeUrl(data.url);
    default:
      return null;
  }
}

/** vCard 3.0 de la tarjeta de visita. */
export function vcard(data) {
  const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${esc(data.name)}`, `N:;${esc(data.name)};;;`];
  if (data.company) lines.push(`ORG:${esc(data.company)}`);
  if (data.role) lines.push(`TITLE:${esc(data.role)}`);
  if (data.phone) lines.push(`TEL;TYPE=CELL:${esc(data.phone)}`);
  if (data.email) lines.push(`EMAIL:${esc(data.email)}`);
  const web = safeUrl(data.web);
  if (web) lines.push(`URL:${esc(web)}`);
  lines.push('END:VCARD');
  return lines.join('\r\n') + '\r\n';
}
