// Límite de peticiones por IP, guardado en Supabase (fonotap.rate_hits).
// Solo se guarda un hash de la IP con sal (RATE_LIMIT_SALT), nunca la IP.
// Si la base no responde, se deja pasar la petición (mejor un pedido de más que perder una venta)
// y se anota el error.
import { sha256 } from './auth.js';
import { rateHit } from './db.js';

export const LIMITS = {
  checkout: { windowS: 600, max: 10 },   // 10 intentos de pago cada 10 minutos
  contact: { windowS: 3600, max: 5 },    // 5 mensajes por hora
  report: { windowS: 3600, max: 10 },    // 10 denuncias por hora
  exchange: { windowS: 3600, max: 10 },  // 10 intercambios de contacto por hora
};

export function clientIp(request) {
  const h = request.headers;
  return (h.get('x-real-ip') || (h.get('x-forwarded-for') || '').split(',')[0] || '').trim() || 'unknown';
}

export async function ipHash(request) {
  return (await sha256(`${process.env.RATE_LIMIT_SALT || 'fonotap'}:${clientIp(request)}`)).slice(0, 32);
}

/** true si la petición puede seguir; false si superó el límite. */
export async function allow(request, name) {
  const { windowS, max } = LIMITS[name];
  try {
    return (await rateHit(`${name}:${await ipHash(request)}`, windowS, max)) !== false;
  } catch (e) {
    console.error('ratelimit_failed', name, e.message);
    return true;
  }
}

export function tooMany(windowS) {
  return Response.json({ error: 'too_many_requests' }, { status: 429, headers: { 'Retry-After': String(windowS), 'Cache-Control': 'no-store' } });
}
