// POST /api/stripe-webhook — confirmación del pago enviada por Stripe.
import { parseWebhook } from '../lib/payments/stripe.js';
import { recordEvent, applyPaymentEvent } from '../lib/db.js';

export default {
  async fetch(request) {
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    const raw = await request.text();
    let ev;
    try {
      ev = parseWebhook(raw, request.headers);
    } catch (e) {
      console.error('webhook_config', e.message);
      return new Response('config', { status: 500 });
    }
    if (!ev) return new Response('invalid signature', { status: 400 });
    try {
      const isNew = await recordEvent(ev);
      if (isNew) await applyPaymentEvent(ev);
      return Response.json({ received: true });
    } catch (e) {
      // 500 para que Stripe reintente.
      console.error('webhook_failed', ev.id, e.message);
      return new Response('error', { status: 500 });
    }
  },
};
