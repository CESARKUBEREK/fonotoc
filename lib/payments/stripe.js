// Adaptador de Stripe. Es el único archivo que conoce la API de Stripe:
// para cambiar de proveedor se escribe otro adaptador con las mismas tres
// funciones (createCheckout, parseWebhook, getCheckoutStatus).
import crypto from 'node:crypto';

const API = 'https://api.stripe.com/v1';
const WEBHOOK_TOLERANCE_S = 300;

function secretKey() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY no configurada');
  return key;
}

// Convierte {a:{b:[{c:1}]}} en a[b][0][c]=1, el formato que espera Stripe.
export function formEncode(obj, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') formEncode(v, key, out);
    else out.append(key, String(v));
  }
  return out;
}

async function stripe(method, path, params, idempotencyKey) {
  const headers = { Authorization: `Bearer ${secretKey()}` };
  let body;
  if (params) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = formEncode(params).toString();
  }
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const res = await fetch(API + path, { method, headers, body });
  const json = await res.json();
  if (!res.ok) {
    const e = new Error(json.error?.message || 'stripe_error');
    e.code = 'provider_error';
    throw e;
  }
  return json;
}

/**
 * Crea el pago para un pedido ya guardado.
 * order: resultado de buildOrder + { id, number }; returnUrl debe contener {SESSION_ID}.
 * Devuelve { clientSecret, providerSessionId }.
 */
export async function createCheckout(order, { returnUrl }) {
  const session = await stripe('POST', '/checkout/sessions', {
    mode: 'payment',
    ui_mode: 'form',
    integration_identifier: 'fonotap_pedido',
    locale: order.lang,
    return_url: returnUrl.replace('{SESSION_ID}', '{CHECKOUT_SESSION_ID}'),
    client_reference_id: order.id,
    customer_email: order.email || undefined,
    line_items: [{
      quantity: order.quantity,
      price_data: {
        currency: order.currency,
        unit_amount: order.unitAmount,
        product_data: { name: order.productName },
      },
    }],
    // Fonotap vende un producto físico: Managed Payments (Stripe como vendedor, solo
    // productos digitales) no admite envío, así que se desactiva en cada pago.
    managed_payments: { enabled: false },
    shipping_address_collection: { allowed_countries: ['ES', 'FR'] },
    phone_number_collection: { enabled: true },
    metadata: { order_id: order.id, order_number: order.number },
    payment_intent_data: {
      description: `Fonotap ${order.number}`,
      metadata: { order_id: order.id, order_number: order.number },
    },
  }, `checkout-${order.id}`);
  return { clientSecret: session.client_secret, providerSessionId: session.id };
}

/**
 * Fonotap Pro: página de pago de Stripe para una suscripción mensual o anual.
 * pro: { email, plan, lang, customerId, amount, interval, name }. Devuelve la URL de Stripe.
 * Sin periodo de prueba en Stripe: el primer mes gratis de Fonotap no pide tarjeta (ver lib/pro.js).
 */
export async function createProCheckout(pro, { successUrl, cancelUrl }) {
  const meta = { kind: 'pro', email: pro.email, plan: pro.plan };
  const session = await stripe('POST', '/checkout/sessions', {
    mode: 'subscription',
    locale: pro.lang,
    success_url: successUrl,
    cancel_url: cancelUrl,
    customer: pro.customerId || undefined,
    customer_email: pro.customerId ? undefined : pro.email,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: 'eur',
        unit_amount: pro.amount,
        recurring: { interval: pro.interval },
        product_data: { name: pro.name },
      },
    }],
    // Fonotap (Cyrano SAS) es el vendedor, como en los pedidos de tarjetas.
    managed_payments: { enabled: false },
    allow_promotion_codes: true,
    metadata: meta,
    subscription_data: { metadata: meta, description: pro.name },
  });
  return { url: session.url, providerSessionId: session.id };
}

/**
 * Cambia la cuota de una suscripción en vigor (hasta 5 ↔ hasta 10 tarjetas, mismo periodo).
 * Al subir, Stripe cobra en el momento la diferencia de lo que queda de periodo, y si el cobro falla
 * no cambia nada. Al bajar, la diferencia queda a favor del cliente en la próxima factura.
 */
export async function changeProPlan(subscriptionId, { plan, email, amount, interval, name, upgrade }) {
  const path = `/subscriptions/${encodeURIComponent(subscriptionId)}`;
  const sub = await stripe('GET', path);
  const item = sub.items?.data?.[0];
  if (!item) throw new Error('suscripción sin líneas');
  const product = await stripe('POST', '/products', { name });
  await stripe('POST', path, {
    items: [{ id: item.id, price_data: { currency: 'eur', product: product.id, unit_amount: amount, recurring: { interval } } }],
    proration_behavior: upgrade ? 'always_invoice' : 'create_prorations',
    payment_behavior: 'error_if_incomplete',
    description: name,
    metadata: { kind: 'pro', email, plan },
  });
}

/** Portal de Stripe para cambiar la tarjeta, ver facturas o cancelar Pro. Devuelve la URL. */
export async function createBillingPortal(customerId, { returnUrl, lang }) {
  const p = await stripe('POST', '/billing_portal/sessions', { customer: customerId, return_url: returnUrl, locale: lang });
  return p.url;
}

/** Devuelve el importe íntegro de un pago. Idempotente: repetirlo no reembolsa dos veces. */
export async function refundPayment(providerPaymentId, reason) {
  if (!providerPaymentId) throw new Error('refund sin payment_intent');
  const r = await stripe('POST', '/refunds', {
    payment_intent: providerPaymentId,
    reason: 'requested_by_customer',
    metadata: { motivo: reason },
  }, `refund-${providerPaymentId}`);
  return { refundId: r.id, status: r.status };
}

/** Estado de un pago, para la página de confirmación. */
export async function getCheckoutStatus(providerSessionId) {
  const s = await stripe('GET', `/checkout/sessions/${encodeURIComponent(providerSessionId)}`);
  return { status: s.status, paymentStatus: s.payment_status };
}

function verifySignature(rawBody, header, secret, now = Math.floor(Date.now() / 1000)) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=')).filter((p) => p.length === 2 && p[0] === 't'));
  const t = Number(parts.t);
  const v1 = header.split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  if (!t || !v1.length || Math.abs(now - t) > WEBHOOK_TOLERANCE_S) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  return v1.some((sig) => sig.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)));
}

/**
 * Verifica y traduce un webhook de Stripe a un evento propio:
 * { id, rawType, kind: 'paid'|'failed'|'expired'|'ignored', orderId, providerSessionId,
 *   providerPaymentId, email, name, phone, shipping, amountTotal, payload }
 * Devuelve null si la firma no es válida.
 */
export function parseWebhook(rawBody, headers, { now } = {}) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error('STRIPE_WEBHOOK_SECRET no configurada');
  if (!verifySignature(rawBody, headers.get('stripe-signature'), secret, now)) return null;
  const event = JSON.parse(rawBody);
  const s = event.data?.object || {};
  const pro = proEvent(event, s);
  if (pro) return { id: event.id, rawType: event.type, kind: 'pro', orderId: null, pro,
    payload: { id: event.id, type: event.type, created: event.created, livemode: event.livemode } };
  let kind = 'ignored';
  if ((event.type === 'checkout.session.completed' && s.payment_status === 'paid') ||
      event.type === 'checkout.session.async_payment_succeeded') kind = 'paid';
  else if (event.type === 'checkout.session.async_payment_failed') kind = 'failed';
  else if (event.type === 'checkout.session.expired') kind = 'expired';
  const shipping = s.collected_information?.shipping_details || s.shipping_details || null;
  return {
    id: event.id,
    rawType: event.type,
    kind,
    orderId: s.client_reference_id || s.metadata?.order_id || null,
    orderNumber: s.metadata?.order_number || null,
    lang: s.locale === 'fr' ? 'fr' : 'es',
    providerSessionId: s.id || null,
    providerPaymentId: typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id || null,
    email: s.customer_details?.email || null,
    name: s.customer_details?.name || null,
    phone: s.customer_details?.phone || null,
    shipping,
    amountTotal: s.amount_total ?? null,
    payload: { id: event.id, type: event.type, created: event.created, livemode: event.livemode },
  };
}

// Eventos de Fonotap Pro: pago de la suscripción y cambios posteriores. null si no es de Pro.
function proEvent(event, s) {
  const epoch = (t) => (t ? new Date(t * 1000).toISOString() : null);
  if (event.type === 'checkout.session.completed' && s.mode === 'subscription') {
    if (s.metadata?.kind !== 'pro') return { ignored: true };
    return {
      email: s.metadata.email || s.customer_details?.email || null, plan: s.metadata.plan || null, status: 'active',
      customer: typeof s.customer === 'string' ? s.customer : s.customer?.id || null,
      subscription: typeof s.subscription === 'string' ? s.subscription : s.subscription?.id || null,
    };
  }
  if (/^customer\.subscription\.(created|updated|deleted)$/.test(event.type)) {
    if (s.metadata?.kind && s.metadata.kind !== 'pro') return { ignored: true };
    const item = s.items?.data?.[0] || {};
    return {
      email: s.metadata?.email || null, plan: s.metadata?.plan || null,
      stripeStatus: event.type === 'customer.subscription.deleted' ? 'canceled' : s.status,
      customer: typeof s.customer === 'string' ? s.customer : s.customer?.id || null,
      subscription: s.id || null,
      current_period_end: epoch(item.current_period_end || s.current_period_end),
      cancel_at_period_end: Boolean(s.cancel_at_period_end),
    };
  }
  return null;
}

export const _test = { verifySignature };
