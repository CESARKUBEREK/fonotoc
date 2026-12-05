// POST /api/auth/request {email, lang} — envía el enlace de acceso al espacio cliente.
// Responde siempre lo mismo, sea o no cliente el email, para no revelar quién compró.
import { randomToken, sha256, sameOrigin, isJson, noStore } from '../../lib/auth.js';
import { loginRequest } from '../../lib/db.js';
import { sendLoginEmail } from '../../lib/email.js';

export const ACCOUNT_PATH = { es: '/mi-cuenta.html', fr: '/fr/mon-compte.html' };

export default {
  async fetch(request) {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    if (!isJson(request) || !sameOrigin(request)) return Response.json({ error: 'forbidden' }, { status: 403 });
    let body;
    try { body = await request.json(); } catch { body = null; }
    const email = String((body && body.email) || '').trim().toLowerCase().slice(0, 200);
    const lang = body && body.lang === 'fr' ? 'fr' : 'es';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: 'invalid_email' }, { status: 400 });
    try {
      const token = randomToken();
      const result = await loginRequest(email, await sha256(token));
      if (result === 'ok') {
        const link = `${new URL(request.url).origin}${ACCOUNT_PATH[lang]}?acceso=${token}`;
        await sendLoginEmail(email, lang, link);
      }
      return Response.json({ ok: true }, { headers: noStore });
    } catch (e) {
      console.error('login_request_failed', e.message);
      // Solo el paso que falló, para diagnosticar la configuración; el detalle, solo en modo de prueba.
      const m = String(e.message || '');
      const stage = /RESEND_API_KEY/.test(m) ? 'email_config' : m.startsWith('email ') ? 'email' : m.startsWith('db ') ? 'db' : 'unknown';
      const testMode = /^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY || '');
      const detail = testMode && stage === 'email' ? m.slice(0, 300) : undefined;
      return Response.json({ error: 'unavailable', stage, detail }, { status: 502, headers: noStore });
    }
  },
};
