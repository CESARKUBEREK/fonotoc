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

export async function sendLoginEmail(to, lang, link) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error('RESEND_API_KEY no configurada');
  const { subject, html, text } = loginEmail(lang, link);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM || 'Fonotap <contact@fonotap.com>', to: [to], subject, html, text }),
  });
  if (!res.ok) throw new Error(`email ${res.status}: ${(await res.text()).slice(0, 200)}`);
}
