// Decisión del 15/12/2026: no se promete la salida el mismo día. Plazo de envío: 2 días hábiles como máximo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const paginas = ['./', 'blog/', 'fr/', 'fr/blog/'].flatMap((d) => readdirSync(new URL(d, root)).filter((f) => f.endsWith('.html')).map((f) => d + f));
const leer = (p) => readFileSync(new URL(p, root), 'utf8').replace(/&nbsp;|[  ]/g, ' ');

test('ninguna página promete la salida el mismo día ni el envío en 24 h', () => {
  const prohibido = /14:00|avant 14 h|sale(n)? (hoy|ese mismo día|el mismo día)|(sale|salen|salida|envío) en 24 h|(expédi\w+|part(ent)?|départ) (le jour même|aujourd|sous 24|en 24)/iu;
  for (const p of paginas) assert.equal(leer(p).match(prohibido)?.[0], undefined, p);
});

test('condiciones de venta y política de envíos dan el mismo plazo', () => {
  for (const p of ['condiciones-generales-de-venta.html', 'politica-de-envios.html']) assert.match(leer(p), /en un máximo de 2 días hábiles desde el pago/, p);
  for (const p of ['fr/conditions-generales-de-vente.html', 'fr/politique-de-livraison.html']) assert.match(leer(p), /sous 2 jours ouvrés maximum après le paiement/, p);
});
