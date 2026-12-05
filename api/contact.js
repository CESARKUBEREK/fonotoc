// POST /api/contact — formulario de contacto (contacto.html y fr/contact.html).
// Envía el mensaje a contact@fonotap.com (responder = responder al cliente) y guarda una copia
// en Supabase para que no se pierda si falla el email. No envía nada al remitente: así el
// formulario no puede usarse para mandar correos a terceros.
import { sameOrigin, isJson, noStore } from '../lib/auth.js';
import { allow, tooMany, LIMITS } from '../lib/ratelimit.js';
import { createContactMessage } from '../lib/db.js';
import { sendTeamEmail } from '../lib/email.js';

export const TOPICS = {
  es: { pregunta: 'Pregunta sobre un producto', equipo: 'Presupuesto: equipo o más de 10 tarjetas', eventos: 'Tarjetas para eventos', pedido: 'Un pedido ya hecho', otro: 'Otro' },
  fr: { pregunta: 'Question sur un produit', equipo: 'Devis : équipe ou plus de 10 cartes', eventos: 'Cartes pour événements', pedido: 'Une commande déjà passée', otro: 'Autre' },
};

const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max) : '');

/** Valida el formulario. Devuelve { ok: true, msg } o { ok: false, error }. */
export function parseContact(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'invalid_body' };
  const lang = body.lang === 'fr' ? 'fr' : 'es';
  const msg = {
    lang,
    name: text(body.nombre, 120),
    email: text(body.email, 200).toLowerCase(),
    business: text(body.negocio, 200) || null,
    phone: text(body.telefono, 40) || null,
    topic: TOPICS[lang][body.asunto] ? body.asunto : 'otro',
    message: text(body.mensaje, 4000),
  };
  if (!msg.name) return { ok: false, error: 'missing_name' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(msg.email)) return { ok: false, error: 'invalid_email' };
  if (msg.message.length < 2) return { ok: false, error: 'missing_message' };
  return { ok: true, msg };
}

export default {
  async fetch(request) {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    if (!isJson(request) || !sameOrigin(request)) return Response.json({ error: 'forbidden' }, { status: 403, headers: noStore });
    let body;
    try { body = await request.json(); } catch { body = null; }
    // Campo trampa: invisible para las personas; los robots lo rellenan. Se responde «ok» sin enviar nada.
    if (body && typeof body.web === 'string' && body.web.trim()) return Response.json({ ok: true }, { headers: noStore });
    const parsed = parseContact(body);
    if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400, headers: noStore });
    if (!(await allow(request, 'contact'))) return tooMany(LIMITS.contact.windowS);

    const { msg } = parsed;
    let emailed = false;
    try {
      await sendTeamEmail(`[Web ${msg.lang.toUpperCase()}] ${TOPICS[msg.lang][msg.topic]} — ${msg.name}`, [
        ['Nombre', msg.name], ['Email', msg.email], ['Negocio', msg.business], ['Teléfono', msg.phone],
        ['Asunto', TOPICS.es[msg.topic]], ['Idioma', msg.lang], ['Mensaje', msg.message],
      ], msg.email);
      emailed = true;
    } catch (e) {
      console.error('contact_email_failed', e.message);
    }
    let stored = false;
    try {
      await createContactMessage({ ...msg, emailed });
      stored = true;
    } catch (e) {
      console.error('contact_store_failed', e.message);
    }
    if (!emailed && !stored) return Response.json({ error: 'unavailable' }, { status: 502, headers: noStore });
    return Response.json({ ok: true }, { headers: noStore });
  },
};
