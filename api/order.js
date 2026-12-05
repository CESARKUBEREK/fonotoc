// GET /api/order?session_id=… — estado del pedido para la página de confirmación.
import { getPublicOrderBySession } from '../lib/db.js';
import { getCheckoutStatus } from '../lib/payments/stripe.js';

export default {
  async fetch(request) {
    const id = new URL(request.url).searchParams.get('session_id') || '';
    if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(id)) return Response.json({ error: 'invalid_session' }, { status: 400 });
    try {
      const order = await getPublicOrderBySession(id);
      if (!order) return Response.json({ error: 'not_found' }, { status: 404 });
      // Si el webhook aún no llegó, se consulta a Stripe solo para mostrarlo.
      if (order.status === 'pending') {
        const s = await getCheckoutStatus(id);
        if (s.status === 'complete' && s.paymentStatus === 'paid') order.status = 'paid';
        else if (s.status === 'complete') order.status = 'processing';
        else if (s.status === 'expired') order.status = 'expired';
      }
      return Response.json(order, { headers: { 'Cache-Control': 'no-store' } });
    } catch (e) {
      console.error('order_lookup_failed', e.message);
      return Response.json({ error: 'lookup_failed' }, { status: 502 });
    }
  },
};
