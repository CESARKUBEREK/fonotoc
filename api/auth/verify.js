// POST /api/auth/verify {token} — canjea el enlace del email y abre la sesión (cookie).
// Es un POST desde la página, no un GET del enlace: así los antivirus de correo que abren
// los enlaces no lo gastan.
import { randomToken, sha256, sessionCookie, sameOrigin, isJson, noStore } from '../../lib/auth.js';
import { loginVerify } from '../../lib/db.js';

export default {
  async fetch(request) {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    if (!isJson(request) || !sameOrigin(request)) return Response.json({ error: 'forbidden' }, { status: 403 });
    let body;
    try { body = await request.json(); } catch { body = null; }
    const token = String((body && body.token) || '');
    if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return Response.json({ error: 'invalid_link' }, { status: 400, headers: noStore });
    try {
      const session = randomToken();
      const email = await loginVerify(await sha256(token), await sha256(session));
      if (!email) return Response.json({ error: 'invalid_link' }, { status: 400, headers: noStore });
      return Response.json({ ok: true }, { headers: { ...noStore, 'Set-Cookie': sessionCookie(session) } });
    } catch (e) {
      console.error('login_verify_failed', e.message);
      return Response.json({ error: 'unavailable' }, { status: 502, headers: noStore });
    }
  },
};
