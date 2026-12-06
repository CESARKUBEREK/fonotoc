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

/** LinkedIn: enlace del perfil o solo el usuario («ana-perez», «in/ana-perez»). */
export function linkedinUrl(value) {
  const v = String(value || '').trim().replace(/^@/, '');
  if (/^(in\/)?[\w-]{3,100}\/?$/i.test(v)) return 'https://www.linkedin.com/in/' + v.replace(/^in\//i, '').replace(/\/$/, '');
  const u = safeUrl(v);
  if (!u) return null;
  const h = new URL(u).hostname.toLowerCase();
  return h === 'linkedin.com' || h.endsWith('.linkedin.com') ? u.replace(/^http:/, 'https:') : null;
}

/** Instagram: devuelve solo el usuario (sin @), a partir de «@usuario», «usuario» o el enlace del perfil. */
export function instagramHandle(value) {
  let v = String(value || '').trim();
  const m = v.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)/i);
  if (m) v = m[1];
  v = v.replace(/^@/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(v) ? v : null;
}

/** Nombre y apellido de una ficha; las fichas antiguas solo tienen «name». */
export function personName(d = {}) {
  const first = d.first_name || '', last = d.last_name || '';
  if (first || last) return { first, last, full: `${first} ${last}`.trim() };
  const full = String(d.name || '').trim();
  const i = full.indexOf(' ');
  return i > 0 ? { first: full.slice(0, i), last: full.slice(i + 1), full } : { first: full, last: '', full };
}

/** Enlaces de la ficha en orden: [tipo, etiqueta propia o null, URL]. */
export function profileLinks(d = {}) {
  const out = [];
  const li = d.linkedin && linkedinUrl(d.linkedin);
  if (li) out.push(['linkedin', null, li]);
  const ig = d.instagram && instagramHandle(d.instagram);
  if (ig) out.push(['instagram', '@' + ig, 'https://www.instagram.com/' + ig]);
  const other = safeUrl(d.other_url || d.web); // «web»: fichas anteriores a diciembre de 2026
  if (other) out.push(['other', d.other_label || null, other]);
  return out;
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

/**
 * vCard 3.0 de la tarjeta de visita. photo: { type: 'JPEG', base64 } opcional.
 * Las líneas largas se pliegan a 75 octetos, como pide la norma (la foto en base64 lo necesita).
 */
export function vcard(data, photo = null) {
  const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const p = personName(data);
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${esc(p.full)}`, `N:${esc(p.last)};${esc(p.first)};;;`];
  if (data.company) lines.push(`ORG:${esc(data.company)}`);
  if (data.role) lines.push(`TITLE:${esc(data.role)}`);
  if (data.phone) lines.push(`TEL;TYPE=CELL:${esc(data.phone)}`);
  if (data.email) lines.push(`EMAIL;TYPE=INTERNET:${esc(data.email)}`);
  profileLinks(data).forEach(([kind, label, url], i) => {
    const name = kind === 'linkedin' ? 'LinkedIn' : kind === 'instagram' ? 'Instagram' : label || 'Web';
    lines.push(`item${i + 1}.URL:${esc(url)}`, `item${i + 1}.X-ABLabel:${esc(name)}`);
    if (kind !== 'other') lines.push(`X-SOCIALPROFILE;TYPE=${kind}:${esc(url)}`);
  });
  if (photo && photo.base64) lines.push(`PHOTO;ENCODING=b;TYPE=${photo.type || 'JPEG'}:${photo.base64}`);
  lines.push('END:VCARD');
  return lines.map(fold).join('\r\n') + '\r\n';
}

function fold(line) {
  const bytes = Buffer.from(line, 'utf8');
  if (bytes.length <= 75) return line;
  const parts = [];
  let chunk = '', size = 0, limit = 75;
  for (const ch of line) {
    const n = Buffer.byteLength(ch, 'utf8');
    if (size + n > limit) { parts.push(chunk); chunk = ''; size = 0; limit = 74; }
    chunk += ch; size += n;
  }
  parts.push(chunk);
  return parts.join('\r\n ');
}
