// Cada artículo del blog tiene su propia portada: en el artículo, en el índice, en los datos estructurados y en redes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const ruta = (src) => src.replace(/^https:\/\/fonotap\.com\//, '').replace(/^(\.\.\/)+|^\//, '').replace(/\?.*$/, '');
const huella = (p) => createHash('sha256').update(readFileSync(new URL(p, root))).digest('hex');
const DIRS = ['blog/', 'fr/blog/'];
const articulos = DIRS.flatMap((d) => readdirSync(new URL(d, root)).filter((f) => f.endsWith('.html') && f !== 'index.html').map((f) => d + f));
const portada = (p) => ruta(read(p).match(/<figure class="fig"><img src="([^"]+)"[^>]*>/)[1]);
const unicas = (pares, que) => {
  const vistas = new Map();
  for (const [p, img] of pares) {
    assert.ok(existsSync(new URL(img, root)), `${p}: no existe ${img}`);
    const h = huella(img);
    assert.ok(!vistas.has(h), `${que} repetida en ${p} y ${vistas.get(h)}: ${img}`);
    vistas.set(h, p);
  }
};

test('blog: ninguna portada ni imagen para redes se repite', () => {
  unicas(articulos.map((p) => [p, portada(p)]), 'portada');
  unicas(articulos.map((p) => [p, ruta(read(p).match(/property="og:image" content="([^"]+)"/)[1])]), 'imagen para redes');
});

test('blog: ningún artículo repite una imagen en su texto', () => {
  for (const p of articulos) {
    const imgs = [...read(p).match(/<article[\s\S]*<\/article>/)[0].matchAll(/<img src="([^"]+)"/g)].map((m) => ruta(m[1]));
    assert.equal(new Set(imgs).size, imgs.length, p);
  }
});

test('blog: los índices y la portada del sitio muestran la portada de cada artículo', () => {
  for (const [indice, dir] of [['blog/index.html', 'blog/'], ['fr/blog/index.html', 'fr/blog/'], ['index.html', 'blog/'], ['fr/index.html', 'fr/blog/']]) {
    const fichas = [...read(indice).matchAll(/<a class="post-card" href="([^"]+)">\s*<div class="post-thumb"><img src="([^"]+)"/g)];
    const total = (read(indice).match(/class="post-card"/g) || []).length;
    assert.equal(fichas.length, total, `${indice}: hay artículos sin imagen`);
    for (const [, href, src] of fichas) assert.equal(ruta(src), portada(dir + href.split('/').pop()), `${indice} → ${href}`);
  }
});
