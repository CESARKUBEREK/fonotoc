// El sitemap coincide con las páginas: todas las indexables están, con los mismos idiomas que su <head>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const BASE = 'https://fonotap.com/';
const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const file = (url) => { const p = url.slice(BASE.length); return p.endsWith('.html') || /\.\w+$/.test(p) ? p : (p && p.replace(/\/$/, '') + '/') + 'index.html'; };
const alternates = (text, re) => [...text.matchAll(re)].map((m) => m[1] + ' ' + m[2]).sort();

const entries = new Map([...read('sitemap.xml').matchAll(/<url><loc>(.*?)<\/loc>([\s\S]*?)<\/url>/g)].map((m) => [file(m[1]), m[2]]));

test('sitemap: cada página existe, se puede indexar y lleva los idiomas de su <head>', () => {
  for (const [p, body] of entries) {
    assert.ok(existsSync(new URL(p, root)), p);
    const html = read(p);
    assert.doesNotMatch(html, /name="robots" content="[^"]*noindex/, p);
    assert.match(body, /<lastmod>\d{4}-\d\d-\d\d<\/lastmod>/, p);
    assert.deepEqual(
      alternates(body, /hreflang="([^"]+)" href="([^"]+)"\/>/g),
      alternates(html, /<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g), p);
  }
});

test('sitemap: no falta ninguna página indexable de src/', () => {
  for (const p of readdirSync(new URL('src/', root), { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.html'))) {
    if (!/name="robots" content="[^"]*noindex/.test(read('src/' + p))) assert.ok(entries.has(p), p);
  }
});

test('las direcciones declaradas a Google son las definitivas: sin barra final y sin redirección', () => {
  const todas = ['', 'blog/', 'fr/', 'fr/blog/'].flatMap((d) => readdirSync(new URL(d || './', root)).filter((f) => f.endsWith('.html')).map((f) => d + f));
  for (const p of ['sitemap.xml', ...todas]) {
    assert.equal(read(p).match(/https:\/\/fonotap\.com\/(?:fr\/blog|blog|fr)\/(?=["'<#?])/)?.[0], undefined, p);
  }
});
