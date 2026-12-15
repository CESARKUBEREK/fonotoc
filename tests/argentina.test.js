// Aviso «Próximamente en Argentina» (15/12/2026): js/nav.js cambia la franja superior según la zona horaria.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ENVIO } from '../lib/catalogo-datos.js';

const nav = readFileSync(new URL('../js/nav.js', import.meta.url), 'utf8');
const franja = (timeZone, { lang = 'es', pathname = '/precios.html', hay = true } = {}) => {
  const promo = { innerHTML: 'Envío incluido' };
  vm.runInNewContext(nav, {
    Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone }) }) },
    location: { pathname, protocol: 'https:' },
    document: { documentElement: { lang }, addEventListener() {}, querySelectorAll: () => [], querySelector: () => (hay ? promo : null) },
  });
  return promo.innerHTML;
};

test('Argentina: la franja muestra el aviso en todas sus zonas horarias', () => {
  for (const z of ['America/Argentina/Buenos_Aires', 'America/Buenos_Aires', 'America/Argentina/Ushuaia', 'America/Cordoba']) {
    assert.match(franja(z), /Próximamente en Argentina.*href="\/argentina\.html"/, z);
  }
});

test('Otros países, páginas en francés y la propia página: sin cambios', () => {
  for (const z of ['Europe/Madrid', 'Europe/Paris', 'America/Montevideo', 'America/Santiago', undefined]) assert.equal(franja(z), 'Envío incluido', String(z));
  assert.equal(franja('America/Buenos_Aires', { lang: 'fr' }), 'Envío incluido');
  assert.equal(franja('America/Buenos_Aires', { pathname: '/argentina.html' }), 'Envío incluido');
  assert.doesNotThrow(() => franja('America/Buenos_Aires', { hay: false }));
});

test('Al abrir los envíos a Argentina hay que retirar este aviso', () => {
  assert.ok(!ENVIO.paises.includes('AR'), 'quitar el aviso de js/nav.js y actualizar argentina.html');
});
