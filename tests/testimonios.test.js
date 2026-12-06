import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { seccionTestimonios } from '../lib/testimonios.js';
import { TESTIMONIOS } from '../lib/testimonios-datos.js';

// Datos de PRUEBA, ficticios: solo existen aquí para comprobar el generador.
const base = (id) => ({
  id, publicado: true, autorizacion: '2026-01-10',
  persona: 'Persona Prueba', cargo: { es: 'dueña', fr: 'gérante' },
  negocio: 'Negocio <Prueba>', ciudad: 'Ciudad',
  sector: { es: 'Sector', fr: 'Secteur' }, tarjeta: { es: 'Pack', fr: 'Lot' }, piloto: true,
  resenas: { antes: 10, despues: 25, dias: 30 },
  fechas: { antes: '2026-01-01', despues: '2026-01-31' },
  capturas: { antes: `img/testimonios/${id}-antes.webp`, despues: `img/testimonios/${id}-despues.webp` },
  cita: { es: 'Cita "de prueba"', fr: 'Citation de test' },
});
const opts = { lang: 'es', min: 3, max: 5 }; // sin root: no comprueba que existan las imágenes

test('la lista publicada solo contiene testimonios reales con autorización', () => {
  for (const t of TESTIMONIOS) assert.ok(t.autorizacion, `${t.id}: sin autorización`);
});

test('no aparece la sección con menos de 3 testimonios', () => {
  assert.equal(seccionTestimonios([], opts), '');
  assert.equal(seccionTestimonios([base('a'), base('b')], opts), '');
  assert.equal(seccionTestimonios([base('a'), base('b'), { ...base('c'), publicado: false }], opts), '');
});

test('con 3 testimonios aparece, con el resultado calculado y el texto escapado', () => {
  const html = seccionTestimonios([base('a'), base('b'), base('c')], opts);
  assert.match(html, /id="testimonios"/);
  assert.equal((html.match(/class="tm-card"/g) || []).length, 3);
  assert.match(html, /\+15/);
  assert.match(html, /De 10 a 25 reseñas en Google en 30 días/);
  assert.match(html, /Negocio &lt;Prueba&gt;/);
  assert.match(html, /&quot;de prueba&quot;/);
  assert.match(html, /publicados con su autorización/);
  assert.match(html, /gratis en el programa piloto/);
  assert.doesNotMatch(seccionTestimonios(['a', 'b', 'c'].map((i) => ({ ...base(i), piloto: false })), opts), /tm-piloto/);
});

test('como máximo 5 y en francés', () => {
  const lista = ['a', 'b', 'c', 'd', 'e', 'f'].map(base);
  const html = seccionTestimonios(lista, { ...opts, lang: 'fr', prefijo: '../' });
  assert.equal((html.match(/class="tm-card"/g) || []).length, 5);
  assert.match(html, /De 10 à 25 avis Google en 30 jours/);
  assert.match(html, /src="\.\.\/img\/testimonios\/a-antes\.webp"/);
});

test('rechaza testimonios publicados incompletos o incoherentes', () => {
  const tres = (t) => [t, base('b'), base('c')];
  assert.throws(() => seccionTestimonios(tres({ ...base('a'), autorizacion: '' }), opts), /autorización/);
  assert.throws(() => seccionTestimonios(tres({ ...base('a'), resenas: { antes: 30, despues: 20, dias: 30 } }), opts), /menor/);
  assert.throws(() => seccionTestimonios(tres({ ...base('a'), resenas: { antes: 10, despues: 20, dias: 60 } }), opts), /no coincide/);
  assert.throws(() => seccionTestimonios(tres({ ...base('a'), capturas: { antes: 'https://x.com/a.png', despues: 'img/testimonios/a.webp' } }), opts), /img\/testimonios/);
  assert.throws(() => seccionTestimonios([base('a'), base('a'), base('c')], opts), /repetido/);
  assert.throws(() => seccionTestimonios(tres({ ...base('a'), piloto: undefined }), opts), /piloto/);
});

test('las páginas llevan la marca de testimonios', () => {
  for (const p of ['src/index.html', 'src/tarjetas-resenas-google.html']) assert.match(readFileSync(p, 'utf8'), /\{\{testimonios:es\}\}/);
  for (const p of ['src/fr/index.html', 'src/fr/cartes-avis-google.html']) assert.match(readFileSync(p, 'utf8'), /\{\{testimonios:fr\}\}/);
});
