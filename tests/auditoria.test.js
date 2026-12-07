// Pruebas de las mejoras de la auditoría (6/12/2026): zona de envío, contacto, límites,
// control de destinos de /t/, denuncias y generador de precios.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildOrder, shippingZone, PRODUCTS } from '../lib/catalog.js';
import { PRODUCTOS } from '../lib/catalogo-datos.js';
import { classifyDestination } from '../lib/destinos-control.js';
import { enforceShippingZone } from '../api/stripe-webhook.js';
import contact, { parseContact } from '../api/contact.js';
import checkout from '../api/checkout.js';
import report from '../api/report.js';
import account from '../api/account.js';
import t from '../api/t.js';
import { euros, applyMarks } from '../scripts/build.mjs';

process.env.STRIPE_SECRET_KEY = 'sk_test_x';
process.env.SUPABASE_URL = 'https://db.example';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
process.env.RESEND_API_KEY = 're_test';

function mockFetch(routes) {
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    for (const [match, reply] of routes) if (String(url).includes(match)) {
      return new Response(JSON.stringify(reply.body), { status: reply.status || 200 });
    }
    return new Response('{}', { status: 404 });
  };
  return calls;
}
const post = (path, body, headers = {}) => new Request('https://fonotap.test' + path, { method: 'POST',
  headers: { 'content-type': 'application/json', origin: 'https://fonotap.test', 'x-real-ip': '203.0.113.7', ...headers }, body: JSON.stringify(body) });
const wifi = { use: 'wifi', data: { ssid: 'Bar', password: 'secreta123' } };

// ===== Zona de envío =====

test('zona: Canarias, Ceuta, Melilla y ultramar quedan fuera; península, Baleares y Francia metropolitana dentro', () => {
  for (const cp of ['35001', '38001', '51001', '52001']) assert.equal(shippingZone('ES', cp).error, 'shipping_zone', cp);
  for (const cp of ['97200', '98000']) assert.equal(shippingZone('FR', cp).error, 'shipping_zone', cp);
  assert.ok(shippingZone('ES', '28001').ok);
  assert.ok(shippingZone('ES', '07001').ok); // Baleares
  assert.ok(shippingZone('fr', ' 20000 ').ok); // Córcega es metropolitana
  assert.equal(shippingZone('PT', '1000').error, 'shipping_country');
  assert.equal(shippingZone('ES', '280').error, 'invalid_postal_code');
});

test('zona: el pedido se rechaza antes de pagar si el código postal está fuera de zona', () => {
  assert.throws(() => buildOrder({ product: '1', quantity: 1, cards: [wifi], country: 'ES', postalCode: '38003' }), /shipping_zone/);
  const o = buildOrder({ product: '1', quantity: 1, cards: [wifi], country: 'ES', postalCode: '07800' });
  assert.equal(o.postalCode, '07800');
});

test('zona: si Stripe cobra con una dirección fuera de zona, el webhook reembolsa y anula', async () => {
  const refunds = [];
  const refund = async (pi, why) => { refunds.push([pi, why]); return { refundId: 're_1' }; };
  const paid = { kind: 'paid', providerPaymentId: 'pi_1', shipping: { address: { country: 'ES', postal_code: '35004' } } };
  const ev = await enforceShippingZone(paid, refund);
  assert.equal(ev.kind, 'refunded');
  assert.deepEqual(refunds, [['pi_1', 'envio_fuera_de_zona ES 35004']]);
  const ok = await enforceShippingZone({ ...paid, shipping: { address: { country: 'ES', postal_code: '46001' } } }, refund);
  assert.equal(ok.kind, 'paid');
  assert.equal(refunds.length, 1);
});

// ===== Precios: una sola fuente =====

test('precios: servidor, navegador y páginas salen del mismo catálogo', () => {
  for (const [code, p] of Object.entries(PRODUCTOS)) assert.equal(PRODUCTS[code].price, p.precio);
  const js = readFileSync(new URL('../js/catalogo.js', import.meta.url), 'utf8');
  const data = JSON.parse(js.match(/FONOTAP_CATALOGO = (\{.*\});/)[1]);
  for (const [code, p] of Object.entries(PRODUCTOS)) assert.equal(data[code].price, p.precio, code);
  assert.equal(euros(1990), '19,90 €');
  assert.equal(euros(5900), '59 €');
  assert.equal(applyMarks('{{precio:3}} · {{unidad:3}} · {{ahorro:3}} (−{{ahorro-pct:3}} %) · {{diferencia:3:1}}'),
    '34,90 € · 11,63 € · 24,80 € (−41 %) · 15 €');
  assert.throws(() => applyMarks('{{precio:gratis}}'), /producto desconocido/);
  assert.throws(() => applyMarks('{{rebaja:1}}'), /marca desconocida/);
});

test('páginas: ni borradores, ni teléfonos de relleno, ni otro email que contact@fonotap.com', () => {
  for (const page of ['contacto.html', 'fr/contact.html', 'index.html', '404.html']) {
    const html = readFileSync(new URL('../' + page, import.meta.url), 'utf8');
    assert.doesNotMatch(html, /000 000 000|Borrador|Brouillon|BORRADOR|hola@fonotap/, page);
  }
  const html = readFileSync(new URL('../contacto.html', import.meta.url), 'utf8');
  assert.match(html, /action="\/api\/contact"/);
});

// ===== Contacto =====

test('contacto: presupuesto de empresa con tramo, usos y logo', () => {
  const r = parseContact({ nombre: 'Ana', email: 'a@b.es', mensaje: '', asunto: 'pregunta', cantidad: '25', usos: ['visita', 'wifi', 'visita', 'nada'], logo: true });
  assert.equal(r.ok, true);
  assert.equal(r.msg.topic, 'equipo');
  assert.deepEqual(r.msg.quote, { tramo: '25', usos: ['visita', 'wifi'], logo: true });
  assert.match(r.msg.message, /^\[Presupuesto\] 25–49 tarjetas · Usos: Tarjeta de visita por persona, Wi‑Fi para invitados · Logo impreso: sí$/);
  const conMensaje = parseContact({ nombre: 'Ana', email: 'a@b.es', mensaje: 'Somos 30', cantidad: '100' });
  assert.match(conMensaje.msg.message, /^\[Presupuesto\] 100 tarjetas o más · Usos: sin indicar · Logo impreso: no\n\nSomos 30$/);
  assert.equal(parseContact({ nombre: 'Ana', email: 'a@b.es', mensaje: '', cantidad: '7' }).error, 'missing_message');
});

test('contacto: valida, descarta robots y envía a contact@fonotap.com con respuesta al cliente', async () => {
  assert.equal(parseContact({ nombre: '', email: 'a@b.es', mensaje: 'hola' }).error, 'missing_name');
  assert.equal(parseContact({ nombre: 'Ana', email: 'no', mensaje: 'hola' }).error, 'invalid_email');
  assert.equal(parseContact({ nombre: 'Ana', email: 'a@b.es', mensaje: '' }).error, 'missing_message');

  let calls = mockFetch([]);
  let res = await contact.fetch(post('/api/contact', { nombre: 'Bot', email: 'b@b.es', mensaje: 'spam', web: 'http://spam' }));
  assert.equal(res.status, 200);
  assert.equal(calls.length, 0, 'el campo trampa no envía nada');

  res = await contact.fetch(post('/api/contact', { nombre: 'Ana', email: 'a@b.es', mensaje: 'hola' }, { origin: 'https://evil.example' }));
  assert.equal(res.status, 403);

  calls = mockFetch([['/rpc/fonotap_rate_hit', { body: true }], ['api.resend.com', { body: { id: 'e1' } }], ['/rpc/fonotap_contact_create', { body: 'id' }]]);
  res = await contact.fetch(post('/api/contact', { lang: 'fr', nombre: 'Ana <b>', email: 'Ana@B.es', asunto: 'equipo', mensaje: 'Devis pour 4 restaurants' }));
  assert.equal(res.status, 200);
  const mail = JSON.parse(calls.find((c) => c.url.includes('resend')).opts.body);
  assert.deepEqual(mail.to, ['contact@fonotap.com']);
  assert.equal(mail.reply_to, 'ana@b.es');
  assert.match(mail.html, /Ana &lt;b&gt;/);
  assert.match(mail.subject, /Devis : équipe/);
  const stored = JSON.parse(calls.find((c) => c.url.includes('contact_create')).opts.body);
  assert.equal(stored.p.emailed, true);
});

test('contacto: límite de mensajes por IP', async () => {
  mockFetch([['/rpc/fonotap_rate_hit', { body: false }]]);
  const res = await contact.fetch(post('/api/contact', { nombre: 'Ana', email: 'a@b.es', mensaje: 'hola' }));
  assert.equal(res.status, 429);
});

// ===== Pago: origen, límite y destinos =====

test('checkout: exige la propia web como origen, limita por IP y rechaza destinos bloqueados', async () => {
  const body = { product: '1', quantity: 1, country: 'ES', postalCode: '28001', cards: [{ use: 'reservas', data: { url: 'https://reservas.example.com' } }] };
  let calls = mockFetch([]);
  let res = await checkout.fetch(post('/api/checkout', body, { origin: 'https://evil.example' }));
  assert.equal(res.status, 403);
  assert.equal(calls.length, 0);

  mockFetch([['/rpc/fonotap_rate_hit', { body: false }], ['/rpc/fonotap_blocked_domains', { body: [] }]]);
  res = await checkout.fetch(post('/api/checkout', body));
  assert.equal(res.status, 429);

  calls = mockFetch([['/rpc/fonotap_rate_hit', { body: true }]]);
  res = await checkout.fetch(post('/api/checkout', { ...body, cards: [{ use: 'reservas', data: { url: 'https://bit.ly/abc' } }] }));
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, 'blocked_destination');
  assert.ok(!calls.some((c) => c.url.includes('create_order')));
});

// ===== Control de destinos =====

test('destinos: confianza, revisión y bloqueo', () => {
  assert.equal(classifyDestination('https://g.page/r/abc/review'), 'approved');
  assert.equal(classifyDestination('https://maps.app.goo.gl/xyz'), 'approved');
  assert.equal(classifyDestination('https://www.google.com/maps/search/Bar%20Pepe'), 'approved');
  assert.equal(classifyDestination('https://wa.me/34600000000'), 'approved');
  assert.equal(classifyDestination('https://mi-restaurante.es/reservas'), 'pending');
  assert.equal(classifyDestination('http://192.168.1.10/login'), 'pending');
  assert.equal(classifyDestination('https://xn--gogle-0nd.com'), 'pending');
  assert.equal(classifyDestination('https://bit.ly/abc'), 'blocked');
  assert.equal(classifyDestination('https://fonotap.com/t/abcd2345'), 'blocked');
  assert.equal(classifyDestination('https://estafa.example/x', ['estafa.example']), 'blocked');
  assert.equal(classifyDestination('https://sub.estafa.example/x', ['estafa.example']), 'blocked');
  assert.equal(classifyDestination('https://google.com.estafa.example'), 'pending');
  assert.equal(classifyDestination('page'), 'approved');
  assert.equal(classifyDestination(null), 'approved');
});

test('/t/: destino nuevo → página intermedia con el dominio y botón «Denunciar»', async () => {
  mockFetch([['/rpc/fonotap_card_public', { body: { use: 'reservas', data: { url: 'https://mi-restaurante.es/reservas' }, active: true, lang: 'es', review_status: 'pending' } }]]);
  const res = await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345'));
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Va a salir de Fonotap/);
  assert.match(html, /mi-restaurante\.es/);
  assert.match(html, /href="\/t\/abcd2345\?denunciar=1"/);
});

test('/t/: destino aprobado por el equipo redirige aunque el dominio no sea de la lista de confianza', async () => {
  mockFetch([['/rpc/fonotap_card_public', { body: { use: 'reservas', data: { url: 'https://mi-restaurante.es/reservas' }, active: true, lang: 'es', review_status: 'approved' } }]]);
  const res = await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345'));
  assert.equal(res.status, 302);
});

test('/t/: tarjeta bloqueada o dominio bloqueado no redirige', async () => {
  mockFetch([['/rpc/fonotap_card_public', { body: { use: 'reservas', data: { url: 'https://paypal.me/x' }, active: true, lang: 'fr', review_status: 'blocked' } }]]);
  let res = await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345'));
  assert.equal(res.status, 451);
  assert.match(await res.text(), /Ce lien n’est pas disponible/);
  mockFetch([['/rpc/fonotap_card_public', { body: { use: 'reservas', data: { url: 'https://tinyurl.com/x' }, active: true, lang: 'es', review_status: 'approved' } }]]);
  res = await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345'));
  assert.equal(res.status, 451);
});

test('/t/: la ficha de visita lleva el enlace «Denunciar» y el formulario de denuncia funciona sin JavaScript', async () => {
  mockFetch([['/rpc/fonotap_card_public', { body: { use: 'visita', data: { name: 'Ana', phone: '+34 600', variant: 'pagina' }, active: true, lang: 'es' } }]]);
  let html = await (await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345'))).text();
  assert.match(html, /Denunciar esta tarjeta/);
  html = await (await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345&denunciar=1'))).text();
  assert.match(html, /<form method="post" action="\/api\/report">/);
  assert.match(html, /name="code" value="abcd2345"/);

  const calls = mockFetch([['/rpc/fonotap_rate_hit', { body: true }], ['/rpc/fonotap_card_report', { body: { reports: 3, flagged: true } }], ['api.resend.com', { body: { id: 'e1' } }]]);
  const res = await report.fetch(new Request('https://fonotap.test/api/report', { method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://fonotap.test' },
    body: 'code=abcd2345&lang=es&reason=fraude&message=Pide+la+tarjeta+del+banco&email=' }));
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Hemos recibido su denuncia/);
  const sent = JSON.parse(calls.find((c) => c.url.includes('card_report')).opts.body);
  assert.equal(sent.p_reason, 'fraude');
  assert.match(sent.p_ip_hash, /^[0-9a-f]{32}$/);
  const mail = JSON.parse(calls.find((c) => c.url.includes('resend')).opts.body);
  assert.match(mail.subject, /tarjeta en revisión/);
});

test('cuenta: un destino bloqueado no se guarda; uno nuevo se guarda pendiente y avisa al equipo', async () => {
  const cookie = { cookie: 'ft_session=' + 's'.repeat(43) };
  let calls = mockFetch([['/rpc/fonotap_session_email', { body: 'ana@example.com' }]]);
  let res = await account.fetch(post('/api/account', { code: 'abcd2345', use: 'reservas', data: { url: 'https://bit.ly/x' } }, cookie));
  assert.equal(res.status, 400);
  assert.ok(!calls.some((c) => c.url.includes('card_update')));

  calls = mockFetch([
    ['/rpc/fonotap_session_email', { body: 'ana@example.com' }],
    ['/rpc/fonotap_card_update', { body: { code: 'abcd2345', use: 'reservas', data: { url: 'https://mi-web.es' }, review_status: 'pending' } }],
    ['api.resend.com', { body: { id: 'e1' } }],
  ]);
  res = await account.fetch(post('/api/account', { code: 'abcd2345', use: 'reservas', data: { url: 'https://mi-web.es' } }, cookie));
  assert.equal(res.status, 200);
  assert.equal(JSON.parse(calls.find((c) => c.url.includes('card_update')).opts.body).p_review, 'pending');
  assert.match(JSON.parse(calls.find((c) => c.url.includes('resend')).opts.body).subject, /Revisar destino/);
});
