// Idioma de la portada según navegador, país y elección guardada (lib/idioma.js, middleware.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decidir, idiomaNavegador, idiomaVisitante, esRobot, leerCookie } from '../lib/idioma.js';
import middleware, { config } from '../middleware.js';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const req = (path = '/', headers = {}, method = 'GET') =>
  new Request('https://fonotap.com' + path, { method, headers: { 'user-agent': CHROME, ...headers } });

test('navegador: gana el de más peso entre es y fr; null si no pide ninguno', () => {
  assert.equal(idiomaNavegador('fr-FR,fr;q=0.9,en;q=0.8'), 'fr');
  assert.equal(idiomaNavegador('es-ES,es;q=0.9,fr;q=0.8'), 'es');
  assert.equal(idiomaNavegador('en-US,en;q=0.9,fr;q=0.5'), 'fr');
  assert.equal(idiomaNavegador('en,fr;q=0.4,es;q=0.6'), 'es');
  assert.equal(idiomaNavegador('fr;q=0,es;q=0.1'), 'es');
  assert.equal(idiomaNavegador('en-GB,de'), null);
  assert.equal(idiomaNavegador(''), null);
  assert.equal(idiomaNavegador(null), null);
});

test('visitante: el país solo decide si el navegador no pide es ni fr', () => {
  assert.equal(idiomaVisitante('fr-FR', 'ES'), 'fr');      // francés de vacaciones en España
  assert.equal(idiomaVisitante('es-ES', 'FR'), 'es');      // español que vive en Francia
  assert.equal(idiomaVisitante('nl-BE,en;q=0.8', 'BE'), 'fr');
  assert.equal(idiomaVisitante('en-US', 'ch'), 'fr');
  assert.equal(idiomaVisitante('en-US', 'US'), 'es');
  assert.equal(idiomaVisitante('', null), 'es');
});

test('robots y vistas previas de enlaces', () => {
  assert.ok(esRobot('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'));
  assert.ok(esRobot('facebookexternalhit/1.1'));
  assert.ok(esRobot('WhatsApp/2.23'));
  assert.ok(esRobot(''));
  assert.ok(!esRobot(CHROME));
});

test('cookie: lee el valor por nombre', () => {
  assert.equal(leerCookie('a=1; ft_idioma=fr; ft_session=x', 'ft_idioma'), 'fr');
  assert.equal(leerCookie('xft_idioma=fr', 'ft_idioma'), null);
  assert.equal(leerCookie(null, 'ft_idioma'), null);
});

test('portada: visitante francés nuevo va a /fr/ con cookie y conserva la query', () => {
  const d = decidir(req('/?utm_source=ig', { 'accept-language': 'fr-FR,fr;q=0.9' }));
  assert.equal(d.location, '/fr/?utm_source=ig');
  assert.match(d.cookie, /^ft_idioma=fr; Path=\/; Max-Age=31536000; SameSite=Lax; Secure$/);
  assert.equal(decidir(req('/index.html', { 'accept-language': 'en', 'x-vercel-ip-country': 'BE' })).location, '/fr/');
});

test('portada: no redirige a hispanohablantes, robots, ni desde otra página del sitio', () => {
  assert.equal(decidir(req('/', { 'accept-language': 'es-ES', 'x-vercel-ip-country': 'FR' })), null);
  assert.equal(decidir(req('/', { 'accept-language': 'fr-FR', 'user-agent': 'Googlebot/2.1' })), null);
  assert.equal(decidir(req('/', { 'accept-language': 'fr-FR', referer: 'https://fonotap.com/fr/tarifs.html' })), null);
  assert.equal(decidir(req('/', { 'accept-language': 'fr-FR' }, 'POST')), null);
  // Un enlace desde otro sitio sí cuenta como llegada nueva.
  assert.ok(decidir(req('/', { 'accept-language': 'fr-FR', referer: 'https://www.google.com/' })));
});

test('la elección guardada manda sobre navegador y país', () => {
  assert.equal(decidir(req('/', { 'accept-language': 'fr-FR', 'x-vercel-ip-country': 'FR', cookie: 'ft_idioma=es' })), null);
  const d = decidir(req('/', { 'accept-language': 'es-ES', cookie: 'ft_idioma=fr' }));
  assert.equal(d.location, '/fr/');
  assert.equal(d.cookie, null); // ya la tiene
});

test('solo la portada: el resto de páginas no se toca', () => {
  for (const p of ['/precios.html', '/fr/', '/blog/index.html', '/t/abcd2345', '/api/config'])
    assert.equal(decidir(req(p, { 'accept-language': 'fr-FR' })), null, p);
  assert.deepEqual(config.matcher, ['/', '/index.html']);
});

test('middleware: 307 sin caché o continuar con la página estática', () => {
  const r = middleware(req('/', { 'accept-language': 'fr' }));
  assert.equal(r.status, 307);
  assert.equal(r.headers.get('location'), '/fr/');
  assert.equal(r.headers.get('cache-control'), 'private, no-store');
  assert.match(r.headers.get('set-cookie'), /^ft_idioma=fr;/);
  const s = middleware(req('/', { 'accept-language': 'es' }));
  assert.equal(s.headers.get('x-middleware-next'), '1');
});

test('el selector ES/FR guarda la elección en la cookie que lee el middleware', () => {
  const js = readFileSync(new URL('../js/nav.js', import.meta.url), 'utf8');
  assert.match(js, /a\[hreflang\]\[lang\]/);
  assert.match(js, /ft_idioma=/);
  const fr = readFileSync(new URL('../fr/index.html', import.meta.url), 'utf8');
  assert.match(fr, /<a class="lang" href="\.\.\/index\.html" hreflang="es" lang="es"/);
});
