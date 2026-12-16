// Envío del enlace de acceso con Resend (https://resend.com). Variables:
// RESEND_API_KEY (obligatoria) y EMAIL_FROM (por defecto «Fonotap <contact@fonotap.com>»).

const TEXT = {
  es: {
    subject: 'Su enlace para entrar en Fonotap',
    hello: 'Hola:',
    body: 'Para entrar en su espacio cliente de Fonotap, abra este enlace. Sirve una sola vez y caduca en 20 minutos.',
    button: 'Entrar en mi espacio cliente',
    ignore: 'Si no lo ha pedido usted, ignore este email: nadie puede entrar sin este enlace.',
  },
  fr: {
    subject: 'Votre lien de connexion Fonotap',
    hello: 'Bonjour,',
    body: 'Pour accéder à votre espace client Fonotap, ouvrez ce lien. Il ne fonctionne qu’une fois et expire dans 20 minutes.',
    button: 'Accéder à mon espace client',
    ignore: 'Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail : personne ne peut se connecter sans ce lien.',
  },
};

export function loginEmail(lang, link) {
  const t = TEXT[lang === 'fr' ? 'fr' : 'es'];
  const html = `<!doctype html><html><body style="margin:0;background:#FBF6EE;font-family:Arial,Helvetica,sans-serif;color:#1A1714">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-size:22px;font-weight:700;margin:0 0 24px">fono<span style="color:#D53A1F">tap</span></p>
<p style="font-size:16px;line-height:24px">${t.hello}</p>
<p style="font-size:16px;line-height:24px">${t.body}</p>
<p style="margin:28px 0"><a href="${link}" style="background:#D53A1F;color:#fff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:999px;display:inline-block">${t.button}</a></p>
<p style="font-size:13px;line-height:20px;color:#6B635A">${t.ignore}</p>
</div></body></html>`;
  const text = `${t.hello}\n\n${t.body}\n\n${link}\n\n${t.ignore}\n`;
  return { subject: t.subject, html, text };
}

/** Marco común de los emails de Fonotap. inner es HTML ya escapado. */
export const emailFrame = (inner) => `<!doctype html><html><body style="margin:0;background:#FBF6EE;font-family:Arial,Helvetica,sans-serif;color:#1A1714">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-size:22px;font-weight:700;margin:0 0 24px">fono<span style="color:#D53A1F">tap</span></p>
${inner}
</div></body></html>`;

export const emailButton = (href, text) => `<p style="margin:28px 0"><a href="${href}" style="background:#D53A1F;color:#fff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:999px;display:inline-block">${text}</a></p>`;

export async function sendLoginEmail(to, lang, link) {
  const { subject, html, text } = loginEmail(lang, link);
  await sendEmail({ to, subject, html, text });
}

/** Buzón del equipo: recibe el formulario de contacto, las denuncias y los avisos de revisión. */
export const TEAM_EMAIL = () => process.env.CONTACT_TO || 'contact@fonotap.com';

export const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function sendEmail({ to, subject, html, text, replyTo, attachments }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error('RESEND_API_KEY no configurada');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || 'Fonotap <contact@fonotap.com>', to: [to], subject, html, text,
      ...(replyTo ? { reply_to: replyTo } : {}),
      ...(attachments && attachments.length ? { attachments } : {}),
    }),
  });
  if (!res.ok) throw new Error(`email ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

/** Aviso interno al equipo: texto plano en una tabla sencilla. fields: [[etiqueta, valor], …]. */
export async function sendTeamEmail(subject, fields, replyTo) {
  const rows = fields.filter(([, v]) => v != null && v !== '');
  const html = `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;color:#1A1714">
<table style="border-collapse:collapse;max-width:640px">${rows.map(([k, v]) => `<tr><th style="text-align:left;vertical-align:top;padding:6px 12px 6px 0;color:#6B635A">${escapeHtml(k)}</th><td style="padding:6px 0;white-space:pre-wrap">${escapeHtml(v)}</td></tr>`).join('')}</table></body></html>`;
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n');
  await sendEmail({ to: TEAM_EMAIL(), subject, html, text, replyTo });
}
