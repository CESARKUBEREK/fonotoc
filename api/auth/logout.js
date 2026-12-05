// POST /api/auth/logout — cierra la sesión.
import { readCookie, sha256, sessionCookie, sameOrigin, SESSION_COOKIE, noStore } from '../../lib/auth.js';
import { logout } from '../../lib/db.js';

export default {
  async fetch(request) {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    if (!sameOrigin(request)) return Response.json({ error: 'forbidden' }, { status: 403 });
    const token = readCookie(request, SESSION_COOKIE);
    try {
      if (token) await logout(await sha256(token));
    } catch (e) {
      console.error('logout_failed', e.message);
    }
    return Response.json({ ok: true }, { headers: { ...noStore, 'Set-Cookie': sessionCookie('', 0) } });
  },
};
