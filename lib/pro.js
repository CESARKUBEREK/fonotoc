// Fonotap Pro: reglas que no dependen de la base ni de Stripe (y que se prueban en tests/pro.test.js).
import { EXTRAS } from './catalogo-datos.js';
import { safeUrl } from './destinations.js';

// Planes que se venden. Importes en céntimos, IVA incluido (lib/catalogo-datos.js, EXTRAS).
// cards: tarjetas que cubre la cuota. Con más de 10, presupuesto.
export const PLANS = {
  pro_mensual: { amount: EXTRAS.pro_mes, interval: 'month', cards: 5, name: { es: 'Fonotap Pro, hasta 5 tarjetas (mensual)', fr: 'Fonotap Pro, jusqu’à 5 cartes (mensuel)' } },
  pro_anual: { amount: EXTRAS.pro_anio, interval: 'year', cards: 5, name: { es: 'Fonotap Pro, hasta 5 tarjetas (anual)', fr: 'Fonotap Pro, jusqu’à 5 cartes (annuel)' } },
  pro10_mensual: { amount: EXTRAS.pro10_mes, interval: 'month', cards: 10, name: { es: 'Fonotap Pro, hasta 10 tarjetas (mensual)', fr: 'Fonotap Pro, jusqu’à 10 cartes (mensuel)' } },
  pro10_anual: { amount: EXTRAS.pro10_anio, interval: 'year', cards: 10, name: { es: 'Fonotap Pro, hasta 10 tarjetas (anual)', fr: 'Fonotap Pro, jusqu’à 10 cartes (annuel)' } },
};

/**
 * ¿Se puede contratar este plan con las tarjetas del cliente? Devuelve null o un código de error.
 * status.cards falta mientras no esté aplicada la migración 20261216020000: entonces solo se vende
 * la cuota de 5, porque la base todavía no admite la de 10.
 */
export function planError(planId, status) {
  const plan = Object.hasOwn(PLANS, planId) ? PLANS[planId] : null;
  if (!plan) return 'invalid_plan';
  if (typeof status.cards !== 'number') return plan.cards > 5 ? 'plan_unavailable' : null;
  return status.cards > plan.cards ? 'too_many_cards' : null;
}

const fail = (code) => { const e = new Error(code); e.code = code; throw e; };
const clean = (v, max = 300) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');

/**
 * Contexto de una lectura de /t/<código>, sin datos personales:
 * canal (?n=1 en el chip, ?q=1 en el QR), tipo de teléfono y país (cabecera de Vercel).
 */
export function scanContext(url, headers) {
  const p = url.searchParams;
  const channel = p.get('n') === '1' ? 'nfc' : p.get('q') === '1' ? 'qr' : 'desconocido';
  const ua = headers.get('user-agent') || '';
  const device = /android/i.test(ua) ? 'android' : /iphone|ipad|ipod/i.test(ua) ? 'ios' : 'otro';
  const country = (headers.get('x-vercel-ip-country') || '').toUpperCase();
  return { channel, device, country: /^[A-Z]{2}$/.test(country) ? country : null };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Valida las franjas del destino programado: 6 como máximo, días 1–7 (lunes = 1), horas HH:MM
 * y un enlace web. Devuelve [{weekdays, start, end, url}] o lanza un Error con .code.
 */
export function cleanSchedules(items) {
  if (!Array.isArray(items)) fail('invalid_schedules');
  if (items.length > 6) fail('too_many');
  return items.map((raw) => {
    if (!raw || typeof raw !== 'object') fail('invalid_schedules');
    const weekdays = [...new Set((Array.isArray(raw.weekdays) ? raw.weekdays : []).map(Number))].filter((d) => Number.isInteger(d) && d >= 1 && d <= 7).sort();
    if (!weekdays.length) fail('missing_weekdays');
    const start = clean(raw.start, 5), end = clean(raw.end, 5);
    if (!TIME.test(start) || !TIME.test(end)) fail('invalid_time');
    if (start === end) fail('invalid_time');
    const url = safeUrl(clean(raw.url, 600));
    if (!url) fail('invalid_url');
    return { weekdays, start, end, url };
  });
}

export const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

/** Propone una dirección para la mini-página a partir del nombre del negocio. */
export function slugify(text) {
  return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
}

// Direcciones que no se pueden usar (rutas de la web o que se confunden con Fonotap).
const RESERVED = new Set(['admin', 'api', 'fonotap', 'fonotoc', 'pro', 'precios', 'tarifs', 'pedido', 'commande', 'cuenta', 'compte', 'login', 'soporte', 'support', 'contacto', 'contact', 'blog', 'help', 'ayuda', 'aide', 'www']);

/**
 * Valida la mini-página del negocio. Devuelve { slug, published, content } o lanza un Error con .code.
 * content: name (obligatorio), tagline, hours, address, phone, whatsapp, email, review_url, booking_url,
 * menu_url, instagram_url, links [{label, url}] (6 como máximo) y lang.
 */
export function cleanPage(input) {
  if (!input || typeof input !== 'object') fail('invalid_body');
  const slug = clean(input.slug, 40).toLowerCase();
  if (!SLUG.test(slug)) fail('invalid_slug');
  if (RESERVED.has(slug)) fail('slug_taken');
  const c = input.content && typeof input.content === 'object' ? input.content : {};
  const content = {};
  const name = clean(c.name, 80);
  if (!name) fail('missing_name');
  content.name = name;
  for (const [k, max] of [['tagline', 140], ['hours', 600], ['address', 200], ['phone', 40], ['whatsapp', 40]]) {
    const v = clean(c[k], max);
    if (v) content[k] = v;
  }
  const email = clean(c.email, 200);
  if (email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('invalid_email');
    content.email = email;
  }
  for (const k of ['review_url', 'booking_url', 'menu_url', 'instagram_url']) {
    const v = clean(c[k], 600);
    if (!v) continue;
    content[k] = safeUrl(v) || fail('invalid_url');
  }
  const links = Array.isArray(c.links) ? c.links : [];
  if (links.length > 6) fail('too_many');
  const cleanLinks = links.map((l) => ({ label: clean(l && l.label, 60), url: clean(l && l.url, 600) }))
    .filter((l) => l.label || l.url)
    .map((l) => ({ label: l.label || fail('missing_label'), url: safeUrl(l.url) || fail('invalid_url') }));
  if (cleanLinks.length) content.links = cleanLinks;
  content.lang = c.lang === 'fr' ? 'fr' : 'es';
  return { slug, published: input.published === true, content };
}

/** Todos los enlaces de una mini-página (para comprobar dominios bloqueados). */
export function pageUrls(content) {
  return [content.review_url, content.booking_url, content.menu_url, content.instagram_url, ...(content.links || []).map((l) => l.url)].filter(Boolean);
}

/** Estado de una suscripción de Stripe → estado propio (null: no cambia nada todavía). */
export function proStatusFromStripe(status) {
  if (status === 'active' || status === 'trialing') return 'active';
  if (status === 'past_due') return 'past_due';
  if (status === 'canceled' || status === 'unpaid' || status === 'incomplete_expired') return 'canceled';
  return null; // incomplete, paused…
}
