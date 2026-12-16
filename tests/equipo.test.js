import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { alertEmail, weeklyEmail, runTeamMails } from '../lib/equipo.js';
import { changeProPlan } from '../lib/payments/stripe.js';
import cron from '../api/avisos-equipo.js';
import pro from '../api/pro.js';

const week = { email: 'ana@bar.es', lang: 'es', from: '2026-12-07', to: '2026-12-13', total: 38, previous: 31, alerted: ['bbbbbbbb'],
  cards: [{ code: 'aaaaaaaa', use: 'resenas', staff: 'Lucía <b>', scans: 38, previous: 28, quiet_days: null }, { code: 'bbbbbbbb', use: 'resenas', staff: null, scans: 0, previous: 3, quiet_days: 9 }] };
const alert = { email: 'ana@bar.es', lang: 'fr', cards: [{ code: 'bbbbbbbb', staff: 'Thomas', days: 9 }] };

test('resumen semanal: cifras, nombres escapados y tarjeta sin nombre por su referencia', () => {
  const m = weeklyEmail(week);
  assert.equal(m.subject, 'Su semana: 38 toques en sus tarjetas');
  assert.ok(m.text.includes('Semana del 7 al 13 de diciembre'));
  assert.ok(m.html.includes('Lucía &lt;b&gt;') && !m.html.includes('Lucía <b>'));
  assert.ok(m.text.includes('Tarjeta de reseñas (ref. bbbbbbbb): 0') && m.text.includes('9 días sin uso'));
  assert.ok(m.text.includes('No equivale a una reseña publicada'));
  assert.ok(m.html.includes('https://fonotap.com/mi-cuenta.html#pro'));
  assert.ok(weeklyEmail({ ...week, from: '2026-11-30', to: '2026-12-06' }).text.includes('Semana del 30 de noviembre al 6 de diciembre'));
  assert.equal(weeklyEmail({ ...week, lang: 'fr', total: 1 }).subject, 'Votre semaine : 1 lecture de vos cartes');
});

test('aviso: una tarjeta o varias, en el idioma del cliente; el asunto no admite saltos de línea', () => {
  assert.equal(alertEmail(alert).subject, 'Carte de Thomas : 9 jours sans utilisation');
  const m = alertEmail({ lang: 'es', cards: [{ code: 'a', staff: 'Ana\nBcc: x', days: 8 }] });
  assert.ok(!/\n/.test(m.subject));
  const two = alertEmail({ lang: 'es', cards: [...alert.cards, { code: 'cccccccc', staff: '', days: 12 }] });
  assert.equal(two.subject, '2 tarjetas llevan más de una semana sin uso');
  assert.ok(two.text.includes('- Thomas · 9 días sin uso'));
});

test('envío: lo que falla se libera al final, no antes', async () => {
  const log = [];
  let w = [week], a = [alert];
  const done = await runTeamMails({
    claimWeekly: async () => { const r = w; w = []; return r; }, claimAlerts: async () => { const r = a; a = []; return r; },
    send: async (m) => { log.push(m.subject); if (/semana/.test(m.subject)) throw new Error('x'); },
    release: async (...x) => { log.push(x); }, wait: async () => {},
  });
  assert.deepEqual(done, { weekly: 0, alerts: 1, failed: 1 });
  assert.deepEqual(log.at(-1), ['weekly', 'ana@bar.es', ['bbbbbbbb']]);
  assert.equal(log.length, 3);
});

test('envío: sin tiempo, lo reservado queda para el día siguiente', async () => {
  let t = 0; const released = [];
  const jobs = Array.from({ length: 3 }, (_, i) => ({ ...alert, email: `c${i}@bar.es` }));
  const done = await runTeamMails({ claimWeekly: async () => [], claimAlerts: async () => jobs, send: async () => { t += 60; }, wait: async () => {},
    release: async (k, e) => { released.push(e); }, now: () => t }, { batch: 3, budgetMs: 100 });
  assert.equal(done.alerts, 2);
  assert.deepEqual(released, ['c2@bar.es']);
});

test('la tarea diaria exige CRON_SECRET', async () => {
  const call = (h = {}) => cron.fetch(new Request('https://fonotap.com/api/avisos-equipo', { headers: h }));
  delete process.env.CRON_SECRET;
  assert.equal((await call({ authorization: 'Bearer undefined' })).status, 401);
  process.env.CRON_SECRET = 'secreto-de-prueba';
  assert.equal((await call()).status, 401);
  assert.equal((await call({ authorization: 'Bearer otro' })).status, 401);
  delete process.env.RESEND_API_KEY;
  assert.equal((await call({ authorization: 'Bearer secreto-de-prueba' })).status, 500); // sin email no reserva nada
  const v = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.deepEqual(v.crons, [{ path: '/api/avisos-equipo', schedule: '0 6 * * *' }]);
});

test('cambio de cuota: al subir cobra ya la diferencia y, si falla, no cambia', async () => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_x';
  const calls = []; const real = globalThis.fetch;
  globalThis.fetch = async (url, o) => { calls.push([o.method, String(url).replace('https://api.stripe.com/v1', ''), new URLSearchParams(o.body || '')]);
    return Response.json(o.method === 'GET' ? { items: { data: [{ id: 'si_1' }] } } : { id: 'prod_1' }); };
  try {
    await changeProPlan('sub_1', { plan: 'pro10_mensual', email: 'ana@bar.es', amount: 1800, interval: 'month', name: 'Pro 10', upgrade: true });
    const [m, path, b] = calls.at(-1);
    assert.deepEqual([m, path], ['POST', '/subscriptions/sub_1']);
    assert.equal(b.get('items[0][id]'), 'si_1');
    assert.equal(b.get('items[0][price_data][unit_amount]'), '1800');
    assert.equal(b.get('proration_behavior'), 'always_invoice');
    assert.equal(b.get('payment_behavior'), 'error_if_incomplete');
    assert.equal(b.get('metadata[plan]'), 'pro10_mensual');
  } finally { globalThis.fetch = real; }
});

test('/api/pro change: solo con suscripción activa, mismo periodo y cuota que cubra las tarjetas', async () => {
  process.env.SUPABASE_URL = 'https://db.example.supabase.co'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
  const real = globalThis.fetch; let status, sub, stripeCalls = 0;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('api.stripe.com')) { stripeCalls++; return Response.json({ id: 'p', items: { data: [{ id: 'si_1' }] } }); }
    if (u.endsWith('session_email')) return Response.json('ana@bar.es');
    if (u.endsWith('pro_status')) return Response.json(status);
    if (u.endsWith('pro_subscription')) return Response.json(sub);
    if (u.endsWith('pro_apply')) return Response.json({ ...status, plan: 'pro10_mensual' });
    return Response.json(null);
  };
  const change = async (plan) => { const r = await pro.fetch(new Request('https://fonotap.com/api/pro', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://fonotap.com', cookie: COOKIE }, body: JSON.stringify({ action: 'change', plan }) })); return [r.status, await r.json()]; };
  const COOKIE = `${(await import('../lib/auth.js')).COOKIE || 'ft_session'}=${'a'.repeat(43)}`;
  try {
    status = { pro: true, status: 'active', plan: 'pro_mensual', cards: 7 }; sub = { subscription: 'sub_1', plan: 'pro_mensual' };
    assert.deepEqual(await change('pro10_anual'), [409, { error: 'change_unavailable' }]);
    assert.deepEqual(await change('pro_anual'), [409, { error: 'too_many_cards' }]);
    assert.equal(stripeCalls, 0);
    const ok = await change('pro10_mensual'); assert.equal(ok[0], 200); assert.equal(ok[1].status.plan, 'pro10_mensual');
    status = { ...status, status: 'trial' };
    assert.deepEqual(await change('pro10_mensual'), [409, { error: 'change_unavailable' }]);
  } finally { globalThis.fetch = real; }
});
