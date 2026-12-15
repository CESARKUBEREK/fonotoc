#!/usr/bin/env node
// Generador del sitio de Fonotap.
//
//   npm run generar          escribe las páginas publicadas a partir de src/
//   npm run generar:check    no escribe nada; falla si algo publicado no coincide con src/ + catálogo
//
// Qué hace:
//   1. Lee src/**/*.html (plantillas) y escribe la página con la misma ruta en la raíz del sitio.
//   2. Sustituye las marcas de precio por los importes de lib/catalogo-datos.js (ver MARCAS abajo).
//   3. Pone ?v=<huella del archivo> a cada CSS, JS e imagen propios, para que puedan guardarse
//      en caché un año sin que nadie vea versiones viejas.
//   4. Escribe js/catalogo.js (los productos para la página de pedido).
//   5. Calcula las huellas SHA-256 de los <script> en línea y las pone en la CSP de vercel.json.
//
// MARCAS (en cualquier parte de la plantilla, también en <title>, <meta> y JSON-LD):
//   {{precio:CÓDIGO}}         19,90 €            precio del producto
//   {{importe:CÓDIGO}}        19.90              para JSON-LD
//   {{unidad:CÓDIGO}}         11,63 €            precio por tarjeta de un pack
//   {{separado:CÓDIGO}}       59,70 €            lo que costaría por separado (campo «compara»)
//   {{ahorro:CÓDIGO}}         24,80 €            separado − precio
//   {{ahorro-pct:CÓDIGO}}     41                 ahorro en %, redondeado hacia abajo (nunca se exagera)
//   {{diferencia:A:B}}        15 €               precio de A − precio de B
//   {{extra:NOMBRE}}          9,90 €             EXTRAS del catálogo
//   {{testimonios:es|fr}}     <section>…         sección de testimonios (lib/testimonios-datos.js);
//                                                vacía mientras haya menos de MIN_TESTIMONIOS publicados
//   {{cabecera:es|fr}}        <header>…          cabecera común con menús (lib/plantilla.js)
//   {{pie:es|fr}}             <footer>…          pie común (lib/plantilla.js)
// Una marca desconocida detiene el generador.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { dirname, join, relative, resolve, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRODUCTOS, EXTRAS, ENVIO } from '../lib/catalogo-datos.js';
import { TESTIMONIOS, MIN_TESTIMONIOS, MAX_TESTIMONIOS } from '../lib/testimonios-datos.js';
import { seccionTestimonios } from '../lib/testimonios.js';
import { cabecera, pie } from '../lib/plantilla.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const SITE = 'https://fonotap.com';

// ---------- Importes ----------

/** 1990 → «19,90 €»; 5900 → «59 €» (como se escribe en la web, igual en español y en francés). */
export function euros(cents) {
  const whole = Math.floor(cents / 100);
  const rest = cents % 100;
  return (rest ? `${whole},${String(rest).padStart(2, '0')}` : String(whole)) + ' €';
}

function producto(code) {
  const p = PRODUCTOS[code];
  if (!p) throw new Error(`producto desconocido: ${code}`);
  return p;
}

function separado(code) {
  const p = producto(code);
  if (!p.compara) throw new Error(`el producto ${code} no tiene «compara» en el catálogo`);
  return p.compara.reduce((sum, [c, n]) => sum + producto(c).precio * n, 0);
}

const MARCAS = {
  precio: (c) => euros(producto(c).precio),
  importe: (c) => (producto(c).precio / 100).toFixed(2),
  unidad: (c) => euros(Math.round(producto(c).precio / producto(c).cards)),
  separado: (c) => euros(separado(c)),
  ahorro: (c) => euros(separado(c) - producto(c).precio),
  'ahorro-pct': (c) => String(Math.floor(((separado(c) - producto(c).precio) / separado(c)) * 100)),
  diferencia: (a, b) => euros(producto(a).precio - producto(b).precio),
  extra: (name) => {
    if (!(name in EXTRAS)) throw new Error(`extra desconocido: ${name}`);
    return euros(EXTRAS[name]);
  },
};

export function applyMarks(text, file = '', testimonios = TESTIMONIOS) {
  return text.replace(/\{\{([a-z-]+):([^}]+)\}\}/g, (m, kind, args) => {
    if (kind === 'testimonios') {
      const prefijo = '../'.repeat(file.split('/').length - 1);
      return seccionTestimonios(testimonios, { lang: args, min: MIN_TESTIMONIOS, max: MAX_TESTIMONIOS, root: ROOT, prefijo });
    }
    const fn = MARCAS[kind];
    if (!fn) throw new Error(`${file}: marca desconocida ${m}`);
    return fn(...args.split(':'));
  });
}

// ---------- Huellas de archivos (?v=) ----------

const hashCache = new Map();
function fileHash(abs) {
  if (!hashCache.has(abs)) hashCache.set(abs, createHash('sha256').update(readFileSync(abs)).digest('hex').slice(0, 10));
  return hashCache.get(abs);
}

// css/…, js/…, img/… con o sin «../», «/» o el dominio delante; quita el ?v= anterior.
const ASSET = /((?:https:\/\/fonotap\.com)?\/?(?:\.\.\/)*)((?:css|js|img)\/[A-Za-z0-9_\-./]+?\.(?:css|js|svg|webp|jpe?g|png|mp4|ico))(\?v=[A-Za-z0-9]+)?(?=["'\s)>,])/g;

export function versionAssets(html, pagePath, warn = () => {}) {
  const pageDir = posix.dirname(pagePath);
  return html.replace(ASSET, (m, prefix, path) => {
    const fromRoot = prefix.startsWith('https://') || prefix.startsWith('/');
    const rel = fromRoot ? path : posix.normalize(posix.join(pageDir, prefix + path));
    const abs = join(ROOT, rel);
    if (!existsSync(abs)) { warn(`${pagePath}: no existe ${rel}`); return m; }
    return `${prefix}${path}?v=${fileHash(abs)}`;
  });
}

// ---------- Páginas ----------

function listHtml(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) out.push(...listHtml(abs));
    else if (name.endsWith('.html')) out.push(abs);
  }
  return out.sort();
}

// Primero la cabecera y el pie (que llevan a su vez marcas de precio), después el resto.
export function applyLayout(html, pagePath) {
  return html.replace(/\{\{(cabecera|pie):([a-z]+)\}\}/g, (m, kind, lang) =>
    (kind === 'cabecera' ? cabecera : pie)(lang, pagePath, html));
}

// Enlaces relativos → ruta completa desde la raíz («tarifs.html» en fr/ → «/fr/tarifs.html»).
// Vercel sirve las portadas sin barra final (/fr, /blog, /fr/blog; «trailingSlash»: false en vercel.json).
// Desde /fr, un enlace relativo «blog/» llevaría a /blog, el español. Con la ruta completa no depende de la barra.
export function rutasAbsolutas(html, pagePath) {
  const base = new URL(pagePath, SITE + '/');
  return html.replace(/(<[a-z][^>]*?\s(?:href|src|poster)=")([^"]*)(")/gi, (m, antes, url, despues) => {
    if (!url || /^(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(url)) return m;
    const u = new URL(url.replace(/&amp;/g, '&'), base);
    const ruta = u.pathname.replace(/\/index\.html$/, '/').replace(/(.)\/$/, '$1');
    return antes + ruta + u.search.replace(/&/g, '&amp;') + u.hash + despues;
  });
}

export function renderPage(src, pagePath, warn) {
  return versionAssets(rutasAbsolutas(applyMarks(applyLayout(src, pagePath), pagePath), pagePath), pagePath, warn);
}

function catalogoJs() {
  const data = Object.fromEntries(Object.entries(PRODUCTOS).map(([code, p]) => [code, {
    price: p.precio, cards: p.cards, uses: p.uses,
    ...(p.cardUses ? { cardUses: p.cardUses } : {}), ...(p.custom ? { custom: true } : {}),
    ...(p.staff ? { staff: true } : {}), ...(p.shared ? { shared: true } : {}),
  }]));
  return '// GENERADO por scripts/build.mjs a partir de lib/catalogo-datos.js. No editar a mano.\n' +
    `window.FONOTAP_CATALOGO = ${JSON.stringify(data)};\n` +
    `window.FONOTAP_ENVIO = ${JSON.stringify(ENVIO)};\n`;
}

const INLINE_SCRIPT = /<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g;

function scriptHashes(pages) {
  const set = new Set();
  for (const html of pages) for (const m of html.matchAll(INLINE_SCRIPT)) {
    if (m[1].trim()) set.add(`'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  }
  return [...set].sort();
}

export function csp(hashes) {
  return [
    "default-src 'self'",
    `script-src 'self' ${hashes.join(' ')} https://js.stripe.com https://*.js.stripe.com`.replace(/\s+/g, ' '),
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://*.stripe.com https://*.supabase.co",
    "media-src 'self'",
    "connect-src 'self' https://api.stripe.com https://*.stripe.com https://*.js.stripe.com",
    "frame-src https://js.stripe.com https://*.js.stripe.com https://hooks.stripe.com https://*.stripe.com https://*.paypal.com",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    'upgrade-insecure-requests',
  ].join('; ');
}

function updateVercelJson(hashes) {
  const path = join(ROOT, 'vercel.json');
  const conf = JSON.parse(readFileSync(path, 'utf8'));
  const block = conf.headers.find((h) => h.source === '/(.*)' && !h.has);
  const header = block && block.headers.find((h) => h.key === 'Content-Security-Policy');
  if (!header) throw new Error('vercel.json: falta el encabezado Content-Security-Policy en "/(.*)"');
  header.value = csp(hashes);
  return JSON.stringify(conf, null, 2) + '\n';
}

export function build({ check = false, log = console.log } = {}) {
  const warnings = [];
  const outputs = new Map();
  // Primero los JS/CSS generados: sus huellas se usan en las páginas.
  outputs.set('js/catalogo.js', catalogoJs());
  writeIfChanged('js/catalogo.js', outputs.get('js/catalogo.js'), check);

  const rendered = [];
  for (const abs of listHtml(SRC)) {
    const pagePath = relative(SRC, abs).split('\\').join('/');
    const html = renderPage(readFileSync(abs, 'utf8'), pagePath, (w) => warnings.push(w));
    outputs.set(pagePath, html);
    rendered.push(html);
  }
  outputs.set('vercel.json', updateVercelJson(scriptHashes(rendered)));

  const changed = [];
  for (const [path, text] of outputs) if (writeIfChanged(path, text, check)) changed.push(path);
  for (const w of warnings) log(`aviso: ${w}`);
  return { changed, warnings, pages: rendered.length };
}

function writeIfChanged(path, text, check) {
  const abs = join(ROOT, path);
  const current = existsSync(abs) ? readFileSync(abs, 'utf8') : null;
  if (current === text) return false;
  if (!check) { mkdirSync(dirname(abs), { recursive: true }); writeFileSync(abs, text); }
  return true;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const { changed, pages } = build({ check });
  if (check) {
    if (changed.length) {
      console.error(`Estos archivos no coinciden con src/ y el catálogo. Ejecute «npm run generar»:\n  ${changed.join('\n  ')}`);
      process.exit(1);
    }
    console.log(`OK: ${pages} páginas al día.`);
  } else {
    console.log(changed.length ? `Actualizados (${changed.length}):\n  ${changed.join('\n  ')}` : `Sin cambios (${pages} páginas).`);
  }
}
