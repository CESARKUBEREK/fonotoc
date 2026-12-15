import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { buildOrder, PRODUCTS } from '../lib/catalog.js';
import { formEncode, parseWebhook } from '../lib/payments/stripe.js';

// Envío dentro de zona (España peninsular).
const ZONE = { country: 'ES', postalCode: '28001' };
const wifi = { use: 'wifi', data: { ssid: 'Bar Pepe', password: 'secreta123', color: 'negro' } };

test('el precio lo calcula el servidor', () => {
  const o = buildOrder({ ...ZONE, product: '1', quantity: 2, cards: [wifi], lang: 'es', amount: 1 });
  assert.equal(o.amountTotal, 3980);
  assert.equal(o.unitAmount, PRODUCTS['1'].price);
  assert.equal(o.productName, 'Tarjeta NFC + QR');
});

test('el pack exige 3 tarjetas y usos permitidos', () => {
  assert.throws(() => buildOrder({ ...ZONE, product: '3', quantity: 1, cards: [wifi] }), /invalid_cards/);
  assert.throws(() => buildOrder({ ...ZONE, product: '1', quantity: 1, cards: [{ use: 'citas', data: {} }] }), /invalid_use/);
  const o = buildOrder({ ...ZONE, product: '3', quantity: 1, lang: 'fr', cards: [wifi, { use: 'resenas', data: { google: 'https://g.page/r/x', format: 'vertical' } }, { use: 'whatsapp', data: { phone: '+33600000000' } }] });
  assert.equal(o.amountTotal, 3490);
  assert.equal(o.productName, 'Pack Commerce (3 cartes + support)');
});

test('campos obligatorios, cantidad y valores cerrados', () => {
  assert.throws(() => buildOrder({ ...ZONE, product: '1', quantity: 1, cards: [{ use: 'wifi', data: { ssid: 'x' } }] }), /missing_password/);
  assert.throws(() => buildOrder({ ...ZONE, product: '1', quantity: 11, cards: [wifi] }), /invalid_quantity/);
  assert.throws(() => buildOrder({ ...ZONE, product: '1', quantity: 1, cards: [{ use: 'wifi', data: { ...wifi.data, color: 'rosa' } }] }), /invalid_color/);
  assert.throws(() => buildOrder({ ...ZONE, product: 'gratis', quantity: 1, cards: [wifi] }), /unknown_product/);
  assert.throws(() => buildOrder({ ...ZONE, product: '1', quantity: 1, cards: [wifi], email: 'no-es-email' }), /invalid_email/);
});

test('descarta campos desconocidos y fija la variante de la tarjeta de visita', () => {
  const o = buildOrder({ ...ZONE, product: 'visita-chip', quantity: 1, cards: [{ use: 'visita', data: { first_name: 'Ana', last_name: 'Pérez', phone: '600', hack: 'x', variant: 'pagina', photo: 'https://evil.example/x.jpg' } }] });
  assert.deepEqual(o.cards[0].data, { first_name: 'Ana', last_name: 'Pérez', name: 'Ana Pérez', phone: '600', variant: 'chip' });
});

test('codificación de parámetros para Stripe', () => {
  const s = formEncode({ a: 1, line_items: [{ price_data: { unit_amount: 1990 } }], skip: undefined }).toString();
  assert.equal(decodeURIComponent(s), 'a=1&line_items[0][price_data][unit_amount]=1990');
});

test('webhook: firma válida, inválida y caducada', () => {
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
  const body = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed', data: { object: {
    id: 'cs_test_123', client_reference_id: 'ord-1', payment_status: 'paid', payment_intent: 'pi_1',
    amount_total: 1990, customer_details: { email: 'a@b.es', name: 'Ana', phone: '+34600' },
    collected_information: { shipping_details: { name: 'Ana', address: { country: 'ES' } } } } } });
  const t = 1_800_000_000;
  const sig = crypto.createHmac('sha256', 'whsec_test').update(`${t}.${body}`).digest('hex');
  const h = (v) => new Headers({ 'stripe-signature': v });
  const ev = parseWebhook(body, h(`t=${t},v1=${sig}`), { now: t + 10 });
  assert.equal(ev.kind, 'paid');
  assert.equal(ev.orderId, 'ord-1');
  assert.equal(ev.providerPaymentId, 'pi_1');
  assert.equal(ev.shipping.address.country, 'ES');
  assert.equal(parseWebhook(body, h(`t=${t},v1=${'0'.repeat(64)}`), { now: t }), null);
  assert.equal(parseWebhook(body, h(`t=${t},v1=${sig}`), { now: t + 1000 }), null);
  assert.equal(parseWebhook(body + ' ', h(`t=${t},v1=${sig}`), { now: t }), null);
});

test('webhook: pago pendiente (asíncrono) no marca el pedido como pagado', () => {
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
  const body = JSON.stringify({ id: 'evt_2', type: 'checkout.session.completed', data: { object: { id: 'cs_x', payment_status: 'unpaid' } } });
  const t = 1_800_000_000;
  const sig = crypto.createHmac('sha256', 'whsec_test').update(`${t}.${body}`).digest('hex');
  assert.equal(parseWebhook(body, new Headers({ 'stripe-signature': `t=${t},v1=${sig}` }), { now: t }).kind, 'ignored');
});

test('pack profesional: visita en la 1.ª tarjeta y citas en la 2.ª', () => {
  const visita = { use: 'visita', data: { first_name: 'Ana', last_name: 'Pérez', phone: '600' } };
  const citas = { use: 'citas', data: { name: 'Ana', specialty: 'Odontóloga', url: 'https://x.es' } };
  const o = buildOrder({ ...ZONE, product: 'pro2', quantity: 1, cards: [visita, citas] });
  assert.equal(o.amountTotal, 3990);
  assert.equal(o.cards[0].data.variant, 'pagina');
  assert.throws(() => buildOrder({ ...ZONE, product: 'pro2', quantity: 1, cards: [citas, visita] }), /invalid_use/);
});

test('kit por empleado: 5 o 10 tarjetas de reseñas, cada una con el nombre del empleado', () => {
  const card = (staff) => ({ use: 'resenas', data: { google: 'https://g.page/r/x', staff } });
  const five = ['Ana', 'Luis', 'Marta', 'Pablo', 'Sara'].map(card);
  const o = buildOrder({ ...ZONE, product: 'equipo5', quantity: 1, cards: five });
  assert.equal(o.amountTotal, 5900);
  assert.deepEqual(o.cards.map((c) => c.data.staff), ['Ana', 'Luis', 'Marta', 'Pablo', 'Sara']);
  assert.throws(() => buildOrder({ ...ZONE, product: 'equipo5', quantity: 1, cards: [...five.slice(0, 4), card('')] }), /missing_staff/);
  assert.throws(() => buildOrder({ ...ZONE, product: 'equipo5', quantity: 1, cards: five.slice(0, 4) }), /invalid_cards/);
  assert.throws(() => buildOrder({ ...ZONE, product: 'equipo5', quantity: 1, cards: [...five.slice(0, 4), wifi] }), /invalid_use/);
  assert.equal(buildOrder({ ...ZONE, product: 'equipo10', quantity: 1, cards: [...five, ...five] }).amountTotal, 9900);
});

test('el nombre del empleado solo se guarda en el kit', () => {
  const o = buildOrder({ ...ZONE, product: '1', quantity: 1, cards: [{ use: 'resenas', data: { google: 'https://g.page/r/x', staff: 'Ana' } }] });
  assert.equal(o.cards[0].data.staff, undefined);
});

test('pack de 4: exige 4 tarjetas, admite usos distintos y cobra el precio del catálogo', () => {
  const g = { use: 'resenas', data: { google: 'https://g.page/r/x' } };
  const w = { use: 'whatsapp', data: { phone: '+33600000000' } };
  assert.throws(() => buildOrder({ ...ZONE, product: '4', quantity: 1, cards: [g, w, g] }), /invalid_cards/);
  const o = buildOrder({ ...ZONE, product: '4', quantity: 2, cards: [g, w, g, w] });
  assert.equal(o.amountTotal, 8980);
  assert.equal(o.cards.length, 4);
});
