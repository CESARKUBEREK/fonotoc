// POST /api/stripe-webhook — confirmación del pago enviada por Stripe.
import { parseWebhook, refundPayment } from '../lib/payments/stripe.js';
import { recordEvent, applyPaymentEvent, proApply } from '../lib/db.js';
import { proStatusFromStripe } from '../lib/pro.js';
import { shippingZone } from '../lib/catalog.js';
import { sendEmail, sendTeamEmail } from '../lib/email.js';

const ZONE_EMAIL = {
  es: {
    subject: 'Su pedido Fonotap ha sido anulado y reembolsado',
    body: (n) => `Hola:\n\nPor ahora solo enviamos a España peninsular, Baleares y Francia metropolitana, y la dirección de su pedido ${n} está fuera de esa zona (Canarias, Ceuta, Melilla o ultramar). Hemos anulado el pedido y devuelto el importe íntegro a su medio de pago: lo verá en unos días, según su banco.\n\nSi tiene otra dirección de entrega dentro de la zona, puede volver a pedir en https://fonotap.com/pedido.html o escribirnos a contact@fonotap.com.\n\nFonotap`,
  },
  fr: {
    subject: 'Votre commande Fonotap a été annulée et remboursée',
    body: (n) => `Bonjour,\n\nPour l’instant, nous livrons uniquement la France métropolitaine, l’Espagne péninsulaire et les Baléares. L’adresse de votre commande ${n} est hors de cette zone (outre-mer, Canaries, Ceuta ou Melilla). Nous avons annulé la commande et remboursé l’intégralité du montant sur votre moyen de paiement : il apparaîtra sous quelques jours selon votre banque.\n\nSi vous avez une autre adresse de livraison dans la zone, vous pouvez recommander sur https://fonotap.com/fr/commande.html ou nous écrire à contact@fonotap.com.\n\nFonotap`,
  },
};

/** Si el pago llegó con una dirección fuera de zona, lo reembolsa y convierte el evento en 'refunded'. */
export async function enforceShippingZone(ev, refund = refundPayment) {
  if (ev.kind !== 'paid') return ev;
  const addr = ev.shipping && ev.shipping.address;
  if (!addr) return ev; // sin dirección no hay nada que comprobar (no debería ocurrir: se pide siempre)
  const zone = shippingZone(addr.country, addr.postal_code);
  if (zone.ok) return ev;
  await refund(ev.providerPaymentId, `envio_fuera_de_zona ${addr.country} ${addr.postal_code}`);
  return { ...ev, kind: 'refunded', reason: `Reembolsado: envío fuera de zona (${addr.country} ${addr.postal_code})`, zoneError: zone.error };
}

async function notifyZoneRefund(ev) {
  const lang = ev.lang === 'fr' ? 'fr' : 'es';
  const number = ev.orderNumber || '';
  const tasks = [sendTeamEmail(`[Pedido reembolsado] ${number} — envío fuera de zona`, [
    ['Pedido', number], ['Email', ev.email], ['Dirección', JSON.stringify(ev.shipping && ev.shipping.address)], ['Motivo', ev.reason],
  ])];
  if (ev.email) tasks.push(sendEmail({ to: ev.email, subject: ZONE_EMAIL[lang].subject, text: ZONE_EMAIL[lang].body(number), html: `<pre style="font-family:Arial,Helvetica,sans-serif;white-space:pre-wrap">${ZONE_EMAIL[lang].body(number).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</pre>` }));
  for (const r of await Promise.allSettled(tasks)) if (r.status === 'rejected') console.error('zone_email_failed', r.reason && r.reason.message);
}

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
      // Fonotap Pro: suscripción pagada, renovada, con pago pendiente o cancelada.
      if (ev.kind === 'pro') {
        const p = ev.pro;
        const status = p.status || proStatusFromStripe(p.stripeStatus);
        if (!p.ignored && status) {
          await proApply({ email: p.email, plan: p.plan, status, customer: p.customer, subscription: p.subscription,
            current_period_end: p.current_period_end, cancel_at_period_end: p.cancel_at_period_end });
        }
        return Response.json({ received: true });
      }
      ev = await enforceShippingZone(ev);
      // Se aplica siempre, también en los reintentos de Stripe: si un intento anterior falló
      // después de registrar el evento, el pedido se quedaría sin actualizar. Aplicarlo dos veces
      // no cambia nada (cada estado solo avanza desde los anteriores) y el reembolso es idempotente.
      await applyPaymentEvent(ev);
      if (isNew && ev.kind === 'refunded') await notifyZoneRefund(ev);
      return Response.json({ received: true });
    } catch (e) {
      // 500 para que Stripe reintente.
      console.error('webhook_failed', ev.id, e.message);
      return new Response('error', { status: 500 });
    }
  },
};
