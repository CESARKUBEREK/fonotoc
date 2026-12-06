// Genera la sección de testimonios a partir de lib/testimonios-datos.js.
// La usa scripts/build.mjs con la marca {{testimonios:es}} o {{testimonios:fr}}.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const TEXTOS = {
  es: {
    eyebrow: 'Clientes',
    titulo: 'Lo que cuentan los comercios que ya la usan',
    lead: 'Reseñas en la ficha de Google del negocio, contadas el día de la entrega y al cabo del plazo.',
    resultado: (t) => `De ${t.resenas.antes} a ${t.resenas.despues} reseñas en Google en ${t.resenas.dias} días`,
    antes: 'Antes', despues: 'Después',
    piloto: 'Tarjeta entregada gratis en el programa piloto, a cambio de un testimonio sincero.',
    alt: (t, cuando, fecha) => `Captura de la ficha de Google de ${t.negocio} (${cuando}, ${fecha})`,
    fecha: (iso) => iso.split('-').reverse().join('/'),
    nota: 'Testimonios de clientes reales, publicados con su autorización. Las cifras son las de cada negocio y dependen de su volumen de clientes; no son una promesa de resultado. Fonotap no premia ni filtra reseñas.',
  },
  fr: {
    eyebrow: 'Clients',
    titulo: 'Ce qu’en disent les commerces qui l’utilisent',
    lead: 'Avis sur la fiche Google de l’établissement, comptés le jour de la remise de la carte et à la fin de la période.',
    resultado: (t) => `De ${t.resenas.antes} à ${t.resenas.despues} avis Google en ${t.resenas.dias} jours`,
    antes: 'Avant', despues: 'Après',
    piloto: 'Carte offerte dans le cadre du programme pilote, en échange d’un témoignage sincère.',
    alt: (t, cuando, fecha) => `Capture de la fiche Google de ${t.negocio} (${cuando.toLowerCase()}, ${fecha})`,
    fecha: (iso) => iso.split('-').reverse().join('/'),
    nota: 'Témoignages de clients réels, publiés avec leur accord. Les chiffres sont ceux de chaque établissement et dépendent de sa fréquentation ; ce n’est pas une promesse de résultat. Fonotap ne récompense ni ne filtre les avis.',
  },
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const entero = (n) => Number.isInteger(n) && n >= 0;

/** Comprueba un testimonio publicado. Lanza un error con el motivo si falta algo. */
export function validar(t, root) {
  const id = t && t.id ? t.id : '(sin id)';
  const falla = (m) => { throw new Error(`testimonio ${id}: ${m}`); };
  if (!/^[a-z0-9-]+$/.test(t.id || '')) falla('id inválido (solo minúsculas, números y guiones)');
  if (!ISO.test(t.autorizacion || '')) falla('falta la fecha de la autorización firmada (autorizacion: AAAA-MM-DD)');
  for (const k of ['persona', 'negocio', 'ciudad']) if (!t[k] || !String(t[k]).trim()) falla(`falta «${k}»`);
  for (const k of ['sector', 'cita', 'cargo', 'tarjeta']) for (const l of ['es', 'fr']) {
    if (!t[k] || !String(t[k][l] || '').trim()) falla(`falta «${k}.${l}»`);
  }
  if (typeof t.piloto !== 'boolean') falla('falta «piloto» (true si la tarjeta fue gratis en el piloto, false si la compró)');
  const r = t.resenas || {};
  if (!entero(r.antes) || !entero(r.despues) || !entero(r.dias) || r.dias < 1) falla('resenas.antes, resenas.despues y resenas.dias deben ser enteros');
  if (r.despues < r.antes) falla('resenas.despues es menor que resenas.antes');
  const f = t.fechas || {};
  if (!ISO.test(f.antes || '') || !ISO.test(f.despues || '')) falla('faltan fechas.antes / fechas.despues (AAAA-MM-DD)');
  const dias = Math.round((Date.parse(f.despues) - Date.parse(f.antes)) / 86400000);
  if (dias !== r.dias) falla(`resenas.dias (${r.dias}) no coincide con las fechas de las capturas (${dias} días)`);
  if (t.autorizacion > new Date().toISOString().slice(0, 10)) falla('la autorización tiene fecha futura');
  const c = t.capturas || {};
  for (const k of ['antes', 'despues']) {
    if (!/^img\/testimonios\/[a-z0-9-]+\.(webp|png|jpe?g)$/.test(c[k] || '')) falla(`capturas.${k} debe estar en img/testimonios/`);
    if (root && !existsSync(join(root, c[k]))) falla(`no existe ${c[k]}`);
  }
}

/** Testimonios publicados y válidos. Lanza si alguno publicado está incompleto. */
export function publicados(lista, root) {
  const pub = lista.filter((t) => t && t.publicado === true);
  for (const t of pub) validar(t, root);
  const ids = new Set();
  for (const t of pub) { if (ids.has(t.id)) throw new Error(`testimonio ${t.id}: id repetido`); ids.add(t.id); }
  return pub;
}

/**
 * HTML de la sección. Devuelve '' si hay menos de `min` testimonios publicados.
 * `prefijo` es la ruta hasta la raíz del sitio desde la página ('' o '../').
 */
export function seccionTestimonios(lista, { lang, min, max, root, prefijo = '' }) {
  const T = TEXTOS[lang];
  if (!T) throw new Error(`testimonios: idioma desconocido «${lang}»`);
  const pub = publicados(lista, root);
  if (pub.length < min) return '';
  const items = pub.slice(0, max).map((t) => {
    const img = (k, cuando) => `<figure><a href="${prefijo}${esc(t.capturas[k])}"><img src="${prefijo}${esc(t.capturas[k])}" alt="${esc(T.alt(t, cuando, T.fecha(t.fechas[k])))}" loading="lazy" decoding="async" width="400" height="300"></a><figcaption>${cuando} · ${T.fecha(t.fechas[k])}</figcaption></figure>`;
    return `<article class="tm-card">` +
      `<p class="tm-result"><span class="tm-delta">+${t.resenas.despues - t.resenas.antes}</span>${esc(T.resultado(t))}</p>` +
      `<blockquote class="tm-quote"><p>${esc(t.cita[lang])}</p></blockquote>` +
      `<p class="tm-who"><b>${esc(t.persona)}</b>, ${esc(t.cargo[lang])} · ${esc(t.negocio)}<br><small>${esc(t.sector[lang])} · ${esc(t.ciudad)} · ${esc(t.tarjeta[lang])}</small></p>` +
      (t.piloto ? `<p class="tm-piloto">${T.piloto}</p>` : '') +
      `<div class="tm-shots">${img('antes', T.antes)}${img('despues', T.despues)}</div>` +
      `</article>`;
  }).join('');
  return `<section class="section" id="testimonios"><div class="wrap">` +
    `<div class="section-head"><p class="ft-eyebrow">${T.eyebrow}</p><h2 class="ft-h2">${T.titulo}</h2><p class="ft-lead">${T.lead}</p></div>` +
    `<div class="tm-grid">${items}</div>` +
    `<p class="tm-note">${T.nota}</p>` +
    `</div></section>`;
}
