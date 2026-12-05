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
    reason: ev.reason,
  } });
}

/** Datos públicos del pedido para la página de confirmación (sin datos de las tarjetas). */
export async function getPublicOrderBySession(providerSessionId) {
  return rpc('fonotap_order_by_session', { p_session: providerSessionId });
}

// ===== Espacio cliente =====

/** 'ok' (enviar email), 'unknown' (sin pedidos) o 'limited' (demasiados enlaces). */
export async function loginRequest(email, tokenHash) {
  return rpc('fonotap_login_request', { p_email: email, p_token_hash: tokenHash });
}

/** Canjea el enlace y abre la sesión. Devuelve el email o null. */
export async function loginVerify(tokenHash, sessionHash) {
  return rpc('fonotap_login_verify', { p_token_hash: tokenHash, p_session_hash: sessionHash });
}

export async function sessionEmail(sessionHash) {
  return rpc('fonotap_session_email', { p_session_hash: sessionHash });
}

export async function logout(sessionHash) {
  await rpc('fonotap_logout', { p_session_hash: sessionHash });
}

export async function getAccount(email) {
  return rpc('fonotap_account', { p_email: email });
}

export async function updateCard(email, code, use, data, review = 'approved') {
  try {
    return await rpc('fonotap_card_update', { p_email: email, p_code: code, p_use: use, p_data: data, p_review: review });
  } catch (e) {
    // Base sin la migración 20261206090000 todavía: función de 4 argumentos.
    if (e.status !== 404) throw e;
    return rpc('fonotap_card_update', { p_email: email, p_code: code, p_use: use, p_data: data });
  }
}

export async function getPublicCard(code) {
  return rpc('fonotap_card_public', { p_code: code });
}

// ===== Auditoría 6/12/2026: límites, contacto, control de destinos =====

export async function rateHit(bucket, windowS, max) {
  return rpc('fonotap_rate_hit', { p_bucket: bucket, p_window_s: windowS, p_max: max });
}

export async function createContactMessage(msg) {
  return rpc('fonotap_contact_create', { p: msg });
}

/** Dominios bloqueados por el equipo (tabla fonotap.blocked_domains). Caché de 5 minutos por instancia. */
let blockedCache = { at: 0, list: [] };
export async function blockedDomains() {
  if (Date.now() - blockedCache.at < 300000) return blockedCache.list;
  try {
    blockedCache = { at: Date.now(), list: (await rpc('fonotap_blocked_domains', {})) || [] };
  } catch (e) {
    console.error('blocked_domains_failed', e.message);
    blockedCache = { at: Date.now() - 240000, list: blockedCache.list }; // reintenta en 1 minuto
  }
  return blockedCache.list;
}

export async function reportCard(code, reason, message, email, ipHash) {
  return rpc('fonotap_card_report', { p_code: code, p_reason: reason, p_message: message, p_email: email, p_ip_hash: ipHash });
}
