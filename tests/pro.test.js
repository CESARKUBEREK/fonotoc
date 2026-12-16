import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { scanContext, cleanSchedules, cleanPage, slugify, proStatusFromStripe, PLANS, planError, pageUrls } from '../lib/pro.js';
import { parseWebhook } from '../lib/payments/stripe.js';
import { renderPage } from '../api/n.js';

const H = (o) => new Headers(o);

test('lectura: canal por el parámetro del chip o del QR, tipo de teléfono y país, sin IP', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)';
  assert.deepEqual(scanContext(new URL('https://fonotap.com/api/t?code=abcd2345&n=1'), H({ 'user-agent': iphone, 'x-vercel-ip-country': 'fr' })),
    { channel: 'nfc', device: 'ios', country: 'FR' });
  assert.deepEqual(scanContext(new URL('https://fonotap.com/api/t?code=abcd2345&q=1'), H({ 'user-agent': 'Linux; Android 15', 'x-forwarded-for': '1.2.3.4' })),
    { channel: 'qr', device: 'android', country: null });
  assert.equal(scanContext(new URL('https://fonotap.com/api/t?code=abcd2345'), H({})).channel, 'desconocido');
  assert.equal(scanContext(new URL('https://fonotap.com/api/t?code=abcd2345'), H({ 'x-vercel-ip-country': 'XXX' })).country, null);
});

test('destino programado: días, horas, enlace y máximo 6 franjas', () => {
  assert.deepEqual(cleanSchedules([{ weekdays: [5, 1, 1, '3', 9], start: '12:00', end: '16:00', url: 'carta.example.com/mediodia' }]),
    [{ weekdays: [1, 3, 5], start: '12:00', end: '16:00', url: 'https://carta.example.com/mediodia' }]);
  assert.deepEqual(cleanSchedules([]), []);
  assert.throws(() => cleanSchedules([{ weekdays: [], start: '12:00', end: '13:00', url: 'https://a.es' }]), /missing_weekdays/);
  assert.throws(() => cleanSchedules([{ weekdays: [1], start: '25:00', end: '13:00', url: 'https://a.es' }]), /invalid_time/);
  assert.throws(() => cleanSchedules([{ weekdays: [1], start: '13:00', end: '13:00', url: 'https://a.es' }]), /invalid_time/);
  assert.throws(() => cleanSchedules([{ weekdays: [1], start: '12:00', end: '13:00', url: 'javascript:alert(1)' }]), /invalid_url/);
  assert.throws(() => cleanSchedules(Array(7).fill({ weekdays: [1], start: '12:00', end: '13:00', url: 'https://a.es' })), /too_many/);
  assert.throws(() => cleanSchedules('x'), /invalid_schedules/);
});

test('mini-página: dirección, nombre obligatorio, enlaces válidos y direcciones reservadas', () => {
  const p = cleanPage({ slug: 'Bar-Pepe', published: true, content: { name: ' Bar Pepe ', hours: 'L–V 8–16\nS 9–14', review_url: 'g.page/r/x', links: [{ label: 'Carta', url: 'https://carta.example.com' }, { label: '', url: '' }], hack: 1 } });
  assert.equal(p.slug, 'bar-pepe');
  assert.equal(p.published, true);
  assert.deepEqual(p.content, { name: 'Bar Pepe', hours: 'L–V 8–16\nS 9–14', review_url: 'https://g.page/r/x', links: [{ label: 'Carta', url: 'https://carta.example.com/' }], lang: 'es' });
  assert.deepEqual(pageUrls(p.content), ['https://g.page/r/x', 'https://carta.example.com/']);
  assert.throws(() => cleanPage({ slug: 'a', content: { name: 'x' } }), /invalid_slug/);
  assert.throws(() => cleanPage({ slug: 'admin', content: { name: 'x' } }), /slug_taken/);
  assert.throws(() => cleanPage({ slug: 'bar-pepe', content: {} }), /missing_name/);
  assert.throws(() => cleanPage({ slug: 'bar-pepe', content: { name: 'x', menu_url: 'javascript:x' } }), /invalid_url/);
  assert.throws(() => cleanPage({ slug: 'bar-pepe', content: { name: 'x', links: [{ label: 'a', url: 'nope' }] } }), /invalid_url/);
  assert.equal(slugify('Café & Bar Pepe, Toulouse!'), 'cafe-bar-pepe-toulouse');
});

test('mini-página pública: escapa el texto y no enlaza dominios bloqueados', () => {
  const html = renderPage({ name: '<script>x</script>', review_url: 'https://g.page/r/x', menu_url: 'https://malo.example.com/', lang: 'fr' }, ['malo.example.com']);
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('Laisser un avis sur Google'));
  assert.ok(!html.includes('malo.example.com'));
});

test('planes: 9,90 € al mes y 99 € al año, del catálogo', () => {
  assert.equal(PLANS.pro_mensual.amount, 990);
  assert.equal(PLANS.pro_mensual.interval, 'month');
  assert.equal(PLANS.pro_anual.amount, 9900);
  assert.equal(PLANS.pro_anual.interval, 'year');
});

test('cuotas: hasta 5 tarjetas, 9,90 €; hasta 10, 18 €; nadie contrata una que no cubra sus tarjetas', () => {
  assert.deepEqual([PLANS.pro10_mensual.amount, PLANS.pro10_anual.amount], [1800, 18000]);
  assert.equal(planError('pro_mensual', { cards: 5 }), null);
  assert.equal(planError('pro_mensual', { cards: 6 }), 'too_many_cards');
  assert.equal(planError('pro10_anual', { cards: 10 }), null);
  assert.equal(planError('pro10_anual', { cards: 11 }), 'too_many_cards');
  assert.equal(planError('constructor', { cards: 1 }), 'invalid_plan');
  // Base sin la migración 20261216020000: no se cobra una cuota que la base no sabría guardar.
  assert.equal(planError('pro10_mensual', {}), 'plan_unavailable');
  assert.equal(planError('pro_mensual', {}), null);
});

test('estados de Stripe', () => {
  assert.equal(proStatusFromStripe('trialing'), 'active');
  assert.equal(proStatusFromStripe('past_due'), 'past_due');
  assert.equal(proStatusFromStripe('unpaid'), 'canceled');
  assert.equal(proStatusFromStripe('incomplete'), null);
});

test('webhook de Pro: pago de la suscripción y cambios posteriores', () => {
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
  const t = 1_800_000_000;
  const sign = (obj) => {
    const body = JSON.stringify(obj);
    const sig = crypto.createHmac('sha256', 'whsec_test').update(`${t}.${body}`).digest('hex');
    return parseWebhook(body, H({ 'stripe-signature': `t=${t},v1=${sig}` }), { now: t });
  };
  const done = sign({ id: 'evt_p1', type: 'checkout.session.completed', data: { object: {
    mode: 'subscription', customer: 'cus_1', subscription: 'sub_1', payment_status: 'paid',
    metadata: { kind: 'pro', email: 'ana@bar.es', plan: 'pro_mensual' } } } });
  assert.equal(done.kind, 'pro');
  assert.equal(done.orderId, null);
  assert.deepEqual(done.pro, { email: 'ana@bar.es', plan: 'pro_mensual', status: 'active', customer: 'cus_1', subscription: 'sub_1' });

  const upd = sign({ id: 'evt_p2', type: 'customer.subscription.updated', data: { object: {
    id: 'sub_1', customer: 'cus_1', status: 'past_due', cancel_at_period_end: true,
    items: { data: [{ current_period_end: 1_801_000_000 }] }, metadata: { kind: 'pro', email: 'ana@bar.es', plan: 'pro_mensual' } } } });
  assert.equal(upd.pro.stripeStatus, 'past_due');
  assert.equal(upd.pro.cancel_at_period_end, true);
  assert.equal(upd.pro.current_period_end, new Date(1_801_000_000 * 1000).toISOString());

  const del = sign({ id: 'evt_p3', type: 'customer.subscription.deleted', data: { object: { id: 'sub_1', status: 'active', metadata: {} } } });
  assert.equal(del.pro.stripeStatus, 'canceled');

  // Un pago de tarjetas sigue siendo un pedido, no Pro.
  const order = sign({ id: 'evt_o', type: 'checkout.session.completed', data: { object: { mode: 'payment', payment_status: 'paid', client_reference_id: 'ord-1' } } });
  assert.equal(order.kind, 'paid');
  assert.equal(order.orderId, 'ord-1');
});

test('/t/: manda canal, teléfono y país, y sigue el destino programado de la franja', async () => {
  const { default: t } = await import('../api/t.js');
  process.env.SUPABASE_URL = 'https://db.example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
  const sent = [];
  const realFetch = globalThis.fetch;
  let card;
  globalThis.fetch = async (url, opt) => {
    sent.push([String(url), JSON.parse(opt.body)]);
    const body = String(url).endsWith('fonotap_blocked_domains') ? [] : card;
    return new Response(JSON.stringify(body), { status: 200 });
  };
  try {
    card = { use: 'whatsapp', data: { phone: '+34600000000' }, active: true, lang: 'es', review_status: 'approved',
      scheduled: { url: 'https://carta.example.com/mediodia', review_status: 'approved' } };
    const r = await t.fetch(new Request('https://fonotap.com/api/t?code=abcd2345&n=1', { headers: { 'user-agent': 'Android 15', 'x-vercel-ip-country': 'ES' } }));
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), 'https://carta.example.com/mediodia');
    assert.deepEqual(sent[0][1], { p_code: 'abcd2345', p_channel: 'nfc', p_device: 'android', p_country: 'ES' });

    card = { ...card, scheduled: null };
    const r2 = await t.fetch(new Request('https://fonotap.com/api/t?code=abcd2345&q=1'));
    assert.equal(r2.headers.get('location'), 'https://wa.me/34600000000');

    card = { ...card, scheduled: { url: 'https://nuevo.example.org/', review_status: 'pending' } };
    const r3 = await t.fetch(new Request('https://fonotap.com/api/t?code=abcd2345'));
    assert.equal(r3.status, 200); // página intermedia antes de salir
    assert.ok((await r3.text()).includes('nuevo.example.org'));
  } finally {
    globalThis.fetch = realFetch;
  }
});
