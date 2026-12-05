// Acceso a los pedidos de Fonotap (esquema «fonotap» en el proyecto Supabase DOrkesta).
// Solo desde el servidor, con la clave de servicio, y solo a través de las funciones
// public.fonotap_* (ver supabase/migrations). No toca ninguna tabla de Orkesta.

function conf() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY no configuradas');
  return { url: url.replace(/\/$/, '') + '/rest/v1/rpc/', key };
}

async function rpc(fn, args) {
  const { url, key } = conf();
  const res = await fetch(url + fn, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  if (!res.ok) {
    const e = new Error(`db ${fn} ${res.status}: ${text.slice(0, 200)}`);
    e.status = res.status;
    throw e;
  }
  return text ? JSON.parse(text) : null;
}

export async function insertOrder(order) {
  const rows = await rpc('fonotap_create_order', { p: {
    lang: order.lang,
    product: order.productCode,
    product_name: order.productName,
    quantity: order.quantity,
    unit_amount: order.unitAmount,
    amount_total: order.amountTotal,
    currency: order.currency,
    cards: order.cards,
    email: order.email,
    business: order.business,
  } });
  return rows[0];
}

export async function setProviderSession(orderId, providerSessionId) {
  await rpc('fonotap_set_session', { p_order: orderId, p_session: providerSessionId });
}

/** Registra el evento; devuelve false si ya se había procesado (idempotencia). */
export async function recordEvent(ev) {
  return rpc('fonotap_record_event', {
    p_provider: 'stripe', p_event_id: ev.id, p_type: ev.rawType, p_order: ev.orderId, p_payload: ev.payload,
  });
}

export async function applyPaymentEvent(ev) {
  if (!ev.orderId || ev.kind === 'ignored') return;
  await rpc('fonotap_apply_payment', { p_order: ev.orderId, p_kind: ev.kind, p: {
    email: ev.email, name: ev.name, phone: ev.phone, shipping: ev.shipping, payment_id: ev.providerPaymentId,
  } });
}

/** Datos públicos del pedido para la página de confirmación (sin datos de las tarjetas). */
export async function getPublicOrderBySession(providerSessionId) {
  return rpc('fonotap_order_by_session', { p_session: providerSessionId });
}
