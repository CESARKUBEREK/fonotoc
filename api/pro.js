// Fonotap Pro en el espacio cliente (sesión abierta en mi-cuenta.html).
// GET  /api/pro?days=30            estado de Pro y, con Pro, estadísticas de los últimos N días
// POST /api/pro {action: …}
//   trial                          empieza el primer mes gratis (sin tarjeta, sin cobro automático)
//   checkout {plan}                URL de pago de Stripe (pro_mensual | pro_anual | pro10_mensual | pro10_anual)
//   change {plan}                  cambia entre «hasta 5» y «hasta 10» en la suscripción en vigor
//   mails {weekly, alerts}         activa o desactiva el resumen semanal y los avisos
//   portal                         URL del portal de Stripe (tarjeta, facturas, cancelar)
//   schedules_get {code}           franjas del destino programado de una tarjeta
//   schedules_set {code, items}    sustituye las franjas (solo con Pro)
//   page_get                       mini-página del negocio
//   page_set {slug, content, published}
import { currentEmail, sameOrigin, isJson, noStore } from '../lib/auth.js';
import { proStatus, proTrialStart, proCustomer, proSubscription, setMailPrefs, proApply, getStats, getSchedules, setSchedules, getPage, setPage, blockedDomains } from '../lib/db.js';
import { PLANS, planError, cleanSchedules, cleanPage, pageUrls } from '../lib/pro.js';
import { createProCheckout, createBillingPortal, changeProPlan } from '../lib/payments/stripe.js';
import { classifyDestination, hostOf } from '../lib/destinos-control.js';
import { sendTeamEmail } from '../lib/email.js';

const ACCOUNT_PATH = { es: '/mi-cuenta.html', fr: '/fr/mon-compte.html' };
const json = (body, status = 200) => Response.json(body, { status, headers: noStore });

export default {
  async fetch(request) {
    if (request.method !== 'GET' && request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } });
    if (request.method === 'POST' && (!isJson(request) || !sameOrigin(request))) return json({ error: 'forbidden' }, 403);
    try {
      const email = await currentEmail(request);
      if (!email) return json({ error: 'no_session' }, 401);
      const status = await proStatus(email);

      if (request.method === 'GET') {
        const days = [7, 30, 90, 365].includes(Number(new URL(request.url).searchParams.get('days'))) ? Number(new URL(request.url).searchParams.get('days')) : 30;
        return json({ status, stats: status.pro ? await getStats(email, days) : null });
      }

      let body;
      try { body = await request.json(); } catch { body = null; }
      const action = String((body && body.action) || '');
      const lang = body && body.lang === 'fr' ? 'fr' : 'es';
      const origin = new URL(request.url).origin;

      if (action === 'trial') {
        const s = await proTrialStart(email);
        return s ? json({ status: s }) : json({ error: 'trial_unavailable' }, 409);
      }

      if (action === 'checkout') {
        const bad = planError(body.plan, status);
        if (bad) return json({ error: bad }, bad === 'invalid_plan' ? 400 : 409);
        const plan = PLANS[body.plan];
        if (status.status === 'active' || status.status === 'past_due') return json({ error: 'already_pro' }, 409);
        const back = origin + ACCOUNT_PATH[lang];
        const { url } = await createProCheckout(
          { email, plan: body.plan, lang, customerId: await proCustomer(email), amount: plan.amount, interval: plan.interval, name: plan.name[lang] },
          { successUrl: `${back}?pro=ok#pro`, cancelUrl: `${back}#pro` });
        return json({ url });
      }

      if (action === 'change') {
        const bad = planError(body.plan, status);
        if (bad) return json({ error: bad }, bad === 'invalid_plan' ? 400 : 409);
        const current = status.status === 'active' ? await proSubscription(email) : null;
        const from = current && PLANS[current.plan], to = PLANS[body.plan];
        // Solo cambia el número de tarjetas: pasar de mes a año se hace cancelando y contratando de nuevo.
        if (!from || from.interval !== to.interval || from.cards === to.cards) return json({ error: 'change_unavailable' }, 409);
        try {
          await changeProPlan(current.subscription, { plan: body.plan, email, amount: to.amount, interval: to.interval, name: to.name[lang], upgrade: to.cards > from.cards });
        } catch (e) {
          if (e.code !== 'provider_error') throw e;
          console.error('pro_change_failed', e.message);
          return json({ error: 'change_failed' }, 402);
        }
        // Stripe también avisa por el webhook; esto evita que el cliente vea la cuota anterior mientras llega.
        const s = await proApply({ email, plan: body.plan, status: 'active', subscription: current.subscription, cancel_at_period_end: status.cancel_at_period_end });
        return json({ status: s });
      }

      if (action === 'mails') {
        if (!status.pro) return json({ error: 'not_pro' }, 402);
        if (typeof body.weekly !== 'boolean' || typeof body.alerts !== 'boolean') return json({ error: 'invalid_body' }, 400);
        const s = await setMailPrefs(email, body.weekly, body.alerts);
        return s ? json({ status: s }) : json({ error: 'not_found' }, 404);
      }

      if (action === 'portal') {
        const customer = await proCustomer(email);
        if (!customer) return json({ error: 'no_customer' }, 409);
        return json({ url: await createBillingPortal(customer, { returnUrl: `${origin}${ACCOUNT_PATH[lang]}#pro`, lang }) });
      }

      const code = String((body && body.code) || '');
      if (action === 'schedules_get') {
        if (!/^[a-z2-9]{8}$/.test(code)) return json({ error: 'invalid_card' }, 400);
        return json({ items: await getSchedules(email, code) });
      }

      if (action === 'schedules_set') {
        if (!status.pro) return json({ error: 'not_pro' }, 402);
        if (!/^[a-z2-9]{8}$/.test(code)) return json({ error: 'invalid_card' }, 400);
        let items;
        try { items = cleanSchedules(body.items); } catch (e) { return json({ error: e.code }, 400); }
        // Mismo control que el destino normal: bloqueado no se guarda; dominio nuevo, «pendiente».
        const extra = await blockedDomains();
        for (const it of items) {
          const r = classifyDestination(it.url, extra);
          if (r === 'blocked') return json({ error: 'blocked_destination' }, 400);
          it.review_status = r === 'pending' ? 'pending' : 'approved';
        }
        const saved = await setSchedules(email, code, items);
        if (!saved) return json({ error: 'not_found' }, 404);
        const pending = items.filter((i) => i.review_status === 'pending');
        if (pending.length) {
          await sendTeamEmail(`[Revisar destino programado] Tarjeta ${code}`, [
            ['Tarjeta', code], ['Cliente', email], ['Destinos nuevos', pending.map((i) => hostOf(i.url) || i.url).join(', ')],
            ['Qué hacer', `Si es correcto: update fonotap.card_schedules set review_status = 'approved' where card_id = (select id from fonotap.cards where code = '${code}');`],
          ]).catch((e) => console.error('team_email_failed', e.message));
        }
        return json({ items: saved });
      }

      if (action === 'page_get') return json({ page: await getPage(email) });

      if (action === 'page_set') {
        if (!status.pro) return json({ error: 'not_pro' }, 402);
        let page;
        try { page = cleanPage(body); } catch (e) { return json({ error: e.code }, 400); }
        const extra = await blockedDomains();
        if (pageUrls(page.content).some((u) => classifyDestination(u, extra) === 'blocked')) return json({ error: 'blocked_destination' }, 400);
        const saved = await setPage(email, page);
        if (saved && saved.error) return json({ error: saved.error }, 409);
        return json({ page: saved });
      }

      return json({ error: 'invalid_action' }, 400);
    } catch (e) {
      console.error('pro_failed', e.message);
      if (/not_pro/.test(e.message)) return json({ error: 'not_pro' }, 402);
      return json({ error: 'server_error' }, 500);
    }
  },
};
