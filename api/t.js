// GET /t/<código> (reescrito a /api/t?code=…) — lo que abre el chip y el QR de cada tarjeta.
// Redirige al destino actual, o muestra la ficha de la tarjeta de visita.
// ?vcf=1 descarga el contacto de la tarjeta de visita.
// ?denunciar=1 muestra el formulario para denunciar la tarjeta (lo recibe /api/report).
// Destinos: los dominios de confianza redirigen directamente; los nuevos, pendientes de revisión,
// pasan por una página intermedia que enseña el dominio; los bloqueados no redirigen
// (ver lib/destinos-control.js).
import { getPublicCard, blockedDomains } from '../lib/db.js';
import { destinationFor, vcard, safeUrl } from '../lib/destinations.js';
import { classifyDestination, hostOf } from '../lib/destinos-control.js';

const T = {
  es: {
    missing: ['Esta tarjeta todavía no está activa', 'Si acaba de recibirla, puede tardar unos minutos. Si el problema sigue, escríbanos a contact@fonotap.com.'],
    off: ['Esta tarjeta está desactivada', 'Su dueño la ha desactivado.'],
    call: 'Llamar', whatsapp: 'WhatsApp', email: 'Email', web: 'Web', save: 'Guardar contacto', by: 'Tarjeta NFC de',
    blocked: ['Este enlace no está disponible', 'El destino de esta tarjeta se ha bloqueado por seguridad. Si es su tarjeta, escríbanos a contact@fonotap.com.'],
    leaving: 'Va a salir de Fonotap', leavingText: 'Esta tarjeta abre una página de otro sitio web:', go: 'Continuar a', back: 'No continuar',
    leavingNote: 'Fonotap no controla el contenido de ese sitio. Si le parece sospechoso, no introduzca datos y denúncielo.',
    report: 'Denunciar esta tarjeta', reportTitle: 'Denunciar esta tarjeta',
    reportText: 'Díganos qué ocurre. Revisamos cada denuncia y, si hace falta, desactivamos la tarjeta.',
    reasons: { fraude: 'Fraude o suplantación (phishing)', contenido: 'Contenido inapropiado o ilegal', no_funciona: 'El enlace no funciona', otro: 'Otro motivo' },
    reason: 'Motivo', message: 'Detalles (opcional)', yourEmail: 'Su email (opcional, por si necesitamos más datos)', send: 'Enviar la denuncia',
  },
  fr: {
    missing: ['Cette carte n’est pas encore active', 'Si vous venez de la recevoir, cela peut prendre quelques minutes. Sinon, écrivez-nous à contact@fonotap.com.'],
    off: ['Cette carte est désactivée', 'Son propriétaire l’a désactivée.'],
    call: 'Appeler', whatsapp: 'WhatsApp', email: 'E-mail', web: 'Site web', save: 'Enregistrer le contact', by: 'Carte NFC',
    blocked: ['Ce lien n’est pas disponible', 'La destination de cette carte a été bloquée par sécurité. Si c’est votre carte, écrivez-nous à contact@fonotap.com.'],
    leaving: 'Vous quittez Fonotap', leavingText: 'Cette carte ouvre une page d’un autre site :', go: 'Continuer vers', back: 'Ne pas continuer',
    leavingNote: 'Fonotap ne contrôle pas le contenu de ce site. S’il vous semble suspect, ne saisissez aucune donnée et signalez-le.',
    report: 'Signaler cette carte', reportTitle: 'Signaler cette carte',
    reportText: 'Dites-nous ce qui ne va pas. Nous examinons chaque signalement et, si besoin, nous désactivons la carte.',
    reasons: { fraude: 'Fraude ou usurpation (phishing)', contenido: 'Contenu inapproprié ou illégal', no_funciona: 'Le lien ne fonctionne pas', otro: 'Autre motif' },
    reason: 'Motif', message: 'Détails (facultatif)', yourEmail: 'Votre e-mail (facultatif, si nous avons besoin de précisions)', send: 'Envoyer le signalement',
  },
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };

function page(lang, title, inner, code = null) {
  return new Response(`<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title><link rel="icon" href="/img/icon.svg" type="image/svg+xml">
<style>
body{margin:0;background:#FBF6EE;color:#1A1714;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
main{max-width:440px;margin:0 auto;padding:40px 20px}
.card{background:#fff;border:1px solid #E6DED2;border-radius:24px;padding:28px 24px;text-align:center}
.av{width:96px;height:96px;border-radius:50%;background:#1A1714;color:#fff;display:grid;place-items:center;font-size:36px;font-weight:700;margin:0 auto 16px;object-fit:cover}
h1{font-size:26px;line-height:32px;margin:0 0 4px}
p{margin:0;color:#6B635A}
.btns{display:grid;gap:10px;margin-top:24px}
.btns a{display:block;padding:14px;border-radius:999px;border:1.5px solid #1A1714;color:#1A1714;text-decoration:none;font-weight:600}
.btns a.main{background:#D53A1F;border-color:#D53A1F;color:#fff}
footer{text-align:center;margin-top:24px;font-size:13px;color:#6B635A}
.host{font-size:20px;font-weight:700;word-break:break-all;margin:12px 0;color:#1A1714}
.small{font-size:13px;margin-top:16px}
.report{display:inline-block;margin-top:12px;color:#6B635A;font-size:13px}
form{text-align:left;display:grid;gap:14px;margin-top:20px}
label{display:grid;gap:6px;font-weight:600;font-size:14px}
select,textarea,input{font:inherit;padding:12px;border:1.5px solid #E6DED2;border-radius:12px;background:#fff;color:#1A1714}
button{font:inherit;font-weight:600;padding:14px;border-radius:999px;border:0;background:#D53A1F;color:#fff;cursor:pointer}
footer a{color:inherit;font-weight:700;text-decoration:none}footer b{color:#D53A1F}
</style></head><body><main>${inner}<footer>${esc(T[lang].by)} <a href="https://fonotap.com/${lang === 'fr' ? 'fr/' : ''}">fono<b>tap</b></a>${code ? `<br><a class="report" href="/t/${code}?denunciar=1">${esc(T[lang].report)}</a>` : ''}</footer></main></body></html>`,
  { status: 200, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
}

function message(lang, [title, text], status, code = null) {
  const r = page(lang, title, `<div class="card"><h1>${esc(title)}</h1><p>${esc(text)}</p></div>`, code);
  return new Response(r.body, { status, headers: r.headers });
}

// Foto de la ficha: solo en tarjetas de visita personalizadas. La sube el equipo de Fonotap
// (data.photo) y solo se acepta desde nuestro dominio o nuestro almacenamiento de Supabase.
function photoUrl(value) {
  const u = safeUrl(value);
  if (!u) return null;
  const h = new URL(u).hostname;
  return new URL(u).protocol === 'https:' && (h === 'fonotap.com' || h.endsWith('.supabase.co')) ? u : null;
}

function contactPage(lang, code, d) {
  const t = T[lang];
  const sub = [d.role, d.company].filter(Boolean).join(' · ');
  const digits = String(d.phone || '').replace(/[^\d+]/g, '');
  const wa = digits.replace(/\D/g, '');
  const web = safeUrl(d.web);
  const btns = [
    `<a class="main" href="/t/${code}?vcf=1">${esc(t.save)}</a>`,
    digits && `<a href="tel:${esc(digits)}">${esc(t.call)} · ${esc(d.phone)}</a>`,
    wa.length >= 6 && `<a href="https://wa.me/${wa}">${esc(t.whatsapp)}</a>`,
    d.email && `<a href="mailto:${esc(d.email)}">${esc(t.email)} · ${esc(d.email)}</a>`,
    web && `<a href="${esc(web)}" rel="noopener">${esc(t.web)}</a>`,
  ].filter(Boolean).join('');
  const initial = esc(String(d.name || '?').trim().charAt(0).toUpperCase());
  const photo = photoUrl(d.photo);
  const av = photo ? `<img class="av" src="${esc(photo)}" alt="" width="96" height="96">` : `<div class="av" aria-hidden="true">${initial}</div>`;
  return page(lang, d.name || 'Fonotap', `<div class="card">${av}<h1>${esc(d.name)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}<div class="btns">${btns}</div></div>`, code);
}

// Página intermedia para un destino todavía no revisado: enseña el dominio antes de salir.
function leavingPage(lang, code, dest) {
  const t = T[lang];
  const host = hostOf(dest) || dest;
  return page(lang, t.leaving, `<div class="card"><h1>${esc(t.leaving)}</h1><p>${esc(t.leavingText)}</p>
<p class="host">${esc(host)}</p>
<div class="btns"><a class="main" href="${esc(dest)}" rel="noopener noreferrer nofollow">${esc(t.go)} ${esc(host)}</a></div>
<p class="small">${esc(t.leavingNote)}</p></div>`, code);
}

export function reportPage(lang, code) {
  const t = T[lang];
  const options = Object.entries(t.reasons).map(([v, label]) => `<option value="${v}">${esc(label)}</option>`).join('');
  return page(lang, t.reportTitle, `<div class="card" style="text-align:left"><h1>${esc(t.reportTitle)}</h1><p>${esc(t.reportText)}</p>
<form method="post" action="/api/report"><input type="hidden" name="code" value="${esc(code)}"><input type="hidden" name="lang" value="${lang}">
<label>${esc(t.reason)}<select name="reason" required>${options}</select></label>
<label>${esc(t.message)}<textarea name="message" rows="4" maxlength="2000"></textarea></label>
<label>${esc(t.yourEmail)}<input type="email" name="email" maxlength="200" autocomplete="email"></label>
<button type="submit">${esc(t.send)}</button></form></div>`);
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const code = (url.searchParams.get('code') || '').toLowerCase();
    const guess = /^fr\b/i.test(request.headers.get('accept-language') || '') ? 'fr' : 'es';
    if (!/^[a-z2-9]{8}$/.test(code)) return message(guess, T[guess].missing, 404);
    let card;
    try {
      card = await getPublicCard(code);
    } catch (e) {
      console.error('card_lookup_failed', e.message);
      return message(guess, T[guess].missing, 503);
    }
    if (!card) return message(guess, T[guess].missing, 404);
    const lang = card.lang === 'fr' ? 'fr' : 'es';
    if (url.searchParams.get('denunciar')) return reportPage(lang, code);
    if (!card.active) return message(lang, T[lang].off, 410, code);
    if (card.review_status === 'blocked') return message(lang, T[lang].blocked, 451, code);

    const dest = destinationFor(card.use, card.data);
    if (dest === 'page') {
      if (url.searchParams.get('vcf')) {
        const name = String(card.data.name || 'contacto').replace(/[^\w.-]+/g, '-').slice(0, 40) || 'contacto';
        return new Response(vcard(card.data), { headers: { ...headers, 'Content-Type': 'text/vcard; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}.vcf"` } });
      }
      return contactPage(lang, code, card.data);
    }
    if (!dest) return message(lang, T[lang].missing, 404);
    const review = classifyDestination(dest, await blockedDomains());
    if (review === 'blocked') return message(lang, T[lang].blocked, 451, code);
    // 'pending' en la base: dominio nuevo o tarjeta denunciada, aún sin revisar. Sin estado (base
    // sin la migración de revisión): se decide solo por el dominio.
    if (card.review_status === 'pending' || (card.review_status == null && review === 'pending')) {
      return leavingPage(lang, code, dest);
    }
    return new Response(null, { status: 302, headers: { ...headers, Location: dest } });
  },
};
