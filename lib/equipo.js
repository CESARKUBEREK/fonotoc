// Fonotap Equipo: aviso de tarjeta parada y resumen semanal (api/avisos-equipo.js los envía cada mañana).
// Cuentan lecturas de la tarjeta, no reseñas: Fonotap no consulta Google.
import { escapeHtml, emailFrame, emailButton } from './email.js';

const SITE = 'https://fonotap.com';

const USES = {
  es: { resenas: 'Tarjeta de reseñas', wifi: 'Tarjeta Wi‑Fi', whatsapp: 'Tarjeta WhatsApp', reservas: 'Tarjeta de reservas', redes: 'Tarjeta de redes', visita: 'Tarjeta de visita', citas: 'Tarjeta de citas', evento: 'Tarjetas para evento', factura: 'Tarjeta de facturación', propinas: 'Tarjeta de propinas' },
  fr: { resenas: 'Carte d’avis', wifi: 'Carte Wi‑Fi', whatsapp: 'Carte WhatsApp', reservas: 'Carte de réservation', redes: 'Carte réseaux sociaux', visita: 'Carte de visite', citas: 'Carte de rendez-vous', evento: 'Cartes pour événement', factura: 'Carte de facturation', propinas: 'Carte pourboires' },
};

const T = {
  es: {
    account: '/mi-cuenta.html#pro', guide: '/guia-equipo-resenas.html', locale: 'es-ES',
    hello: 'Hola:',
    ref: (c) => `ref. ${c}`,
    quiet: (n) => `${n} días sin uso`,
    alert: {
      subject: (cards) => (cards.length === 1 ? `La tarjeta de ${cards[0].name} lleva ${cards[0].days} días sin uso` : `${cards.length} tarjetas llevan más de una semana sin uso`),
      one: (c) => `La tarjeta de ${c.name} no se ha usado en los últimos ${c.days} días.`,
      many: 'Estas tarjetas de reseñas no se han usado en más de una semana:',
      causes: 'Lo más habitual es que esté guardada en un cajón, que la persona esté de vacaciones o que no sepa cuándo ofrecerla. Acerque su teléfono a la tarjeta para comprobar que abre su ficha de Google. Si no funciona, se la cambiamos gratis: responda a este email.',
      once: 'No volveremos a avisarle por la misma tarjeta hasta que se use de nuevo.',
      button: 'Ver las tarjetas', guide: 'Guía para el equipo: cuándo ofrecer la tarjeta y qué decir',
    },
    weekly: {
      subject: (n) => `Su semana: ${n === 1 ? '1 toque' : `${n} toques`} en sus tarjetas`,
      title: (n) => (n === 1 ? '1 toque' : `${n} toques`), range: (a, b) => `Semana del ${a} al ${b}`,
      prev: (n) => `La semana anterior: ${n}.`,
      card: 'Tarjeta', week: 'Toques', before: 'Sem. anterior',
      note: 'Un toque es cada vez que alguien abre la tarjeta, con NFC o con el QR. No equivale a una reseña publicada.',
      button: 'Ver las estadísticas', guide: 'Guía para el equipo',
    },
    off: 'Desactivar estos emails',
  },
  fr: {
    account: '/fr/mon-compte.html#pro', guide: '/fr/guide-equipe-avis.html', locale: 'fr-FR',
    hello: 'Bonjour,',
    ref: (c) => `réf. ${c}`,
    quiet: (n) => `${n} jours sans utilisation`,
    alert: {
      subject: (cards) => (cards.length === 1 ? `Carte de ${cards[0].name} : ${cards[0].days} jours sans utilisation` : `${cards.length} cartes inutilisées depuis plus d’une semaine`),
      one: (c) => `La carte de ${c.name} n’a pas été utilisée depuis ${c.days} jours.`,
      many: 'Ces cartes d’avis n’ont pas été utilisées depuis plus d’une semaine :',
      causes: 'Le plus souvent, la carte est restée dans un tiroir, la personne est en congé ou ne sait pas à quel moment la proposer. Approchez votre téléphone de la carte pour vérifier qu’elle ouvre bien votre fiche Google. Si elle ne marche pas, nous l’échangeons gratuitement : répondez à cet e-mail.',
      once: 'Nous ne vous écrirons plus au sujet de cette carte tant qu’elle n’aura pas servi à nouveau.',
      button: 'Voir les cartes', guide: 'Guide pour l’équipe : quand proposer la carte et que dire',
    },
    weekly: {
      subject: (n) => `Votre semaine : ${n} ${n === 1 ? 'lecture' : 'lectures'} de vos cartes`,
      title: (n) => `${n} ${n === 1 ? 'lecture' : 'lectures'}`, range: (a, b) => `Semaine du ${a} au ${b}`,
      prev: (n) => `La semaine précédente : ${n}.`,
      card: 'Carte', week: 'Lectures', before: 'Sem. précédente',
      note: 'Une lecture correspond à chaque ouverture de la carte, en NFC ou avec le QR. Ce n’est pas un avis publié.',
      button: 'Voir les statistiques', guide: 'Guide pour l’équipe',
    },
    off: 'Désactiver ces e-mails',
  },
};

const P = (html, extra = '') => `<p style="font-size:16px;line-height:24px${extra}">${html}</p>`;
const SMALL = ';font-size:13px;line-height:20px;color:#6B635A';
const oneLine = (s) => String(s).replace(/\s+/g, ' ').trim();

function naming(lang) {
  return (c) => oneLine(c.staff || c.label || '') || `${USES[lang][c.use || 'resenas'] || c.use} (${T[lang].ref(c.code)})`;
}

function footer(t, guideText) {
  return {
    html: P(`<a href="${SITE}${t.guide}" style="color:#1A1714">${guideText}</a>`) +
      `<p style="${SMALL.slice(1)};margin-top:24px"><a href="${SITE}${t.account}" style="color:#6B635A">${t.off}</a></p>`,
    text: `${guideText}: ${SITE}${t.guide}\n\n${t.off}: ${SITE}${t.account}\n`,
  };
}

/** Aviso de tarjetas paradas. job: {lang, cards: [{code, staff, days}]}. */
export function alertEmail(job) {
  const lang = job.lang === 'fr' ? 'fr' : 'es';
  const t = T[lang], a = t.alert, name = naming(lang);
  const cards = job.cards.map((c) => ({ ...c, name: name(c) }));
  const solo = cards.length === 1;
  const foot = footer(t, a.guide);
  const html = emailFrame(P(t.hello) + P(solo ? escapeHtml(a.one(cards[0])) : a.many) +
    (solo ? '' : `<ul style="font-size:16px;line-height:26px;padding-left:20px">${cards.map((c) => `<li><b>${escapeHtml(c.name)}</b> · ${t.quiet(c.days)}</li>`).join('')}</ul>`) +
    P(a.causes) + P(a.once) + emailButton(SITE + t.account, a.button) + foot.html);
  const text = [t.hello, solo ? a.one(cards[0]) : a.many + '\n' + cards.map((c) => `- ${c.name} · ${t.quiet(c.days)}`).join('\n'),
    a.causes, a.once, `${a.button}: ${SITE}${t.account}`, foot.text].join('\n\n');
  return { subject: a.subject(cards), html, text };
}

/** Resumen semanal. job: {lang, from, to, total, previous, cards: [{code, use, staff, label, scans, previous, quiet_days}]}. */
export function weeklyEmail(job) {
  const lang = job.lang === 'fr' ? 'fr' : 'es';
  const t = T[lang], w = t.weekly, name = naming(lang);
  const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString(t.locale, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  // «Semana del 7 al 13 de diciembre»; con dos meses, «del 30 de noviembre al 6 de diciembre».
  const range = w.range(job.from.slice(0, 7) === job.to.slice(0, 7) ? String(Number(job.from.slice(8))) : day(job.from), day(job.to));
  const cell = (v, x = '') => `<td style="padding:10px 0;border-top:1px solid #E4D9C8${x}">${v}</td>`;
  const num = ';text-align:right;white-space:nowrap;padding-left:12px';
  const head = (v, x = '') => `<th style="padding:0 0 8px;text-align:left;font-size:13px;color:#6B635A${x}">${v}</th>`;
  const rows = job.cards.map((c) => `<tr>${cell(`<b>${escapeHtml(name(c))}</b>${c.quiet_days ? `<br><span style="font-size:13px;color:#A82A13">${t.quiet(c.quiet_days)}</span>` : ''}`)}${cell(`<b>${c.scans}</b>`, num)}${cell(c.previous, num + ';color:#6B635A')}</tr>`).join('');
  const foot = footer(t, w.guide);
  const html = emailFrame(`<p style="margin:0;color:#6B635A;font-size:14px">${range}</p>
<p style="font-size:34px;line-height:40px;font-weight:700;margin:4px 0">${w.title(job.total)}</p>` + P(w.prev(job.previous), ';margin-top:0') +
    `<table role="table" style="width:100%;border-collapse:collapse;font-size:16px;line-height:22px"><thead><tr>${head(w.card)}${head(w.week, num)}${head(w.before, num)}</tr></thead><tbody>${rows}</tbody></table>` +
    P(w.note, SMALL) + emailButton(SITE + t.account, w.button) + foot.html);
  const text = [range, `${w.title(job.total)}. ${w.prev(job.previous)}`,
    job.cards.map((c) => `- ${name(c)}: ${c.scans} (${w.before.toLowerCase()}: ${c.previous})${c.quiet_days ? ` · ${t.quiet(c.quiet_days)}` : ''}`).join('\n'),
    w.note, `${w.button}: ${SITE}${t.account}`, foot.text].join('\n\n');
  return { subject: w.subject(job.total), html, text };
}

/**
 * Envía los emails del día. Primero el resumen (lunes), que ya incluye las tarjetas paradas, y después los avisos.
 * Lo que falla se libera al final para el día siguiente: liberarlo antes lo volvería a reservar en esta misma vuelta.
 * En 45 s salen unos 50 emails; con más clientes, subir budgetMs y maxDuration (vercel.json).
 * d: { claimWeekly, claimAlerts, release, send, wait, now } (se inyectan para las pruebas).
 */
export async function runTeamMails(d, { batch = 25, budgetMs = 45000 } = {}) {
  const now = d.now || Date.now, start = now();
  const done = { weekly: 0, alerts: 0, failed: 0 };
  const failed = [];
  for (const [kind, claim, render] of [['weekly', d.claimWeekly, weeklyEmail], ['alerts', d.claimAlerts, alertEmail]]) {
    for (;;) {
      const jobs = await claim(batch);
      for (const job of jobs) {
        const codes = kind === 'weekly' ? job.alerted || [] : job.cards.map((c) => c.code);
        // Sin tiempo: lo reservado y no enviado se libera para mañana.
        if (now() - start > budgetMs) { failed.push([kind, job.email, codes]); continue; }
        try {
          await d.send({ to: job.email, ...render(job) });
          done[kind]++;
        } catch (e) {
          console.error('team_mail_failed', kind, e.message);
          failed.push([kind, job.email, codes]);
        }
        await d.wait(); // Resend limita los envíos por segundo
      }
      if (jobs.length < batch || now() - start > budgetMs) break;
    }
  }
  for (const f of failed) await d.release(...f).catch((e) => console.error('team_mail_release_failed', e.message));
  done.failed = failed.length;
  return done;
}
