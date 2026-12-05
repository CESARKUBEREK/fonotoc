// Acceso al espacio cliente: enlace de un solo uso por email y cookie de sesión.
// En la base solo se guardan hashes SHA-256 de los tokens.
import { sessionEmail } from './db.js';

export const SESSION_COOKIE = 'ft_session';
export const SESSION_DAYS = 30;

export function randomToken(bytes = 32) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return Buffer.from(b).toString('base64url');
}

export async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Buffer.from(d).toString('hex');
}

export function readCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export function sessionCookie(token, maxAgeSeconds = SESSION_DAYS * 86400) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

/** Las peticiones que cambian algo deben venir de la propia web (protección CSRF). */
export function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
}

export function isJson(request) {
  return (request.headers.get('content-type') || '').includes('application/json');
}

/** Email de la sesión actual, o null. */
export async function currentEmail(request) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token || !/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  return (await sessionEmail(await sha256(token))) || null;
}

export const noStore = { 'Cache-Control': 'no-store' };
