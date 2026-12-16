// GET /api/avisos-equipo — tarea diaria de Vercel (vercel.json → crons): resumen semanal y avisos de tarjeta parada.
// Vercel añade «Authorization: Bearer <CRON_SECRET>». Sin esa variable configurada no se envía nada.
import crypto from 'node:crypto';
import { claimAlerts, claimWeekly, releaseMail } from '../lib/db.js';
import { runTeamMails } from '../lib/equipo.js';
import { sendEmail, TEAM_EMAIL } from '../lib/email.js';

const sha = (s) => crypto.createHash('sha256').update(s).digest();

export default {
  async fetch(request) {
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
    const secret = process.env.CRON_SECRET;
    if (!secret || !crypto.timingSafeEqual(sha(request.headers.get('authorization') || ''), sha(`Bearer ${secret}`))) return new Response(null, { status: 401 });
    // Se comprueba antes de reservar nada en la base.
    if (!process.env.RESEND_API_KEY) return Response.json({ error: 'email_config' }, { status: 500 });
    try {
      const done = await runTeamMails({
        claimWeekly, claimAlerts, release: releaseMail,
        send: (m) => sendEmail({ ...m, replyTo: TEAM_EMAIL() }),
        wait: () => new Promise((ok) => setTimeout(ok, 600)),
      });
      return Response.json(done, { status: done.failed ? 500 : 200 });
    } catch (e) {
      console.error('team_mails_failed', e.message);
      return Response.json({ error: 'server_error' }, { status: 500 });
    }
  },
};
