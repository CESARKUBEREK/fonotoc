import { test } from 'node:test';
import assert from 'node:assert/strict';
import { destinationFor, safeUrl, vcard } from '../lib/destinations.js';
import { cardData, buildOrder } from '../lib/catalog.js';
import t from '../api/t.js';
import account from '../api/account.js';
import loginRequest from '../api/auth/request.js';
import loginVerify from '../api/auth/verify.js';
import { sha256 } from '../lib/auth.js';

process.env.SUPABASE_URL = 'https://db.example';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
process.env.RESEND_API_KEY = 're_test';

function mockFetch(routes) {
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    for (const [match, reply] of routes) if (String(url).includes(match)) {
      return new Response(JSON.stringify(reply.body ?? null), { status: reply.status || 200 });
    }
    return new Response('{}', { status: 404 });
  };
  return calls;
}
const post = (path, body, headers = {}) => new Request('https://fonotap.test' + path, { method: 'POST',
  headers: { 'content-type': 'application/json', origin: 'https://fonotap.test', ...headers }, body: JSON.stringify(body) });

test('destinos: cada uso lleva a donde debe y nunca a esquemas peligrosos', () => {
  assert.equal(destinationFor('whatsapp', { phone: '+34 600 11 22 33', message: 'Hola, ¿mesa?' }), 'https://wa.me/34600112233?text=Hola%2C%20%C2%BFmesa%3F');
  assert.equal(destinationFor('propinas', { url: 'link.mercadopago.com.ar/mozo.juan' }), 'https://link.mercadopago.com.ar/mozo.juan');
  assert.equal(destinationFor('propinas', { url: 'javascript:alert(1)' }), null);
  assert.equal(destinationFor('reservas', { url: 'data:text/html,hi' }), null);
  assert.equal(destinationFor('redes', { network: 'Instagram', url: '@cafe.sol' }), 'https://www.instagram.com/cafe.sol');
  assert.equal(destinationFor('resenas', { google: 'Café Sol Madrid' }), 'https://www.google.com/maps/search/Caf%C3%A9%20Sol%20Madrid');
  assert.equal(destinationFor('wifi', { ssid: 'x' }), null);
  assert.equal(destinationFor('visita', { name: 'Ana', variant: 'pagina' }), 'page');
  assert.equal(destinationFor('visita', { name: 'Ana', variant: 'chip' }), null);
  assert.equal(safeUrl('https://user:pw@evil.example'), null);
  // Ficha antigua (solo «name»): se separa en nombre y apellido para el vCard.
  assert.match(vcard({ name: 'Ana; Pérez', phone: '+34 600' }), /FN:Ana\\; Pérez\r\nN:Pérez;Ana\\;;;;\r\nTEL;TYPE=CELL:\+34 600/);
});

test('catálogo: la tarjeta de propinas se pide y se valida como las demás', () => {
  const o = buildOrder({ country: 'ES', postalCode: '28001', product: '3', quantity: 1, cards: [
    { use: 'propinas', data: { url: 'https://paypal.me/juan', name: 'Juan', color: 'negro' } },
    { use: 'propinas', data: { url: 'https://revolut.me/ana' } },
    { use: 'resenas', data: { google: 'https://g.page/x' } }] });
  assert.equal(o.cards[0].data.name, 'Juan');
  assert.throws(() => cardData('propinas', {}), { code: 'missing_url' });
  assert.throws(() => cardData('nada', {}), { code: 'invalid_use' });
});

test('/t/: redirige al destino actual sin caché', async () => {
  mockFetch([['/rpc/fonotap_card_public', { body: { use: 'propinas', data: { url: 'https://paypal.me/juan' }, active: true, lang: 'es' } }]]);
  const res = await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345'));
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), 'https://paypal.me/juan');
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('/t/: la tarjeta de visita muestra la ficha escapada y descarga el vCard', async () => {
  mockFetch([['/rpc/fonotap_card_public', { body: { use: 'visita', data: { name: '<b>Ana</b>', phone: '+33 6 00', variant: 'pagina' }, active: true, lang: 'fr' } }]]);
  const res = await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345'));
  const html = await res.text();
  assert.match(html, /&lt;b&gt;Ana&lt;\/b&gt;/);
  assert.match(html, /Enregistrer le contact/);
  const vcf = await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345&vcf=1'));
  assert.equal(vcf.headers.get('content-type'), 'text/vcard; charset=utf-8');
});

test('/t/: código desconocido o mal formado da 404 sin consultar la base si no hace falta', async () => {
  const calls = mockFetch([['/rpc/fonotap_card_public', { body: null }]]);
  assert.equal((await t.fetch(new Request('https://fonotap.test/api/t?code=../etc'))).status, 404);
  assert.equal(calls.length, 0);
  assert.equal((await t.fetch(new Request('https://fonotap.test/api/t?code=zzzz2222'))).status, 404);
});

test('acceso: envía el enlace solo si el email es cliente, y responde igual en ambos casos', async () => {
  let calls = mockFetch([['/rpc/fonotap_login_request', { body: 'ok' }], ['api.resend.com', { body: { id: 'e1' } }]]);
  let res = await loginRequest.fetch(post('/api/auth/request', { email: 'Ana@Example.com', lang: 'fr' }));
  assert.deepEqual(await res.json(), { ok: true });
  const mail = JSON.parse(calls.find((c) => c.url.includes('resend')).opts.body);
  assert.deepEqual(mail.to, ['ana@example.com']);
  assert.match(mail.text, /https:\/\/fonotap\.test\/fr\/mon-compte\.html\?acceso=[A-Za-z0-9_-]{43}/);
  const token = mail.text.match(/acceso=([A-Za-z0-9_-]+)/)[1];
  const stored = JSON.parse(calls.find((c) => c.url.includes('login_request')).opts.body).p_token_hash;
  assert.equal(stored, await sha256(token)); // en la base solo el hash

  calls = mockFetch([['/rpc/fonotap_login_request', { body: 'unknown' }]]);
  res = await loginRequest.fetch(post('/api/auth/request', { email: 'nadie@example.com' }));
  assert.deepEqual(await res.json(), { ok: true });
  assert.ok(!calls.some((c) => c.url.includes('resend')));
});

test('acceso: rechaza peticiones de otro origen (CSRF)', async () => {
  const calls = mockFetch([]);
  const res = await loginRequest.fetch(post('/api/auth/request', { email: 'a@b.co' }, { origin: 'https://evil.example' }));
  assert.equal(res.status, 403);
  assert.equal(calls.length, 0);
});

test('acceso: el enlace válido abre una sesión con cookie segura', async () => {
  mockFetch([['/rpc/fonotap_login_verify', { body: 'ana@example.com' }]]);
  const res = await loginVerify.fetch(post('/api/auth/verify', { token: 'x'.repeat(43) }));
  assert.equal(res.status, 200);
  assert.match(res.headers.get('set-cookie'), /^ft_session=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000$/);
  mockFetch([['/rpc/fonotap_login_verify', { body: null }]]);
  assert.equal((await loginVerify.fetch(post('/api/auth/verify', { token: 'y'.repeat(43) }))).status, 400);
});

test('cuenta: sin sesión da 401; con sesión lista tarjetas con su enlace /t/', async () => {
  mockFetch([]);
  assert.equal((await account.fetch(new Request('https://fonotap.test/api/account'))).status, 401);
  mockFetch([
    ['/rpc/fonotap_session_email', { body: 'ana@example.com' }],
    ['/rpc/fonotap_account', { body: { email: 'ana@example.com', orders: [], cards: [
      { code: 'abcd2345', use: 'propinas', data: { url: 'https://paypal.me/juan' }, editable: true },
      { code: 'efgh2345', use: 'wifi', data: { ssid: 'Bar' }, editable: false }] } }],
  ]);
  const res = await account.fetch(new Request('https://fonotap.test/api/account', { headers: { cookie: 'ft_session=' + 's'.repeat(43) } }));
  const body = await res.json();
  assert.equal(body.cards[0].link, 'https://fonotap.com/t/abcd2345');
  assert.equal(body.cards[0].destination, 'https://paypal.me/juan');
  assert.equal(body.cards[1].link, null);
});

test('cuenta: cambiar el destino valida los datos y pasa el uso a la base', async () => {
  const cookie = { cookie: 'ft_session=' + 's'.repeat(43) };
  let calls = mockFetch([
    ['/rpc/fonotap_session_email', { body: 'ana@example.com' }],
    ['/rpc/fonotap_card_update', { body: { code: 'abcd2345', use: 'propinas', data: { url: 'https://revolut.me/juan' } } }],
  ]);
  let res = await account.fetch(post('/api/account', { code: 'abcd2345', use: 'propinas', data: { url: 'revolut.me/juan', evil: 'x' } }, cookie));
  assert.equal(res.status, 200);
  const sent = JSON.parse(calls.find((c) => c.url.includes('card_update')).opts.body);
  assert.deepEqual(sent, { p_email: 'ana@example.com', p_code: 'abcd2345', p_use: 'propinas', p_data: { url: 'revolut.me/juan' }, p_review: 'approved' });

  calls = mockFetch([['/rpc/fonotap_session_email', { body: 'ana@example.com' }]]);
  res = await account.fetch(post('/api/account', { code: 'abcd2345', use: 'propinas', data: { url: 'javascript:alert(1)' } }, cookie));
  assert.equal(res.status, 400);
  assert.ok(!calls.some((c) => c.url.includes('card_update')));
});

test('/t/: la foto de la ficha solo se muestra si viene de nuestro almacenamiento', async () => {
  mockFetch([['/rpc/fonotap_card_public', { body: { use: 'visita', data: { name: 'Ana', phone: '+34 600', variant: 'pagina', photo: 'https://xgbmpziocflgsszzgyeb.supabase.co/storage/v1/object/public/fonotap/ana.webp' }, active: true, lang: 'es' } }]]);
  let html = await (await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345'))).text();
  assert.match(html, /<img class="av" src="https:\/\/xgbmpziocflgsszzgyeb\.supabase\.co\//);
  mockFetch([['/rpc/fonotap_card_public', { body: { use: 'visita', data: { name: 'Ana', variant: 'pagina', photo: 'https://evil.example/x.png' }, active: true, lang: 'es' } }]]);
  html = await (await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345'))).text();
  assert.doesNotMatch(html, /evil\.example/);
});
