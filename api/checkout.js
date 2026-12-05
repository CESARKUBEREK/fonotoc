// POST /api/checkout — valida el pedido, lo guarda como «pendiente» y crea el pago.
import { buildOrder } from '../lib/catalog.js';
import { insertOrder, setProviderSession } from '../lib/db.js';
import { createCheckout } from '../lib/payments/stripe.js';
import { sameOrigin } from '../lib/auth.js';
import { allow, tooMany, LIMITS } from '../lib/ratelimit.js';
import { blockedDomains } from '../lib/db.js';
import { destinationFor } from '../lib/destinations.js';
import { classifyDestination } from '../lib/destinos-control.js';

const RETURN_PATH = { es: '/pedido-confirmado.html', fr: '/fr/commande-confirmee.html' };

export default {
  async fetch(request) {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    if (!(request.headers.get('content-type') || '').includes('application/json')) {
      return Response.json({ error: 'invalid_body' }, { status: 415 });
    }
    // Solo desde la propia web, y con límite por IP: cada intento crea un pedido y una sesión de pago.
    if (!sameOrigin(request)) return Response.json({ error: 'forbidden' }, { status: 403 });
    let order;
    try {
      order = buildOrder(await request.json());
    } catch (e) {
      return Response.json({ error: e.code || 'invalid_body' }, { status: 400 });
    }
    const extra = await blockedDomains();
    if (order.cards.some((c) => classifyDestination(destinationFor(c.use, c.data), extra) === 'blocked')) {
      return Response.json({ error: 'blocked_destination' }, { status: 400 });
    }
    if (!(await allow(request, 'checkout'))) return tooMany(LIMITS.checkout.windowS);
    try {
      const row = await insertOrder(order);
      Object.assign(order, { id: row.id, number: row.number });
      const origin = new URL(request.url).origin;
      const { clientSecret, providerSessionId } = await createCheckout(order, {
        returnUrl: `${origin}${RETURN_PATH[order.lang]}?session_id={SESSION_ID}`,
      });
      await setProviderSession(order.id, providerSessionId);
      return Response.json({ clientSecret, orderNumber: order.number, amountTotal: order.amountTotal });
    } catch (e) {
      console.error('checkout_failed', e.message);
      // Solo el paso que falló (sin detalles), para diagnosticar la configuración.
      const m = String(e.message || '');
      const stage = /SUPABASE_URL|SUPABASE_SERVICE/.test(m) ? 'db_config'
        : m.startsWith('db ') ? `db_${e.status || 'error'}`
        : /STRIPE_SECRET_KEY/.test(m) ? 'payment_config'
        : e.code === 'provider_error' ? 'payment' : 'unknown';
      // En modo de prueba se devuelve el mensaje del proveedor para depurar; nunca en real.
      const testMode = /^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY || '');
      const detail = testMode && stage === 'payment' ? m.slice(0, 300) : undefined;
      return Response.json({ error: 'checkout_failed', stage, detail }, { status: 502 });
    }
  },
};
