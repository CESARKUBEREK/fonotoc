// POST /api/report — denuncia de una tarjeta desde /t/<código>?denunciar=1.
// Acepta el formulario HTML (sin JavaScript) o JSON. Guarda la denuncia, avisa al equipo y, con
// 3 denuncias de IP distintas en 7 días, la tarjeta pasa a revisión (página intermedia).
import { sameOrigin, noStore } from '../lib/auth.js';
import { allow, ipHash, LIMITS } from '../lib/ratelimit.js';
import { reportCard } from '../lib/db.js';
import { sendTeamEmail } from '../lib/email.js';

const REASONS = ['fraude', 'contenido', 'no_funciona', 'otro'];
const T = {
  es: { ok: ['Gracias', 'Hemos recibido su denuncia y la revisaremos.'], err: ['No se ha podido enviar', 'Inténtelo de nuevo más tarde o escríbanos a contact@fonotap.com.'], many: ['Demasiados envíos', 'Espere un rato antes de volver a intentarlo.'] },
  fr: { ok: ['Merci', 'Nous avons bien reçu votre signalement et nous allons l’examiner.'], err: ['Envoi impossible', 'Réessayez plus tard ou écrivez-nous à contact@fonotap.com.'], many: ['Trop d’envois', 'Patientez un moment avant de réessayer.'] },
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function answer(lang, [title, text], status) {
  return new Response(`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${esc(title)}</title>
<style>body{margin:0;background:#FBF6EE;color:#1A1714;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}main{max-width:440px;margin:0 auto;padding:40px 20px}.card{background:#fff;border:1px solid #E6DED2;border-radius:24px;padding:28px 24px;text-align:center}h1{font-size:26px;margin:0 0 8px}p{margin:0;color:#6B635A}</style>
</head><body><main><div class="card"><h1>${esc(title)}</h1><p>${esc(text)}</p></div></main></body></html>`,
  { status, headers: { ...noStore, 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow' } });
}

export default {
  async fetch(request) {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    const type = request.headers.get('content-type') || '';
    let body = {};
    try {
      body = type.includes('application/json') ? await request.json()
        : Object.fromEntries(new URLSearchParams(await request.text()));
    } catch { body = {}; }
    const lang = body.lang === 'fr' ? 'fr' : 'es';
    if (!sameOrigin(request)) return answer(lang, T[lang].err, 403);
    const code = String(body.code || '').toLowerCase();
    const reason = REASONS.includes(body.reason) ? body.reason : 'otro';
    const message = String(body.message || '').slice(0, 2000).trim();
    const email = String(body.email || '').slice(0, 200).trim();
    if (!/^[a-z2-9]{8}$/.test(code)) return answer(lang, T[lang].err, 400);
    if (!(await allow(request, 'report'))) return answer(lang, T[lang].many, 429);
    try {
      const r = await reportCard(code, reason, message, email, await ipHash(request));
      if (!r) return answer(lang, T[lang].err, 404);
      try {
        await sendTeamEmail(`[Denuncia${r.flagged ? ' · tarjeta en revisión' : ''}] Tarjeta ${code} — ${reason}`, [
          ['Tarjeta', code], ['Motivo', reason], ['Detalles', message], ['Email de quien denuncia', email],
          ['Denuncias (7 días)', String(r.reports)],
          ['Qué hacer', `select * from fonotap.cards_to_review; después select fonotap.review_card('${code}', 'approved'); (o 'blocked')`],
        ], /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined);
      } catch (e) {
        console.error('report_email_failed', e.message);
      }
      return answer(lang, T[lang].ok, 200);
    } catch (e) {
      console.error('report_failed', e.message);
      return answer(lang, T[lang].err, 502);
    }
  },
};
