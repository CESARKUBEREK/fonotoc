// GET /api/config — clave pública de Stripe para el navegador.
export default {
  fetch() {
    const key = process.env.STRIPE_PUBLISHABLE_KEY || '';
    return Response.json({ stripePublishableKey: key }, { headers: { 'Cache-Control': 'public, max-age=300' } });
  },
};
