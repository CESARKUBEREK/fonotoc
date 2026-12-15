// Decisión del 15/12/2026: todo el sitio trata de usted (ES) y de «vous» (FR). Sin tuteo ni voseo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const list = (dir) => readdirSync(new URL(dir, root)).filter((f) => f.endsWith('.html')).map((f) => dir + f);
const palabra = (w) => new RegExp(`(?<![\\p{L}\\p{N}_./-])(?:${w})(?![\\p{L}\\p{N}_/-])`, 'giu');

const ES = palabra('tú|tu|tus|ti|te|contigo|tuy[oa]s?|vos|eres|sos|estás|vas|has|puedes|podés|quieres|querés|tienes|tenés|necesitas|necesitás|sabes|haces|vendes|ganas|recibes|eliges|compras tú|utilizas|usas|pagas|cobras|puedas|quieras|tengas|haz|elegí|pedí|acercá|escaneá|hacé|mirá|copiá|conviértete|acércate|escríbenos|cuéntanos|avísame');
const FR = palabra("tu|toi|ton|ta|tes|t['’](?:as|es)");
// Coincidencias válidas: sustantivos y el nombre francés de la página de seguimiento de La Poste.
const VALIDAS = /\bganas de\b|falta de ganas|Suivre vos envois/giu;

const texto = (p) => {
  const html = readFileSync(new URL(p, root), 'utf8');
  const atributos = [...html.matchAll(/(?:alt|title|placeholder|aria-label|content)="([^"]*)"/g)].map((m) => m[1]);
  const datos = [...html.matchAll(/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const cuerpo = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ¦ ');
  return [cuerpo, ...atributos, ...datos].join(' ¦ ').replace(VALIDAS, ' ');
};
const fallos = (paginas, re) => paginas.flatMap((p) => {
  const t = texto(p);
  return [...t.matchAll(re)].map((m) => `${p}: …${t.slice(Math.max(0, m.index - 30), m.index + 30).replace(/\s+/g, ' ')}…`);
});

test('español: ninguna página tutea ni usa voseo', () => {
  assert.deepEqual(fallos([...list('./'), ...list('blog/')], ES), []);
});

test('francés: ninguna página usa «tu»', () => {
  assert.deepEqual(fallos([...list('fr/'), ...list('fr/blog/')], FR), []);
});
