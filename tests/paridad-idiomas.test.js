// Toda página en español tiene su versión francesa, y al revés. Excepciones: argentina.html (solo para ese
// mercado) y 404.html (una sola página con los dos idiomas).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const BASE = 'https://fonotap.com/';
const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const lista = (d) => readdirSync(new URL(d || './', root)).filter((f) => f.endsWith('.html') && !/^google[0-9a-f]+\.html$/.test(f)).map((f) => d + f);
const SOLO_ES = new Set(['argentina.html', '404.html']);
const archivo = (url) => { const p = url.slice(BASE.length); return p.endsWith('.html') || /\.\w+$/.test(p) ? p : (p && p.replace(/\/$/, '') + '/') + 'index.html'; };
// Dirección real en Vercel: las portadas van sin barra final (/fr, /blog, /fr/blog).
const servida = (p) => BASE + p.replace(/\/?index\.html$/, '');
const pareja = (p, lang) => {
  const m = read(p).match(new RegExp(`<link rel="alternate" hreflang="${lang}" href="([^"]+)">`));
  return m && archivo(m[1]);
};

test('cada página en español tiene versión francesa, que existe y enlaza de vuelta', () => {
  for (const p of [...lista(''), ...lista('blog/')].filter((f) => !SOLO_ES.has(f))) {
    const fr = pareja(p, 'fr');
    assert.ok(fr, `${p}: falta la versión francesa`);
    assert.ok(existsSync(new URL(fr, root)), `${p}: no existe ${fr}`);
    assert.equal(pareja(fr, 'es'), p, `${fr} no enlaza de vuelta`);
  }
});

test('cada página en francés tiene versión española', () => {
  for (const p of [...lista('fr/'), ...lista('fr/blog/')]) {
    const es = pareja(p, 'es');
    assert.ok(es, `${p}: falta la versión española`);
    assert.equal(pareja(es, 'fr'), p, `${es} no enlaza de vuelta`);
  }
});

test('los enlaces internos y sus anclas existen en todas las páginas', () => {
  for (const p of [...lista(''), ...lista('blog/'), ...lista('fr/'), ...lista('fr/blog/')]) {
    const html = read(p);
    for (const [, href] of html.matchAll(/<a [^>]*?href="([^"]+)"/g)) {
      if (/^(https?:|mailto:|tel:|wa\.me)/.test(href)) continue;
      const u = new URL(href.replace(/&amp;/g, '&'), servida(p));
      const ruta = u.pathname.slice(1);
      const destino = ['', 'blog', 'fr', 'fr/blog'].includes(ruta.replace(/\/$/, '')) ? archivo(BASE + (ruta && !ruta.endsWith('/') ? ruta + '/' : ruta)) : archivo(BASE + ruta);
      if (/^(api|t|n)\//.test(destino)) continue;
      assert.ok(existsSync(new URL(destino, root)), `${p} → ${href}`);
      // El espacio cliente crea sus secciones con JavaScript: ahí no se comprueban las anclas.
      if (u.hash && destino.endsWith('.html') && !/mi-cuenta|mon-compte/.test(destino)) assert.ok(read(destino).includes(`id="${decodeURIComponent(u.hash.slice(1))}"`), `${p} → ${href}: no existe el ancla`);
      const dentroFr = p.startsWith('fr/');
      if (dentroFr && !destino.startsWith('fr/') && !/hreflang="es"/.test(html.slice(0, html.indexOf(`href="${href}"`) + 200).slice(-260))) assert.fail(`${p} enlaza a una página en español: ${href}`);
    }
  }
});

test('imágenes, estilos y scripts cargan desde la dirección real de cada página', () => {
  for (const p of [...lista(''), ...lista('blog/'), ...lista('fr/'), ...lista('fr/blog/')]) {
    for (const [, url] of read(p).matchAll(/<(?:img|script|link|source|video)\b[^>]*?\s(?:src|href|poster)="([^"]+)"/g)) {
      if (/^(https?:|data:)/.test(url)) continue;
      assert.ok(existsSync(new URL(new URL(url, servida(p)).pathname.slice(1), root)), `${p} → ${url}`);
    }
  }
});
