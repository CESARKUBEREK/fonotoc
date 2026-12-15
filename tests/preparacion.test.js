// Productos en preparación (15/12/2026): páginas de aviso, sin venta, y formulario «Avísenme».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseContact, PREPARACION } from '../api/contact.js';
import { PRODUCTOS } from '../lib/catalogo-datos.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const PAGINAS = {
  vuelvo: ['vuelvo-enseguida.html', 'fr/je-reviens.html'],
  siempre: ['lo-de-siempre.html', 'fr/comme-d-habitude.html'],
  factura: ['tarjeta-de-facturacion.html', 'fr/carte-de-facturation.html'],
  argentina: ['argentina.html'],
};

test('aviso: guarda el producto y pone el asunto «interes»', () => {
  const base = { nombre: 'Ana', email: 'a@b.es' };
  const r = parseContact({ ...base, producto: 'vuelvo', asunto: 'otro', mensaje: 'Peluquería' });
  assert.equal(r.ok, true);
  assert.equal(r.msg.topic, 'interes');
  assert.equal(r.msg.message, '[Aviso] Vuelvo enseguida\n\nPeluquería');
  assert.equal(parseContact({ ...base, producto: 'siempre' }).ok, true, 'el mensaje es opcional');
  for (const producto of ['nada', 'toString', '__proto__']) {
    assert.equal(parseContact({ ...base, producto, mensaje: 'hola' }).msg.interest, undefined);
  }
});

test('páginas en preparación: lo dicen, no se venden y apuntan a su producto', () => {
  assert.deepEqual(Object.keys(PAGINAS), Object.keys(PREPARACION));
  for (const [producto, paginas] of Object.entries(PAGINAS)) {
    assert.equal(PRODUCTOS[producto], undefined);
    for (const p of paginas) {
      const html = read(p);
      assert.match(html, /En preparación|En préparation/, p);
      assert.match(html, new RegExp(`name="producto" value="${producto}"`), p);
      assert.doesNotMatch(html, /"@type": "(Product|Offer)"/, p);
      assert.doesNotMatch(html.match(/<main[\s\S]*<\/main>/)[0], /(pedido|commande)\.html/, p);
    }
  }
});

test('visitas inmobiliarias: se vende como tarjeta de visita', () => {
  assert.match(read('visitas-inmobiliarias.html'), /pedido\.html\?pack=visita/);
  assert.match(read('fr/visites-immobilieres.html'), /commande\.html\?pack=visita/);
});
