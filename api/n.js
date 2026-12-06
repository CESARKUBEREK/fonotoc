// GET /n/<dirección> (reescrito a /api/n?slug=…) — mini-página del negocio de un cliente con Fonotap Pro.
// Solo se muestra si está publicada y el cliente tiene Pro vigente. Sin JavaScript (CSP del sitio).
// Nunca muestra reseñas de Google copiadas: solo un botón para dejar una.
import { getPublicPage, blockedDomains } from '../lib/db.js';
import { safeUrl } from '../lib/destinations.js';
import { classifyDestination } from '../lib/destinos-control.js';
import { SLUG } from '../lib/pro.js';

const T = {
  es: { missing: ['Página no disponible', 'Esta página no existe o ya no está publicada.'], call: 'Llamar', whatsapp: 'WhatsApp', email: 'Email',
    review: 'Dejar una reseña en Google', booking: 'Reservar', menu: 'Ver la carta', instagram: 'Instagram', hours: 'Horario', address: 'Dirección', madeWith: 'Página creada con' },
  fr: { missing: ['Page indisponible', 'Cette page n’existe pas ou n’est plus publiée.'], call: 'Appeler', whatsapp: 'WhatsApp', email: 'E-mail',
    review: 'Laisser un avis sur Google', booking: 'Réserver', menu: 'Voir la carte', instagram: 'Instagram', hours: 'Horaires', address: 'Adresse', madeWith: 'Page créée avec' },
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Content-Type': 'text/html; charset=utf-8' };

const STYLE = `:root{color-scheme:light dark;--bg:#FBF6EE;--card:#fff;--ink:#1A1714;--mute:#6E655D;--line:#ECE4D8;--tap:#D53A1F}
@media (prefers-color-scheme:dark){:root{--bg:#121010;--card:#1E1B19;--ink:#F4EEE6;--mute:#A89F96;--line:#2E2A27}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:460px;margin:0 auto;padding:0 0 40px}a{color:inherit}
.hero{background:var(--tap);color:#fff;padding:40px 24px 32px;border-radius:0 0 28px 28px}
@media(min-width:500px){.hero{margin-top:16px;border-radius:28px}}
h1{font-size:clamp(28px,8vw,36px);line-height:1.1;margin:0;overflow-wrap:anywhere}.hero p{margin:8px 0 0;opacity:.9}
.btns{display:grid;gap:10px;padding:20px}.btns a{display:block;text-align:center;padding:15px;border-radius:999px;border:1.5px solid var(--ink);text-decoration:none;font-weight:600}
.btns a.main{background:var(--tap);border-color:var(--tap);color:#fff}
.quick{display:flex;gap:10px;padding:20px 20px 0}.quick a{flex:1;text-align:center;padding:12px 4px;background:var(--card);border:1px solid var(--line);border-radius:16px;text-decoration:none;font-weight:600;font-size:14px}
section{margin:0 20px 14px;background:var(--card);border:1px solid var(--line);border-radius:20px;padding:16px 18px}
section h2{font-size:14px;margin:0 0 6px;color:var(--mute);font-weight:600}section p{margin:0;white-space:pre-line}
footer{text-align:center;color:var(--mute);font-size:13px;margin-top:24px}footer a{color:var(--tap);font-weight:700;text-decoration:none}
.card{margin:40px 20px;background:var(--card);border:1px solid var(--line);border-radius:24px;padding:28px;text-align:center}`;

function html(lang, title, inner) {
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><meta name="theme-color" content="#D53A1F"><title>${esc(title)}</title>
<link rel="icon" href="/img/icon.svg" type="image/svg+xml"><style>${STYLE}</style></head><body><main>${inner}
<footer>${esc(T[lang].madeWith)} <a href="https://fonotap.com/${lang === 'fr' ? 'fr/' : ''}">fonotap</a></footer></main></body></html>`;
}

/** HTML de la mini-página (exportado para las pruebas). blocked: dominios bloqueados por el equipo. */
export function renderPage(content, blocked = []) {
  const lang = content.lang === 'fr' ? 'fr' : 'es';
  const t = T[lang];
  const ok = (u) => { const s = safeUrl(u); return s && classifyDestination(s, blocked) !== 'blocked' ? s : null; };
  const tel = String(content.phone || '').replace(/[^\d+]/g, '');
  const wa = String(content.whatsapp || '').replace(/\D/g, '');
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(content.email || '') ? content.email : '';
  const quick = [
    tel && `<a href="tel:${esc(tel)}">${esc(t.call)}</a>`,
    wa.length >= 6 && `<a href="https://wa.me/${wa}" rel="noopener">${esc(t.whatsapp)}</a>`,
    email && `<a href="mailto:${esc(email)}">${esc(t.email)}</a>`,
  ].filter(Boolean);
  const link = (u, label, main) => { const s = ok(u); return s ? `<a${main ? ' class="main"' : ''} href="${esc(s)}" rel="noopener nofollow" target="_blank">${esc(label)}</a>` : ''; };
  const btns = [
    link(content.review_url, t.review, true), link(content.booking_url, t.booking), link(content.menu_url, t.menu),
    link(content.instagram_url, t.instagram), ...(content.links || []).map((l) => link(l.url, l.label)),
  ].filter(Boolean);
  const place = content.address ? `<a href="https://www.google.com/maps/search/${encodeURIComponent(content.address)}" rel="noopener" target="_blank">${esc(content.address)}</a>` : '';
  return html(lang, content.name || 'Fonotap', `<header class="hero"><h1>${esc(content.name)}</h1>${content.tagline ? `<p>${esc(content.tagline)}</p>` : ''}</header>
${quick.length ? `<nav class="quick">${quick.join('')}</nav>` : ''}
${btns.length ? `<nav class="btns">${btns.join('')}</nav>` : ''}
${content.hours ? `<section><h2>${esc(t.hours)}</h2><p>${esc(content.hours)}</p></section>` : ''}
${place ? `<section><h2>${esc(t.address)}</h2><p>${place}</p></section>` : ''}`);
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const slug = (url.searchParams.get('slug') || '').toLowerCase();
    const lang = /^fr\b/i.test(request.headers.get('accept-language') || '') ? 'fr' : 'es';
    const missing = () => new Response(html(lang, T[lang].missing[0], `<div class="card"><h1>${esc(T[lang].missing[0])}</h1><p>${esc(T[lang].missing[1])}</p></div>`), { status: 404, headers });
    if (!SLUG.test(slug)) return missing();
    let page;
    try {
      page = await getPublicPage(slug);
    } catch (e) {
      console.error('page_lookup_failed', e.message);
      return new Response(html(lang, 'Fonotap', `<div class="card"><h1>${esc(T[lang].missing[0])}</h1></div>`), { status: 503, headers });
    }
    if (!page) return missing();
    return new Response(renderPage(page.content || {}, await blockedDomains()), { status: 200, headers });
  },
};
