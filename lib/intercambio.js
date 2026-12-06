// Intercambio de contacto: quien abre una tarjeta de visita envía sus datos al dueño.
// El formulario está en la ficha (api/t.js) y se envía a la misma dirección /t/<código> por POST.
// El dueño recibe un email con los datos y el contacto en un .vcf adjunto, listo para guardar.
import { vcard } from './destinations.js';
import { escapeHtml } from './email.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX = { first_name: 80, last_name: 80, email: 200, phone: 40, company: 120, role: 120, message: 500 };

function clean(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/[ \t]+/g, ' ').trim().slice(0, max);
}

/**
 * Valida el formulario. Devuelve { data } o { error } con:
 * 'bot' (campo trampa relleno), 'consent' (sin aceptar), 'contact' (ni email ni teléfono válidos),
 * 'name' (sin nombre).
 */
export function parseExchange(body) {
  if (clean(body.website, 200)) return { error: 'bot' };
  const data = {};
  for (const [k, max] of Object.entries(MAX)) {
    const v = k === 'message' ? clean(body[k], max).replace(/\n{3,}/g, '\n\n') : clean(body[k], max).replace(/\n/g, ' ').trim();
    if (v) data[k] = v;
  }
  data.lang = body.lang === 'fr' ? 'fr' : 'es';
  if (data.email && !EMAIL.test(data.email)) delete data.email;
  if (data.phone) {
    const digits = data.phone.replace(/\D/g, '');
    if (digits.length < 6 || digits.length > 15 || /[^\d\s+().-]/.test(data.phone)) delete data.phone;
  }
  if (body.consent !== 'si') return { error: 'consent', data };
  if (!data.first_name && !data.last_name) return { error: 'name', data };
  if (!data.email && !data.phone) return { error: 'contact', data };
  return { data };
}

/** A quién avisar: el email de la ficha si es válido; si no, el de la cuenta que compró la tarjeta. */
export function recipient(card) {
  const own = String(card.card_email || '').trim();
  return EMAIL.test(own) ? own : String(card.account_email || '').trim() || null;
}

const TXT = {
  es: {
    subject: (who) => `${who} le ha dejado sus datos con su tarjeta Fonotap`,
    intro: (who) => `${who} ha abierto su tarjeta de visita y le ha enviado sus datos de contacto.`,
    labels: { name: 'Nombre', email: 'Email', phone: 'Teléfono', company: 'Empresa', role: 'Puesto', message: 'Mensaje' },
    save: 'El contacto va adjunto (.vcf): ábralo en el teléfono para guardarlo en su agenda. Si responde a este email, la respuesta le llegará directamente.',
    foot: 'Recibe este email porque esta persona lo envió desde su tarjeta Fonotap. Puede desactivar el intercambio de contacto en su espacio cliente: https://fonotap.com/mi-cuenta.html',
  },
  fr: {
    subject: (who) => `${who} vous a laissé ses coordonnées via votre carte Fonotap`,
    intro: (who) => `${who} a ouvert votre carte de visite et vous a envoyé ses coordonnées.`,
    labels: { name: 'Nom', email: 'E-mail', phone: 'Téléphone', company: 'Entreprise', role: 'Poste', message: 'Message' },
    save: 'Le contact est joint (.vcf) : ouvrez-le sur votre téléphone pour l’enregistrer. Si vous répondez à cet e-mail, la réponse lui parviendra directement.',
    foot: 'Vous recevez cet e-mail parce que cette personne l’a envoyé depuis votre carte Fonotap. Vous pouvez désactiver l’échange de contact dans votre espace client : https://fonotap.com/fr/mon-compte.html',
  },
};

export function exchangeName(d) {
  return [d.first_name, d.last_name].filter(Boolean).join(' ') || d.email || d.phone;
}

/** Email para el dueño de la tarjeta, en el idioma de su pedido, con el vCard adjunto. */
export function exchangeEmail(lang, d) {
  const t = TXT[lang === 'fr' ? 'fr' : 'es'];
  const who = exchangeName(d);
  const rows = [
    ['name', exchangeName(d)], ['email', d.email], ['phone', d.phone], ['company', d.company], ['role', d.role], ['message', d.message],
  ].filter(([, v]) => v);
  const link = (k, v) => k === 'email' ? `<a href="mailto:${escapeHtml(v)}" style="color:#D53A1F">${escapeHtml(v)}</a>`
    : k === 'phone' ? `<a href="tel:${escapeHtml(v.replace(/[^\d+]/g, ''))}" style="color:#D53A1F">${escapeHtml(v)}</a>` : escapeHtml(v);
  const html = `<!doctype html><html><body style="margin:0;background:#FBF6EE;font-family:Arial,Helvetica,sans-serif;color:#1A1714">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-size:22px;font-weight:700;margin:0 0 24px">fono<span style="color:#D53A1F">tap</span></p>
<p style="font-size:16px;line-height:24px;margin:0 0 20px">${escapeHtml(t.intro(who))}</p>
<table style="border-collapse:collapse;width:100%;background:#fff;border:1px solid #ECE4D8;border-radius:12px">
${rows.map(([k, v]) => `<tr><th style="text-align:left;vertical-align:top;padding:10px 14px;color:#6B635A;font-weight:normal;width:110px">${escapeHtml(t.labels[k])}</th><td style="padding:10px 14px;white-space:pre-wrap">${link(k, v)}</td></tr>`).join('')}
</table>
<p style="font-size:15px;line-height:22px;margin:20px 0">${escapeHtml(t.save)}</p>
<p style="font-size:12px;line-height:18px;color:#6B635A">${escapeHtml(t.foot)}</p>
</div></body></html>`;
  const text = `${t.intro(who)}\n\n${rows.map(([k, v]) => `${t.labels[k]}: ${v}`).join('\n')}\n\n${t.save}\n\n${t.foot}\n`;
  const file = who.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'contacto';
  const vcf = vcard({ first_name: d.first_name, last_name: d.last_name, email: d.email, phone: d.phone, company: d.company, role: d.role });
  return {
    subject: t.subject(who), html, text,
    replyTo: d.email || undefined,
    attachments: [{ filename: `${file}.vcf`, content: Buffer.from(vcf, 'utf8').toString('base64'), content_type: 'text/vcard' }],
  };
}
