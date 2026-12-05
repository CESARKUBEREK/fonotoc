// Acceso a la base de datos de Fonotap (Supabase) con la clave de servicio,
// solo desde el servidor. Usa la API REST (PostgREST) sin dependencias.

function conf() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY no configuradas');
  return { url: url.replace(/\/$/, '') + '/rest/v1', key };
}

async function rest(method, path, body, prefer) {
  const { url, key } = conf();
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(url + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) {
    const e = new Error(`db ${res.status}: ${text.slice(0, 200)}`);
    e.status = res.status;
    throw e;
  }
  return text ? JSON.parse(text) : null;
}

export async function insertOrder(order) {
  const [row] = await rest('POST', '/orders?select=id,number', {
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
  }, 'return=representation');
  return row;
}

export async function setProviderSession(orderId, providerSessionId) {
  await rest('PATCH', `/orders?id=eq.${encodeURIComponent(orderId)}`, { provider_session_id: providerSessionId }, 'return=minimal');
}

/** Registra el evento; devuelve false si ya se había procesado (idempotencia). */
export async function recordEvent(ev) {
  const rows = await rest('POST', '/payment_events?on_conflict=provider,event_id&select=id', {
    provider: 'stripe', event_id: ev.id, type: ev.rawType, order_id: ev.orderId, payload: ev.payload,
  }, 'return=representation,resolution=ignore-duplicates');
  return Array.isArray(rows) && rows.length > 0;
}

export async function applyPaymentEvent(ev) {
  if (!ev.orderId || ev.kind === 'ignored') return;
  const patch = { updated_at: new Date().toISOString() };
  if (ev.kind === 'paid') {
    Object.assign(patch, {
      status: 'paid', paid_at: new Date().toISOString(),
      email: ev.email, customer_name: ev.name, phone: ev.phone, shipping: ev.shipping,
      provider_payment_id: ev.providerPaymentId,
    });
    // Un pago confirmado nunca se sobrescribe con un estado anterior.
    await rest('PATCH', `/orders?id=eq.${encodeURIComponent(ev.orderId)}&status=in.(pending,failed,expired)`, patch, 'return=minimal');
    return;
  }
  patch.status = ev.kind;
  await rest('PATCH', `/orders?id=eq.${encodeURIComponent(ev.orderId)}&status=eq.pending`, patch, 'return=minimal');
}

/** Datos públicos del pedido para la página de confirmación (sin contraseñas Wi‑Fi). */
export async function getPublicOrderBySession(providerSessionId) {
  const rows = await rest('GET', `/orders?provider_session_id=eq.${encodeURIComponent(providerSessionId)}&select=number,status,lang,product,product_name,quantity,amount_total,currency,email,cards`);
  const o = rows && rows[0];
  if (!o) return null;
  o.cards = (o.cards || []).map((c) => ({ use: c.use }));
  return o;
}
