import { test } from 'node:test';
import assert from 'node:assert/strict';
import checkout from '../api/checkout.js';
import order from '../api/order.js';

process.env.STRIPE_SECRET_KEY = 'sk_test_x';
process.env.SUPABASE_URL = 'https://db.example';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';

function mockFetch(routes) {
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    for (const [match, reply] of routes) if (String(url).includes(match) && (!reply.method || reply.method === (opts.method || 'GET'))) {
      return new Response(JSON.stringify(reply.body), { status: reply.status || 200 });
    }
    return new Response('{}', { status: 404 });
  };
  return calls;
}

test('checkout: guarda el pedido, crea la sesión de Stripe y devuelve el client secret', async () => {
  const calls = mockFetch([
    ['/rpc/fonotap_create_order', { method: 'POST', body: [{ id: 'uuid-1', number: 'FT-1001' }] }],
    ['/checkout/sessions', { method: 'POST', body: { id: 'cs_test_abc', client_secret: 'cs_secret' } }],
    ['/rpc/fonotap_set_session', { method: 'POST', body: null }],
  ]);
  const req = new Request('https://fonotap.test/api/checkout', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://fonotap.test' },
    body: JSON.stringify({ product: '1', quantity: 1, lang: 'fr', country: 'FR', postalCode: '75011', cards: [{ use: 'whatsapp', data: { phone: '+33600' } }] }) });
  const res = await checkout.fetch(req);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { clientSecret: 'cs_secret', orderNumber: 'FT-1001', amountTotal: 1990 });
  const stripeCall = calls.find((c) => c.url.includes('/checkout/sessions'));
  const p = new URLSearchParams(stripeCall.opts.body);
  assert.equal(p.get('ui_mode'), 'form');
  assert.equal(p.get('locale'), 'fr');
  assert.equal(p.get('managed_payments[enabled]'), 'false');
  assert.equal(p.get('shipping_address_collection[allowed_countries][0]'), 'ES');
  assert.equal(p.get('line_items[0][price_data][unit_amount]'), '1990');
  assert.equal(p.get('return_url'), 'https://fonotap.test/fr/commande-confirmee.html?session_id={CHECKOUT_SESSION_ID}');
  assert.equal(stripeCall.opts.headers['Idempotency-Key'], 'checkout-uuid-1');
  const set = calls.find((c) => c.url.endsWith('/rpc/fonotap_set_session'));
  assert.deepEqual(JSON.parse(set.opts.body), { p_order: 'uuid-1', p_session: 'cs_test_abc' });
  const create = JSON.parse(calls.find((c) => c.url.endsWith('/rpc/fonotap_create_order')).opts.body);
  assert.equal(create.p.amount_total, 1990);
});

test('checkout: rechaza pedidos inválidos sin tocar la base de datos', async () => {
  const calls = mockFetch([]);
  const req = new Request('https://fonotap.test/api/checkout', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://fonotap.test' },
    body: JSON.stringify({ product: '1', quantity: 1, cards: [] }) });
  const res = await checkout.fetch(req);
  assert.equal(res.status, 400);
  assert.equal(calls.length, 0);
});

test('order: oculta los datos de las tarjetas y consulta Stripe si el webhook no ha llegado', async () => {
  mockFetch([
    ['/rpc/fonotap_order_by_session', { method: 'POST', body: { number: 'FT-1001', status: 'pending', cards: [{ use: 'wifi' }] } }],
    ['/checkout/sessions/cs_test_abcdefghij', { body: { status: 'complete', payment_status: 'paid' } }],
  ]);
  const res = await order.fetch(new Request('https://fonotap.test/api/order?session_id=cs_test_abcdefghij'));
  const body = await res.json();
  assert.equal(body.status, 'paid');
  assert.deepEqual(body.cards, [{ use: 'wifi' }]);
});
