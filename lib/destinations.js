// Adónde lleva cada tarjeta. /t/<código> usa esto para redirigir.
// Devuelve una URL http(s), 'page' si Fonotap muestra una ficha propia (tarjetas de visita y de facturación)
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
  return handleFrom(value, /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)/i, /^[A-Za-z0-9._]{1,30}$/);
}

function handleFrom(value, urlRe, ok) {
  let v = String(value || '').trim();
  const m = v.match(urlRe);
  if (m) v = m[1];
  v = v.replace(/^@/, '');
  return ok.test(v) ? v : null;
}

// Redes sociales de la tarjeta de visita, en el orden en que se muestran.
// store: lo que se guarda (usuario o URL) a partir de lo que escribe el cliente; null si no vale.
// url: enlace del perfil; show: texto que se ve en la ficha.
const onHost = (re) => (v) => { const u = safeUrl(v); return u && re.test(new URL(u).hostname) ? u.replace(/^http:/, 'https:') : null; };
const path = (u) => String(u).replace(/^https?:\/\/[^/]+\//, '').replace(/\/$/, '');
export const SOCIAL = {
  linkedin:  { name: 'LinkedIn', store: linkedinUrl, url: (v) => v, show: (u) => path(u).replace(/^in\//, '') },
  x:         { name: 'X', store: (v) => handleFrom(v, /^(?:https?:\/\/)?(?:www\.)?(?:x|twitter)\.com\/([^/?#]+)/i, /^[A-Za-z0-9_]{1,15}$/),
               url: (h) => 'https://x.com/' + h, show: (h) => '@' + h },
  instagram: { name: 'Instagram', store: instagramHandle, url: (h) => 'https://www.instagram.com/' + h, show: (h) => '@' + h },
  facebook:  { name: 'Facebook', store: (v) => /^[A-Za-z0-9.]{5,50}$/.test(String(v).trim()) ? 'https://www.facebook.com/' + String(v).trim() : onHost(/(^|\.)(facebook|fb)\.com$/i)(v),
               url: (v) => v, show: path },
  tiktok:    { name: 'TikTok', store: (v) => handleFrom(v, /^(?:https?:\/\/)?(?:www\.)?tiktok\.com\/@([^/?#]+)/i, /^[A-Za-z0-9._]{2,24}$/),
               url: (h) => 'https://www.tiktok.com/@' + h, show: (h) => '@' + h },
  youtube:   { name: 'YouTube', store: (v) => /^@[A-Za-z0-9._-]{3,30}$/.test(String(v).trim()) ? 'https://www.youtube.com/' + String(v).trim() : onHost(/(^|\.)(youtube\.com|youtu\.be)$/i)(v),
               url: (v) => v, show: path },
};

/** Nombre y apellido de una ficha; las fichas antiguas solo tienen «name». */
export function personName(d = {}) {
  const first = d.first_name || '', last = d.last_name || '';
  if (first || last) return { first, last, full: `${first} ${last}`.trim() };
  const full = String(d.name || '').trim();
  const i = full.indexOf(' ');
  return i > 0 ? { first: full.slice(0, i), last: full.slice(i + 1), full } : { first: full, last: '', full };
}

/** Redes de la ficha en orden: [red, nombre, texto, URL]. Las fichas antiguas pueden traer «other_url» o «web». */
export function socialLinks(d = {}) {
  const out = [];
  for (const [kind, s] of Object.entries(SOCIAL)) {
    const v = d[kind] && s.store(d[kind]);
    if (v) out.push([kind, s.name, s.show(v), s.url(v)]);
  }
  const other = safeUrl(d.other_url || d.web);
  if (other) out.push(['other', d.other_label || 'Web', other.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), other]);
  return out;
}

export function destinationFor(use, data = {}) {
  switch (use) {
    case 'wifi':
      return null;
    case 'factura':
      return data.tax_id ? 'page' : null;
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
  // FN es obligatorio en el vCard: sin nombre, el de la empresa.
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${esc(p.full || data.company || data.email || data.phone || 'Contacto')}`, `N:${esc(p.last)};${esc(p.first)};;;`];
  if (data.company) lines.push(`ORG:${esc(data.company)}`);
  if (data.role) lines.push(`TITLE:${esc(data.role)}`);
  if (data.phone) lines.push(`TEL;TYPE=CELL:${esc(data.phone)}`);
  if (data.phone2) lines.push(`TEL;TYPE=WORK,VOICE:${esc(data.phone2)}`);
  if (data.email) lines.push(`EMAIL;TYPE=INTERNET:${esc(data.email)}`);
  if (data.address || data.postal_code || data.city || data.country) {
    lines.push(`ADR;TYPE=WORK:;;${esc(data.address)};${esc(data.city)};;${esc(data.postal_code)};${esc(data.country)}`);
  }
  const website = safeUrl(data.website);
  if (website) lines.push(`URL;TYPE=WORK:${esc(website)}`);
  let n = 0;
  for (const [kind, name, , url] of socialLinks(data)) {
    n++;
    lines.push(`item${n}.URL:${esc(url)}`, `item${n}.X-ABLabel:${esc(name)}`);
    if (kind !== 'other') lines.push(`X-SOCIALPROFILE;TYPE=${kind === 'x' ? 'twitter' : kind}:${esc(url)}`);
  }
  const booking = safeUrl(data.booking_url);
  if (booking) { n++; lines.push(`item${n}.URL:${esc(booking)}`, `item${n}.X-ABLabel:${esc(data.booking_label || 'Citas')}`); }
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
