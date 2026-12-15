// GET /t/<código> (reescrito a /api/t?code=…) — lo que abre el chip y el QR de cada tarjeta.
// Redirige al destino actual, o muestra la ficha de la tarjeta de visita.
// ?vcf=1 descarga el contacto de la tarjeta de visita.
// ?denunciar=1 muestra el formulario para denunciar la tarjeta (lo recibe /api/report).
// POST /t/<código>: intercambio de contacto. Quien abre la ficha envía sus datos al dueño
// (lib/intercambio.js); el formulario usa autocomplete para que el teléfono los rellene solo.
// Tarjeta de facturación: página con los datos de la empresa y botones para copiarlos (js/copiar.js).
// Destinos: los dominios de confianza redirigen directamente; los nuevos, pendientes de revisión,
// pasan por una página intermedia que enseña el dominio; los bloqueados no redirigen
// (ver lib/destinos-control.js).
import { getPublicCard, blockedDomains } from '../lib/db.js';
import { destinationFor, vcard, safeUrl, personName, socialLinks } from '../lib/destinations.js';
import { photoForVcard } from '../lib/fotos.js';
import { classifyDestination, hostOf } from '../lib/destinos-control.js';
import { scanContext } from '../lib/pro.js';
import { createExchange, markExchangeEmailed } from '../lib/db.js';
import { parseExchange, recipient, exchangeEmail, copyEmail } from '../lib/intercambio.js';
import { sendEmail } from '../lib/email.js';
import { sameOrigin } from '../lib/auth.js';
import { invoiceRows } from '../lib/facturacion.js';
import { allow, ipHash } from '../lib/ratelimit.js';

const T = {
  es: {
    missing: ['Esta tarjeta todavía no está activa', 'Si acaba de recibirla, puede tardar unos minutos. Si el problema sigue, escríbanos a contact@fonotap.com.'],
    off: ['Esta tarjeta está desactivada', 'Su dueño la ha desactivado.'],
    call: 'Llamar', whatsapp: 'WhatsApp', email: 'Email', web: 'Web', save: 'Guardar contacto', by: 'Tarjeta NFC de',
    phone: 'Móvil', phone2: 'Teléfono', location: 'Ubicación', directions: 'Cómo llegar', social: 'Redes sociales', booking: 'Citas', book: 'Pedir cita', madeWith: 'Tarjeta creada con',
    blocked: ['Este enlace no está disponible', 'El destino de esta tarjeta se ha bloqueado por seguridad. Si es su tarjeta, escríbanos a contact@fonotap.com.'],
    leaving: 'Va a salir de Fonotap', leavingText: 'Esta tarjeta abre una página de otro sitio web:', go: 'Continuar a', back: 'No continuar',
    leavingNote: 'Fonotap no controla el contenido de ese sitio. Si le parece sospechoso, no introduzca datos y denúncielo.',
    report: 'Denunciar esta tarjeta', reportTitle: 'Denunciar esta tarjeta',
    reportText: 'Díganos qué ocurre. Revisamos cada denuncia y, si hace falta, desactivamos la tarjeta.',
    reasons: { fraude: 'Fraude o suplantación (phishing)', contenido: 'Contenido inapropiado o ilegal', no_funciona: 'El enlace no funciona', otro: 'Otro motivo' },
    reason: 'Motivo', message: 'Detalles (opcional)', yourEmail: 'Su email (opcional, por si necesitamos más datos)', send: 'Enviar la denuncia',
    ex: {
      button: 'Enviar mis datos', title: (n) => n ? `Enviar sus datos a ${n}` : 'Enviar sus datos',
      lead: 'Su teléfono puede rellenarlos solo: toque el primer campo y elija «Autorrellenar».',
      first_name: 'Nombre', last_name: 'Apellido', email: 'Email', phone: 'Teléfono', company: 'Empresa (opcional)', role: 'Puesto (opcional)', message: 'Mensaje (opcional)',
      either: 'Email o teléfono: al menos uno.',
      consent: (n) => `Acepto que Fonotap envíe estos datos a ${n || 'el dueño de esta tarjeta'} y los guarde 12 meses solo para entregárselos.`,
      copy: (n) => `Recibir también por email el contacto de ${n || 'esta tarjeta'}`,
      copied: (e) => `También le hemos enviado su contacto a ${e}.`,
      privacy: 'Privacidad', send: 'Enviar mis datos',
      sent: (n) => [`Datos enviados`, `${n || 'El dueño de la tarjeta'} ha recibido sus datos por email.`],
      saveToo: 'Guardar su contacto', back: 'Volver a la tarjeta',
      errors: {
        consent: ['Falta su consentimiento', 'Marque la casilla para poder enviar sus datos.'],
        name: ['Falta su nombre', 'Escriba al menos su nombre.'],
        contact: ['Falta un email o un teléfono', 'Indique un email o un teléfono válido para que puedan contactarle.'],
        bot: ['No se ha podido enviar', 'Inténtelo de nuevo.'],
        many: ['Demasiados envíos', 'Espere un rato antes de volver a intentarlo.'],
        limit: ['No se ha podido enviar', 'Esta tarjeta ha recibido muchos contactos hoy. Inténtelo mañana.'],
        off: ['No disponible', 'Esta tarjeta no recibe datos de contacto.'],
        fail: ['No se ha podido enviar', 'Inténtelo de nuevo más tarde.'],
      },
    },
  },
  fr: {
    missing: ['Cette carte n’est pas encore active', 'Si vous venez de la recevoir, cela peut prendre quelques minutes. Sinon, écrivez-nous à contact@fonotap.com.'],
    off: ['Cette carte est désactivée', 'Son propriétaire l’a désactivée.'],
    call: 'Appeler', whatsapp: 'WhatsApp', email: 'E-mail', web: 'Site web', save: 'Enregistrer le contact', by: 'Carte NFC',
    phone: 'Mobile', phone2: 'Téléphone', location: 'Adresse', directions: 'Itinéraire', social: 'Réseaux sociaux', booking: 'Rendez-vous', book: 'Prendre rendez-vous', madeWith: 'Carte créée avec',
    blocked: ['Ce lien n’est pas disponible', 'La destination de cette carte a été bloquée par sécurité. Si c’est votre carte, écrivez-nous à contact@fonotap.com.'],
    leaving: 'Vous quittez Fonotap', leavingText: 'Cette carte ouvre une page d’un autre site :', go: 'Continuer vers', back: 'Ne pas continuer',
    leavingNote: 'Fonotap ne contrôle pas le contenu de ce site. S’il vous semble suspect, ne saisissez aucune donnée et signalez-le.',
    report: 'Signaler cette carte', reportTitle: 'Signaler cette carte',
    reportText: 'Dites-nous ce qui ne va pas. Nous examinons chaque signalement et, si besoin, nous désactivons la carte.',
    reasons: { fraude: 'Fraude ou usurpation (phishing)', contenido: 'Contenu inapproprié ou illégal', no_funciona: 'Le lien ne fonctionne pas', otro: 'Autre motif' },
    reason: 'Motif', message: 'Détails (facultatif)', yourEmail: 'Votre e-mail (facultatif, si nous avons besoin de précisions)', send: 'Envoyer le signalement',
    ex: {
      button: 'Envoyer mes coordonnées', title: (n) => n ? `Envoyer vos coordonnées à ${n}` : 'Envoyer vos coordonnées',
      lead: 'Votre téléphone peut les remplir pour vous : touchez le premier champ et choisissez « Remplissage automatique ».',
      first_name: 'Prénom', last_name: 'Nom', email: 'E-mail', phone: 'Téléphone', company: 'Entreprise (facultatif)', role: 'Poste (facultatif)', message: 'Message (facultatif)',
      either: 'E-mail ou téléphone : au moins l’un des deux.',
      consent: (n) => `J’accepte que Fonotap transmette ces données à ${n || 'la personne titulaire de cette carte'} et les conserve 12 mois uniquement pour les lui remettre.`,
      copy: (n) => `Recevoir aussi par e-mail le contact de ${n || 'cette carte'}`,
      copied: (e) => `Nous vous avons aussi envoyé son contact à ${e}.`,
      privacy: 'Confidentialité', send: 'Envoyer mes coordonnées',
      sent: (n) => ['Coordonnées envoyées', `${n || 'La personne titulaire de la carte'} a reçu vos coordonnées par e-mail.`],
      saveToo: 'Enregistrer son contact', back: 'Retour à la carte',
      errors: {
        consent: ['Consentement manquant', 'Cochez la case pour pouvoir envoyer vos coordonnées.'],
        name: ['Nom manquant', 'Indiquez au moins votre prénom.'],
        contact: ['E-mail ou téléphone manquant', 'Indiquez un e-mail ou un téléphone valide pour que l’on puisse vous recontacter.'],
        bot: ['Envoi impossible', 'Veuillez réessayer.'],
        many: ['Trop d’envois', 'Patientez un moment avant de réessayer.'],
        limit: ['Envoi impossible', 'Cette carte a reçu beaucoup de contacts aujourd’hui. Réessayez demain.'],
        off: ['Indisponible', 'Cette carte ne reçoit pas de coordonnées.'],
        fail: ['Envoi impossible', 'Réessayez plus tard.'],
      },
    },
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
:root{--lf:#1A1714}footer{display:flex;flex-direction:column;align-items:center;gap:8px}footer a{color:inherit;text-decoration:none}.logo{width:100px;height:22.5px;display:block}
</style></head><body><main>${inner}<footer>${esc(T[lang].by)}<a class="brand" href="https://fonotap.com/${lang === 'fr' ? 'fr/' : ''}">${LOGO}</a>${code ? `<a class="report" href="/t/${code}?denunciar=1">${esc(T[lang].report)}</a>` : ''}</footer></main></body></html>`,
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

// Logo oficial de Fonotap (manual de marca, opción F): «fono» en --lf, «tap» y las dos ondas en rojo.
const LOGO = `<svg class="logo" viewBox="0 -5 399 90" role="img" aria-label="fonotap"><g fill="none" stroke="var(--lf)" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.25 58 V17 A11 11 0 0 1 24.25 6 H28.25 M5.25 24 H27.25"/><path d="M43.75 41 A17 17 0 1 0 77.75 41 A17 17 0 1 0 43.75 41"/><path d="M99.25 24 V58 M99.25 41 A17 17 0 0 1 133.25 41 V58"/><path d="M154.75 41 A17 17 0 1 0 188.75 41 A17 17 0 1 0 154.75 41"/></g><g transform="matrix(1.1 0 0 1.1 -20 -5.8)" fill="none" stroke="#D53A1F" stroke-width="9.545" stroke-linecap="round" stroke-linejoin="round"><path d="M213.25 12 V46 A12 12 0 0 0 225.25 58 H228.25 M205.25 24 H227.25"/><path d="M243.75 41 A17 17 0 1 0 277.75 41 A17 17 0 1 0 243.75 41 M277.75 24 V58"/><path d="M299.25 41 A17 17 0 1 1 333.25 41 A17 17 0 1 1 299.25 41 M299.25 24 V74"/></g><g fill="none" stroke="#D53A1F" stroke-width="8.5" stroke-linecap="round"><path d="M355.61 18.73 A32 32 0 0 1 355.61 59.87"/><path d="M367.1 9.09 A47 47 0 0 1 367.1 69.51"/><path d="M378.59 -0.55 A62 62 0 0 1 378.59 79.15"/></g>
</svg>`;

const ICON = {
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  whatsapp: '<path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.4z"/><path d="M9 8.6c.2 2.9 2.4 5.2 5.3 5.6l1-1.2-1.6-.9-.8.8a4.6 4.6 0 0 1-2.4-2.4l.8-.8-.9-1.6z"/>',
  email: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m22 7-10 6L2 7"/>',
  linkedin: '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/>',
  instagram: '<rect x="2" y="2" width="20" height="20" rx="5.5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.6" cy="6.4" r=".6" fill="currentColor"/>',
  x: '<path d="M4 4l16 16M20 4L4 20"/>',
  facebook: '<path d="M15 3h-2.5A3.5 3.5 0 0 0 9 6.5V10H6.5v3.5H9V21h3.5v-7.5H15l.5-3.5h-3V7a1 1 0 0 1 1-1H15z"/>',
  tiktok: '<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3a5 5 0 0 0 5 5"/>',
  youtube: '<rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  cal: '<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  fixed: '<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M10 18h4"/>',
  globe: '<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c2.6 2.6 4 6 4 9.5s-1.4 6.9-4 9.5c-2.6-2.6-4-6-4-9.5s1.4-6.9 4-9.5z"/>',
  route: '<path d="M3 11l18-8-8 18-2-8z"/>',
  other: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  save: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
};
const icon = (k, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
const short = (u) => String(u).replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

// Formulario de intercambio de contacto. Los atributos autocomplete permiten que iPhone y Android
// rellenen los campos con la ficha del propio usuario (la tarjeta «Yo» / el perfil de Autocompletar).
// «website» es un campo trampa para robots: invisible para las personas y fuera del orden de tabulación.
export function exchangeForm(lang, code, d) {
  const t = T[lang].ex;
  const who = personName(d).first || d.company || '';
  const input = (name, type, ac, extra = '') => `<label>${esc(t[name])}<input name="${name}" type="${type}" autocomplete="${ac}"${extra}></label>`;
  return `<section class="ex" id="intercambio"><h2>${esc(t.title(who))}</h2><p class="ex-lead">${esc(t.lead)}</p>
<form method="post" action="/t/${code}" autocomplete="on"><input type="hidden" name="lang" value="${lang}">
<div class="ex-2">${input('first_name', 'text', 'given-name', ' maxlength="80" required')}${input('last_name', 'text', 'family-name', ' maxlength="80"')}</div>
${input('email', 'email', 'email', ' maxlength="200" inputmode="email" autocapitalize="off" spellcheck="false"')}
${input('phone', 'tel', 'tel', ' maxlength="40" inputmode="tel"')}
<p class="ex-hint">${esc(t.either)}</p>
<div class="ex-2">${input('company', 'text', 'organization', ' maxlength="120"')}${input('role', 'text', 'organization-title', ' maxlength="120"')}</div>
<label>${esc(t.message)}<textarea name="message" rows="3" maxlength="500" autocomplete="off"></textarea></label>
<label class="ex-hp" aria-hidden="true">Website<input name="website" type="text" tabindex="-1" autocomplete="off"></label>
<label class="ex-ok"><input type="checkbox" name="copy" value="si" checked><span>${esc(t.copy(personName(d).full || d.company))}</span></label>
<label class="ex-ok"><input type="checkbox" name="consent" value="si" required><span>${esc(t.consent(personName(d).full || d.company))} <a href="https://fonotap.com/${lang === 'fr' ? 'fr/politique-de-confidentialite.html' : 'politica-de-privacidad.html'}#intercambio" target="_blank" rel="noopener">${esc(t.privacy)}</a></span></label>
<button type="submit">${esc(t.send)}</button></form></section>`;
}

export const exchangeEnabled = (d) => d.exchange !== 'no';

// Ficha de la tarjeta de visita. Sin JavaScript (la CSP del sitio no permite scripts en línea):
// el idioma se cambia con ?lang= y el contacto se descarga del servidor con ?vcf=1.
function contactPage(lang, code, d) {
  const t = T[lang];
  const p = personName(d);
  const digits = String(d.phone || '').replace(/[^\d+]/g, '');
  const wa = digits.replace(/\D/g, '');
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email || '') ? d.email : '';
  const photo = photoUrl(d.photo);
  // Solo se muestra lo que el cliente rellenó. Sin nombre, la empresa hace de título.
  const title = p.full || d.company || '';
  const initials = esc(((p.first[0] || '') + (p.last[0] || '')).toUpperCase() || (p.full ? '' : String(d.company || '').trim().charAt(0).toUpperCase()));
  const role = [d.role && esc(d.role), p.full && d.company && `<strong>${esc(d.company)}</strong>`].filter(Boolean).join(' · ');

  const quick = [
    digits && `<a href="tel:${esc(digits)}">${icon('phone')}${esc(t.call)}</a>`,
    wa.length >= 6 && `<a href="https://wa.me/${wa}" rel="noopener">${icon('whatsapp')}${esc(t.whatsapp)}</a>`,
    email && `<a href="mailto:${esc(email)}">${icon('email')}${esc(t.email)}</a>`,
  ].filter(Boolean);
  const row = (kind, label, value, href, ext) => `<a class="row" href="${esc(href)}"${ext ? ' rel="noopener" target="_blank"' : ''}><span class="ic">${icon(kind)}</span><span class="tx"><small>${esc(label)}</small><span>${esc(value)}</span></span>${icon('chev', 'chev')}</a>`;
  const digits2 = String(d.phone2 || '').replace(/[^\d+]/g, '');
  // Dirección: calle, código postal + ciudad, país. Con calle, «Cómo llegar» abre la ruta en Google Maps
  // (también en iPhone, en la app o en el navegador); solo con ciudad o país, una búsqueda en el mapa.
  const place = [d.address, [d.postal_code, d.city].filter(Boolean).join(' '), d.country].filter(Boolean).join(', ');
  const mapUrl = d.address ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(place)
    : 'https://www.google.com/maps/search/' + encodeURIComponent(place);
  const website = safeUrl(d.website);
  const contact = [
    digits && row('phone', t.phone, d.phone, `tel:${digits}`),
    digits2 && row('fixed', t.phone2, d.phone2, `tel:${digits2}`),
    email && row('email', t.email, email, `mailto:${email}`),
    website && row('globe', t.web, short(website), website, true),
    place && row('pin', d.address ? `${t.location} · ${t.directions}` : t.location, place, mapUrl, true),
  ].filter(Boolean);
  const social = socialLinks(d).map(([kind, name, show, url]) => row(kind, name, show, url, true));
  const booking = safeUrl(d.booking_url);
  const bookingHost = booking ? new URL(booking).hostname.replace(/^www\./, '') : '';
  const exchange = exchangeEnabled(d);
  if (booking) quick.push(`<a href="${esc(booking)}" rel="noopener" target="_blank">${icon('cal')}${esc(t.booking)}</a>`);
  if (d.address && quick.length < 4) quick.push(`<a href="${esc(mapUrl)}" rel="noopener" target="_blank">${icon('route')}${esc(t.directions)}</a>`);
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#D53A1F"><title>${esc(title || 'Fonotap')}</title>
<link rel="icon" href="/img/icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;--bg:#FBF6EE;--card:#fff;--ink:#1A1714;--mute:#6E655D;--line:#ECE4D8;--soft:#FBE9E5;--hover:#FBF6EE;--tap:#D53A1F;--lf:#1A1714}
@media (prefers-color-scheme:dark){:root{--bg:#121010;--card:#1E1B19;--ink:#F4EEE6;--mute:#A89F96;--line:#2E2A27;--soft:#3A1E18;--hover:#26221F;--lf:#F4EEE6}}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 "DM Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased;overflow-x:clip}
a{color:inherit;text-decoration:none}
:focus-visible{outline:3px solid var(--tap);outline-offset:3px;border-radius:12px}
main{max-width:440px;margin:0 auto;padding-bottom:120px}
.hero{position:relative;height:178px;background:var(--tap);overflow:hidden;border-radius:0 0 28px 28px}
@media(min-width:480px){.hero{margin-top:16px;border-radius:28px}}
.deco{position:absolute;right:-70px;top:20px;width:300px;height:260px}
.lang{position:absolute;right:14px;top:12px;display:flex;gap:2px;background:rgba(255,255,255,.16);border-radius:999px;padding:3px}
.lang a,.lang span{color:#fff;font-size:13px;font-weight:500;padding:6px 11px;border-radius:999px;min-height:32px;display:grid;place-items:center}
.lang span{background:#fff;color:var(--tap)}
.who{text-align:center;padding:0 20px;margin-top:-64px;position:relative}
.ph{width:128px;height:128px;border-radius:50%;margin:0 auto;border:5px solid var(--bg);background:var(--card);overflow:hidden;display:grid;place-items:center;box-shadow:0 8px 24px rgba(26,23,20,.18)}
.ph .av{width:100%;height:100%;object-fit:cover;display:block}
.ph .ph-ic{width:48px;height:48px;color:var(--tap)}
.ph span{font-size:40px;font-weight:700;color:var(--tap);letter-spacing:-.02em}
h1{font-size:clamp(28px,8vw,34px);line-height:1.08;letter-spacing:-.025em;margin:16px 0 6px;text-wrap:balance;overflow-wrap:anywhere}
.role{margin:0;color:var(--mute);font-size:17px}.role strong{color:var(--ink);font-weight:500}
.quick{display:grid;grid-template-columns:repeat(${Math.max(1, quick.length)},minmax(0,1fr));gap:${quick.length > 3 ? 8 : 10}px;padding:24px 20px 10px}
.quick a{display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px 4px;text-align:center;background:var(--card);border:1px solid var(--line);border-radius:18px;font-size:14px;font-weight:500}
.quick svg{width:22px;height:22px;color:var(--tap)}
h2{font-size:15px;font-weight:700;margin:26px 24px 0;letter-spacing:-.005em}
.book{display:flex;align-items:center;gap:14px;margin:10px 20px 0;padding:16px;border-radius:22px;background:var(--ink);color:var(--bg);min-height:72px}
.book>svg:first-child{flex:none;width:26px;height:26px;color:var(--tap)}
.book b{font-size:17px}.book small{color:inherit;opacity:.7}.book .chev{color:inherit;opacity:.6}
.list{margin:10px 20px 0;background:var(--card);border:1px solid var(--line);border-radius:22px;overflow:hidden}
.row{display:flex;align-items:center;gap:14px;padding:12px 16px;min-height:66px;border-top:1px solid var(--line)}
.row:first-child{border-top:0}.row:hover{background:var(--hover)}
.ic{flex:none;width:42px;height:42px;border-radius:13px;display:grid;place-items:center;background:var(--soft);color:var(--tap)}
.ic svg{width:20px;height:20px}
.tx{flex:1;display:flex;flex-direction:column;line-height:1.3}
.tx small{font-size:13px;color:var(--mute)}
.tx span{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.chev{flex:none;width:18px;height:18px;color:var(--mute)}
footer{display:flex;flex-direction:column;align-items:center;gap:8px;margin:32px 20px 0;font-size:13px;color:var(--mute)}
.logo{width:100px;height:22.5px;display:block}
.report{color:var(--mute);font-size:13px;margin-top:8px;text-decoration:underline}
.bar{position:fixed;left:0;right:0;bottom:0;padding:14px 20px calc(14px + env(safe-area-inset-bottom));background:linear-gradient(to top,var(--bg) 65%,transparent);display:flex;justify-content:center}
.save{width:100%;max-width:400px;display:flex;align-items:center;justify-content:center;gap:10px;border-radius:999px;background:var(--tap);color:#fff;font-size:17px;font-weight:700;min-height:56px;box-shadow:0 10px 24px rgba(213,58,31,.35)}
.save svg{width:21px;height:21px}
.bar.two{gap:10px}.bar.two .save{flex:1.25}
.give{flex:1;max-width:220px;display:flex;align-items:center;justify-content:center;gap:8px;border-radius:999px;background:var(--card);color:var(--ink);border:1.5px solid var(--ink);font-size:15px;font-weight:700;min-height:56px;text-align:center;line-height:1.15;padding:0 12px}
.give svg{flex:none;width:19px;height:19px;color:var(--tap)}
.ex{margin:10px 20px 0;padding:20px 18px;background:var(--card);border:1px solid var(--line);border-radius:22px;scroll-margin-top:16px}
.ex h2{margin:0 0 4px;font-size:19px;letter-spacing:-.01em}
.ex-lead,.ex-hint{margin:0;color:var(--mute);font-size:14px;line-height:1.4}
.ex form{display:grid;gap:12px;margin-top:16px}
.ex-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ex label{display:grid;gap:5px;font-size:14px;font-weight:500}
.ex input,.ex textarea{font:inherit;font-size:16px;padding:12px 14px;border:1.5px solid var(--line);border-radius:14px;background:var(--bg);color:var(--ink);width:100%}
.ex input:focus,.ex textarea:focus{border-color:var(--tap);outline:none}
.ex .ex-hint{margin-top:-6px;font-size:13px}
.ex .ex-ok{display:flex;gap:10px;align-items:flex-start;font-weight:400;font-size:13px;line-height:1.4;color:var(--mute)}
.ex .ex-ok input{flex:none;width:22px;height:22px;margin:0;accent-color:var(--tap)}
.ex .ex-ok a{text-decoration:underline}
.ex-hp{position:absolute!important;left:-9999px;width:1px;height:1px;overflow:hidden}
.ex button{font:inherit;font-weight:700;font-size:16px;min-height:52px;border-radius:999px;border:0;background:var(--ink);color:var(--bg);cursor:pointer}
</style></head><body><main>
<header class="hero">
<nav class="lang" aria-label="Idioma / Langue">${lang === 'es' ? '<span aria-current="true">ES</span>' : `<a href="/t/${code}?lang=es" hreflang="es">ES</a>`}${lang === 'fr' ? '<span aria-current="true">FR</span>' : `<a href="/t/${code}?lang=fr" hreflang="fr">FR</a>`}</nav>
<svg class="deco" viewBox="0 0 300 260" aria-hidden="true"><g fill="none" stroke="#fff" stroke-linecap="round" stroke-width="14"><path d="M120 96.4a60 60 0 0 1 0 77.2" opacity=".5"/><path d="M140 65.7a100 100 0 0 1 0 138.6" opacity=".3"/><path d="M160 35a140 140 0 0 1 0 200" opacity=".14"/></g></svg>
</header>
<section class="who">
<div class="ph">${photo ? `<img class="av" src="${esc(photo)}" alt="${esc(title)}" width="128" height="128">` : initials ? `<span aria-hidden="true">${initials}</span>` : icon('user', 'ph-ic')}</div>
${title ? `<h1>${esc(title)}</h1>` : ''}${role ? `<p class="role">${role}</p>` : ''}
</section>
${quick.length ? `<nav class="quick" aria-label="${esc(t.save)}">${quick.join('')}</nav>` : ''}
${contact.length ? `<section class="list">${contact.join('')}</section>` : ''}
${social.length ? `<h2>${esc(t.social)}</h2><section class="list">${social.join('')}</section>` : ''}
${booking ? `<h2>${esc(t.booking)}</h2><a class="book" href="${esc(booking)}" rel="noopener" target="_blank">${icon('cal')}<span class="tx"><b>${esc(t.book)}</b><small>${esc(bookingHost)}</small></span>${icon('chev', 'chev')}</a>` : ''}
${exchange ? exchangeForm(lang, code, d) : ''}
<footer><span>${esc(t.madeWith)}</span><a href="https://fonotap.com/${lang === 'fr' ? 'fr/' : ''}">${LOGO}</a>
<a class="report" href="/t/${code}?denunciar=1&amp;lang=${lang}">${esc(t.report)}</a></footer>
</main>
<div class="bar${exchange ? ' two' : ''}"><a class="save" href="/t/${code}?vcf=1" download>${icon('save')}<span>${esc(t.save)}</span></a>${exchange ? `<a class="give" href="#intercambio">${icon('email')}<span>${esc(t.ex.button)}</span></a>` : ''}</div>
</body></html>`;
  return new Response(html, { status: 200, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
}

const INV = {
  es: { eyebrow: 'Factura a nombre de', copy: 'Copiar', all: 'Copiar todo', email: 'Enviar por email', ok: 'Copiado', fail: 'No se ha podido copiar: mantenga pulsado el dato.', subject: (n) => `Datos de facturación de ${n}`,
    note: 'Datos facilitados por la empresa. Fonotap no emite, recibe ni transmite facturas.' },
  fr: { eyebrow: 'Facture à établir au nom de', copy: 'Copier', all: 'Tout copier', email: 'Envoyer par e-mail', ok: 'Copié', fail: 'Copie impossible : appuyez longuement sur la donnée.', subject: (n) => `Coordonnées de facturation : ${n}`,
    note: 'Données fournies par l’entreprise. Fonotap n’émet, ne reçoit ni ne transmet de factures.' },
};

// Página de la tarjeta de facturación. Sin JavaScript se ven los datos, sin los botones de copiar.
export function invoicePage(lang, code, d) {
  const t = INV[lang];
  const rows = invoiceRows(lang, d);
  const all = rows.map(([label, , value]) => `${label}${lang === 'fr' ? ' ' : ''}: ${value}`).join('\n');
  const mail = `mailto:?subject=${encodeURIComponent(t.subject(d.company))}&body=${encodeURIComponent(all)}`;
  const other = lang === 'fr' ? ['es', 'Español'] : ['fr', 'Français'];
  return page(lang, t.subject(d.company), `<style>
.inv{text-align:left}.inv-top{display:flex;justify-content:space-between;gap:12px;font-size:14px}.inv-top a{color:#B32D16}
.inv h1{overflow-wrap:anywhere;margin:6px 0 12px}
.inv dl{margin:0}.inv dl>div{display:grid;grid-template-columns:1fr auto;gap:0 12px;align-items:center;padding:12px 0;border-top:1px solid #E6DED2}
.inv dt{font-size:14px;color:#6B635A;grid-column:1}.inv dd{margin:0;font-weight:600;overflow-wrap:anywhere;grid-column:1;-webkit-user-select:all;user-select:all}
.inv dl button{grid-column:2;grid-row:1/3;background:#fff;color:#1A1714;border:1.5px solid #1A1714;padding:8px 14px;min-height:44px;font-size:15px}
.inv .btns{text-align:center}.inv .btns button{width:100%;font-size:16px}.inv [hidden]{display:none!important}
.inv-st{min-height:20px;margin-top:10px;font-size:14px;text-align:center;color:#1F7A4D}
:focus-visible{outline:3px solid #D53A1F;outline-offset:2px}
</style><div class="card inv"><p class="inv-top"><span>${esc(t.eyebrow)}</span><a href="/t/${code}?lang=${other[0]}" hreflang="${other[0]}" lang="${other[0]}">${other[1]}</a></p>
<h1>${esc(d.company)}</h1><dl>${rows.map(([label, shown, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(shown)}</dd><button type="button" data-copy="${esc(value)}" aria-label="${esc(`${t.copy}: ${label}`)}" hidden>${esc(t.copy)}</button></div>`).join('')}</dl>
<div class="btns"><button type="button" data-copy="${esc(all)}" hidden>${esc(t.all)}</button><a href="${esc(mail)}">${esc(t.email)}</a></div>
<p class="inv-st" role="status" data-copy-status data-ok="${esc(t.ok)}" data-fail="${esc(t.fail)}"></p><p class="small">${esc(t.note)}</p></div><script src="/js/copiar.js?v=1" defer></script>`, code);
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

// Respuesta al formulario de intercambio: tarjeta con un mensaje y botones.
function exchangeAnswer(lang, code, [title, text], status, buttons) {
  const r = page(lang, title, `<div class="card"><h1>${esc(title)}</h1><p>${esc(text)}</p><div class="btns">${buttons}</div></div>`, code);
  return new Response(r.body, { status, headers: r.headers });
}

// POST /t/<código>: guarda los datos, los envía por email al dueño (con el .vcf adjunto) y confirma.
// No cuenta como lectura de la tarjeta. Si el email falla, los datos quedan guardados
// (fonotap.contact_exchanges con emailed = false) para reenviarlos a mano.
export async function handleExchange(request, code, deps = {}) {
  const db = { createExchange, markExchangeEmailed, sendEmail, allow, ipHash, photoForVcard, ...deps };
  let body = {};
  try { body = Object.fromEntries(new URLSearchParams(await request.text())); } catch { body = {}; }
  const lang = body.lang === 'fr' ? 'fr' : 'es';
  const t = T[lang].ex;
  const back = `<a href="/t/${code}?lang=${lang}#intercambio">${esc(t.back)}</a>`;
  const fail = (key, status) => exchangeAnswer(lang, code, t.errors[key], status, back);
  if (!sameOrigin(request)) return fail('fail', 403);
  const { data, error } = parseExchange(body);
  if (error === 'bot') return fail('bot', 400);
  if (error) return fail(error, 422);
  if (!(await db.allow(request, 'exchange'))) return fail('many', 429);
  let card;
  try {
    card = await db.createExchange(code, data, await db.ipHash(request));
  } catch (e) {
    console.error('exchange_failed', e.message);
    return fail('fail', 502);
  }
  if (!card) return fail('off', 404);
  if (card.error === 'limit') return fail('limit', 429);
  const to = recipient(card);
  const owner = card.first_name || card.name || card.company || '';
  if (to) {
    try {
      await db.sendEmail({ to, ...exchangeEmail(card.lang, data) });
      await db.markExchangeEmailed(card.id);
    } catch (e) {
      console.error('exchange_email_failed', card.id, e.message);
    }
  } else {
    console.error('exchange_no_recipient', card.id);
  }
  // Copia para el visitante: el contacto del dueño (con su foto), a su propio email.
  let copied = false;
  if (data.copy && data.email && card.data) {
    try {
      const photo = await db.photoForVcard(photoUrl(card.data.photo));
      await db.sendEmail({ to: data.email, ...copyEmail(lang, card.data, `https://fonotap.com/t/${code}?lang=${lang}`, photo) });
      copied = true;
    } catch (e) {
      console.error('exchange_copy_failed', card.id, e.message);
    }
  }
  const [title, text] = t.sent(owner);
  return exchangeAnswer(lang, code, [title, copied ? `${text} ${t.copied(data.email)}` : text], 200,
    `<a class="main" href="/t/${code}?vcf=1" download>${esc(t.saveToo)}</a>${back.replace('#intercambio', '')}`);
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const code = (url.searchParams.get('code') || '').toLowerCase();
    const guess = /^fr\b/i.test(request.headers.get('accept-language') || '') ? 'fr' : 'es';
    if (!/^[a-z2-9]{8}$/.test(code)) return message(guess, T[guess].missing, 404);
    if (request.method === 'POST') return handleExchange(request, code);
    let card;
    try {
      card = await getPublicCard(code, scanContext(url, request.headers));
    } catch (e) {
      console.error('card_lookup_failed', e.message);
      return message(guess, T[guess].missing, 503);
    }
    if (!card) return message(guess, T[guess].missing, 404);
    const asked = url.searchParams.get('lang');
    const lang = asked === 'fr' || asked === 'es' ? asked : card.lang === 'fr' ? 'fr' : 'es';
    if (url.searchParams.get('denunciar')) return reportPage(lang, code);
    if (!card.active) return message(lang, T[lang].off, 410, code);
    if (card.review_status === 'blocked') return message(lang, T[lang].blocked, 451, code);

    const dest = destinationFor(card.use, card.data);
    if (card.use === 'factura') {
      if (!dest) return message(lang, T[lang].missing, 404);
      if (card.data.off === 'si') return message(lang, T[lang].off, 410, code);
      return invoicePage(lang, code, card.data);
    }
    if (dest === 'page') {
      if (url.searchParams.get('vcf')) {
        const full = personName(card.data).full || card.data.company || 'contacto';
        const name = full.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'contacto';
        const photo = await photoForVcard(photoUrl(card.data.photo));
        return new Response(vcard(card.data, photo), { headers: { ...headers, 'Content-Type': 'text/vcard; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}.vcf"` } });
      }
      return contactPage(lang, code, card.data);
    }
    if (!dest) return message(lang, T[lang].missing, 404);
    // Fonotap Pro: destino programado para la franja actual (la base solo lo devuelve con Pro vigente).
    const sched = card.scheduled;
    const target = sched && sched.url && sched.review_status !== 'blocked' ? sched.url : dest;
    const review = classifyDestination(target, await blockedDomains());
    if (review === 'blocked') return message(lang, T[lang].blocked, 451, code);
    // 'pending' en la base: dominio nuevo o tarjeta denunciada, aún sin revisar. Sin estado (base
    // sin la migración de revisión): se decide solo por el dominio.
    const pending = card.review_status === 'pending' || (target !== dest && sched.review_status === 'pending');
    if (pending || (card.review_status == null && review === 'pending')) {
      return leavingPage(lang, code, target);
    }
    return new Response(null, { status: 302, headers: { ...headers, Location: target } });
  },
};
