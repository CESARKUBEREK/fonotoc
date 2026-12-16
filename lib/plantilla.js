// Cabecera y pie comunes del sitio. Los usa scripts/build.mjs con las marcas
//   {{cabecera:es|fr}}   promo aparte: solo la <header> (menú de escritorio y móvil)
//   {{pie:es|fr}}        la <footer>
// Los enlaces se escriben desde la raíz del sitio y se convierten en relativos a cada página.
// La página actual se marca con aria-current="page" y el cambio de idioma lleva a la página
// equivalente (la <link rel="alternate" hreflang> de la plantilla) o, si no hay, a la portada.
import { posix } from 'node:path';

const CHEVRON = '<svg class="nav-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
const USER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

// [ruta desde la raíz, texto, descripción breve (solo en el desplegable), etiqueta]
export const MENU = {
  es: {
    home: 'index.html', logoLabel: 'Fonotap, inicio', navLabel: 'Principal', mobileLabel: 'Móvil', menu: 'Menú',
    productos: { label: 'Productos', familias: [
      ['Reseñas', [['tarjetas-resenas-google.html', 'Reseñas Google', 'Más opiniones, con un toque']]],
      ['Contacto digital', [
        ['tarjeta-de-visita-digital.html', 'Tarjeta de visita digital', 'Da su contacto y consigue el de quien la toca'],
        ['tarjetas-nfc.html#whatsapp', 'WhatsApp', 'Un chat directo con el negocio'],
        ['tarjetas-nfc.html#redes', 'Redes sociales', 'Más seguidores en Instagram o TikTok']]],
      ['Servicios', [
        ['tarjetas-nfc.html#wifi', 'Wi‑Fi sin clave', 'Conectarse sin dictar la contraseña'],
        ['tarjetas-nfc.html#reservas', 'Reservas y citas', 'TheFork, Booksy, Calendly, Doctolib…'],
        ['tarjetas-nfc.html#propinas', 'Propinas', 'Propina sin efectivo, directa al camarero']]],
      ['Soluciones profesionales', [
        ['tarjetas-nfc.html#personalizada', 'Personalizadas', 'Con el logo y los colores del negocio'],
        ['fonotap-equipo.html', 'Fonotap Equipo', 'Una tarjeta de reseñas con cada nombre', 'Nuevo'],
        ['tarjetas-nfc.html#eventos', 'Eventos', 'Bodas, ferias y congresos'],
        ['para-empresas.html', 'Empresas y equipos', 'Presupuesto desde 10 tarjetas'],
        ['tarjeta-de-facturacion.html', 'Facturación', 'Los datos de la empresa, sin dictarlos', 'Nuevo']]],
      ['Gestión', [['precios.html#pro', 'Fonotap Pro', 'Resumen semanal, avisos y estadísticas, opcional']]],
    ], destacado: { eyebrow: 'Recomendado', title: 'Pack Negocio: 3 tarjetas con soporte', text: '{{precio:3}} · pago único · envío incluido', href: 'precios.html#clientes', cta: 'Ver precios y packs', more: ['tarjetas-nfc.html', 'Ver todas las tarjetas'] } },
    negocio: { label: 'Para su negocio', items: [
      ['para-restaurantes.html', 'Restaurantes y cafés'],
      ['para-peluquerias.html', 'Peluquerías y estética'],
      ['visitas-inmobiliarias.html', 'Inmobiliarias'],
    ] },
    simples: [['precios.html', 'Precios'], ['como-funciona.html', 'Cómo funciona']],
    recursos: { label: 'Recursos', items: [
      ['blog/index.html', 'Blog'],
      ['como-funciona.html#faq', 'Preguntas frecuentes'],
      ['blog/comparativa-qr-papel-tarjeta-generica-fonotap.html', 'Comparativa'],
      ['cambiar-datos-tarjeta-contacto.html', 'Cambiar los datos de una tarjeta'],
      ['contacto.html', 'Contacto'],
    ] },
    cuenta: ['mi-cuenta.html', 'Mi cuenta'], seguir: ['seguir-mi-pedido.html', 'Seguir mi pedido'],
    pedir: ['pedido.html', 'Pedir tarjeta'],
    idioma: { label: 'Cambiar de idioma', yo: 'ES', otro: 'FR', otroLang: 'fr', otroNombre: 'Français', texto: 'Idioma', yoNombre: 'Español', home: 'fr/index.html' },
    pie: {
      lema: 'Un toque y listo.', intro: 'Tarjetas NFC + QR configuradas y probadas. Listas en 24 h · Entrega en 2–5 días hábiles tras el envío.',
      contacto: 'Escribir un mensaje', quienes: ['quienes-somos.html', 'Quiénes somos'],
      garantias: ['Probada antes de enviar', 'Pago único, sin cuotas', 'Si falla o no llega, otra o el reembolso'],
      cols: [
        ['Productos', [['tarjetas-resenas-google.html', 'Tarjeta de reseñas Google'], ['tarjeta-de-visita-digital.html', 'Tarjeta de visita digital'], ['tarjetas-nfc.html#wifi', 'Tarjeta Wi‑Fi sin clave'], ['tarjetas-nfc.html#whatsapp', 'Tarjeta WhatsApp'], ['tarjetas-nfc.html#citas', 'Tarjeta de citas'], ['tarjetas-nfc.html#propinas', 'Tarjeta de propinas'], ['tarjetas-nfc.html#personalizada', 'Tarjeta personalizada'], ['tarjetas-nfc.html#eventos', 'Tarjetas para eventos'], ['tarjeta-de-facturacion.html', 'Tarjeta de facturación'], ['precios.html', 'Precios y packs']]],
        ['En preparación', [['vuelvo-enseguida.html', 'Vuelvo enseguida'], ['lo-de-siempre.html', 'Lo de siempre'], ['argentina.html', 'Fonotap en Argentina']]],
        ['Para su negocio', [['para-restaurantes.html', 'Restaurantes y cafés'], ['para-peluquerias.html', 'Peluquerías y estética'], ['visitas-inmobiliarias.html', 'Visitas inmobiliarias'], ['fonotap-equipo.html', 'Fonotap Equipo'], ['para-empresas.html', 'Empresas y equipos'], ['precios.html#pro', 'Fonotap Pro']]],
        ['Ayuda', [['como-funciona.html', 'Cómo funciona'], ['como-funciona.html#faq', 'Preguntas frecuentes'], ['blog/comparativa-qr-papel-tarjeta-generica-fonotap.html', 'Comparativa'], ['blog/index.html', 'Blog'], ['contacto.html', 'Contacto']]],
        ['Mi pedido', [['mi-cuenta.html', 'Mi espacio cliente'], ['seguir-mi-pedido.html', 'Seguir mi pedido'], ['cambiar-datos-tarjeta-contacto.html', 'Cambiar los datos de una tarjeta'], ['politica-de-envios.html', 'Envíos'], ['politica-de-devoluciones.html', 'Devoluciones']]],
      ],
      pago: 'Pago seguro con Stripe',
      legal: [['aviso-legal.html', 'Aviso legal'], ['politica-de-privacidad.html', 'Privacidad'], ['condiciones-generales-de-venta.html', 'Condiciones de venta'], ['condiciones-de-uso.html', 'Condiciones de uso']],
    },
  },
  fr: {
    home: 'fr/index.html', logoLabel: 'Fonotap, accueil', navLabel: 'Navigation principale', mobileLabel: 'Navigation mobile', menu: 'Menu',
    productos: { label: 'Produits', familias: [
      ['Avis', [['fr/cartes-avis-google.html', 'Avis Google', 'Plus d’avis, d’un simple geste']]],
      ['Contact digital', [
        ['fr/carte-de-visite-digitale.html', 'Carte de visite digitale', 'Donne votre contact et récupère celui de l’autre'],
        ['fr/cartes-nfc.html#whatsapp', 'WhatsApp', 'Une discussion directe avec le commerce'],
        ['fr/cartes-nfc.html#reseaux', 'Réseaux sociaux', 'Plus d’abonnés sur Instagram ou TikTok']]],
      ['Services', [
        ['fr/cartes-nfc.html#wifi', 'Wi‑Fi sans mot de passe', 'Se connecter sans dicter le code'],
        ['fr/cartes-nfc.html#reservations', 'Réservations et rendez-vous', 'TheFork, Planity, Calendly, Doctolib…'],
        ['fr/cartes-nfc.html#pourboires', 'Pourboires', 'Un pourboire sans espèces, direct au serveur']]],
      ['Solutions professionnelles', [
        ['fr/cartes-nfc.html#personnalisee', 'Personnalisées', 'Avec le logo et les couleurs du commerce'],
        ['fr/fonotap-equipe.html', 'Fonotap Équipe', 'Une carte d’avis à chaque prénom', 'Nouveau'],
        ['fr/cartes-nfc.html#evenements', 'Événements', 'Mariages, salons et congrès'],
        ['fr/entreprises.html', 'Entreprises et équipes', 'Devis à partir de 10 cartes'],
        ['fr/carte-de-facturation.html', 'Facturation', 'Le SIREN de l’entreprise, sans l’épeler', 'Nouveau']]],
      ['Gestion', [['fr/tarifs.html#pro', 'Fonotap Pro', 'Résumé de la semaine, alertes et statistiques, en option']]],
    ], destacado: { eyebrow: 'Recommandé', title: 'Pack Commerce : 3 cartes avec support', text: '{{precio:3}} · paiement unique · livraison incluse', href: 'fr/tarifs.html#clients', cta: 'Voir les tarifs', more: ['fr/cartes-nfc.html', 'Voir toutes les cartes'] } },
    negocio: { label: 'Par métier', items: [
      ['fr/restaurants.html', 'Restaurants et cafés'],
      ['fr/coiffeurs-instituts.html', 'Coiffeurs et instituts'],
      ['fr/visites-immobilieres.html', 'Immobilier'],
    ] },
    simples: [['fr/tarifs.html', 'Tarifs'], ['fr/comment-ca-marche.html', 'Comment ça marche']],
    recursos: { label: 'Ressources', items: [
      ['fr/blog/index.html', 'Blog'],
      ['fr/comment-ca-marche.html#faq', 'Questions fréquentes'],
      ['fr/blog/comparatif-qr-papier-carte-generique-fonotap.html', 'Comparatif'],
      ['fr/modifier-carte-contact.html', 'Modifier une carte'],
      ['fr/contact.html', 'Contact'],
    ] },
    cuenta: ['fr/mon-compte.html', 'Mon compte'], seguir: ['fr/suivre-ma-commande.html', 'Suivre ma commande'],
    pedir: ['fr/commande.html', 'Commander'],
    idioma: { label: 'Changer de langue', yo: 'FR', otro: 'ES', otroLang: 'es', otroNombre: 'Español', texto: 'Langue', yoNombre: 'Français', home: 'index.html' },
    pie: {
      lema: 'Un tap et c’est fait.', intro: 'Cartes NFC + QR configurées et testées. Prêtes en 24 h · Livraison en 3 jours ouvrés environ après l’envoi.',
      contacto: 'Nous écrire', quienes: ['fr/a-propos.html', 'Qui sommes-nous'],
      garantias: ['Testée avant l’envoi', 'Paiement unique, sans abonnement', 'Si elle ne marche pas ou n’arrive pas : une autre ou le remboursement'],
      cols: [
        ['Produits', [['fr/cartes-avis-google.html', 'Carte avis Google'], ['fr/carte-de-visite-digitale.html', 'Carte de visite digitale'], ['fr/cartes-nfc.html#wifi', 'Carte Wi‑Fi sans mot de passe'], ['fr/cartes-nfc.html#whatsapp', 'Carte WhatsApp'], ['fr/cartes-nfc.html#rendez-vous', 'Carte de rendez-vous'], ['fr/cartes-nfc.html#pourboires', 'Carte pourboires'], ['fr/cartes-nfc.html#personnalisee', 'Carte personnalisée'], ['fr/cartes-nfc.html#evenements', 'Cartes pour événements'], ['fr/carte-de-facturation.html', 'Carte de facturation'], ['fr/tarifs.html', 'Tarifs et packs']]],
        ['En préparation', [['fr/je-reviens.html', 'Je reviens'], ['fr/comme-d-habitude.html', 'Comme d’habitude']]],
        ['Par métier', [['fr/restaurants.html', 'Restaurants et cafés'], ['fr/coiffeurs-instituts.html', 'Coiffeurs et instituts'], ['fr/visites-immobilieres.html', 'Visites immobilières'], ['fr/fonotap-equipe.html', 'Fonotap Équipe'], ['fr/entreprises.html', 'Entreprises et équipes'], ['fr/tarifs.html#pro', 'Fonotap Pro']]],
        ['Aide', [['fr/comment-ca-marche.html', 'Comment ça marche'], ['fr/comment-ca-marche.html#faq', 'Questions fréquentes'], ['fr/blog/comparatif-qr-papier-carte-generique-fonotap.html', 'Comparatif'], ['fr/blog/index.html', 'Blog'], ['fr/contact.html', 'Contact']]],
        ['Ma commande', [['fr/mon-compte.html', 'Mon espace client'], ['fr/suivre-ma-commande.html', 'Suivre ma commande'], ['fr/modifier-carte-contact.html', 'Modifier une carte'], ['fr/politique-de-livraison.html', 'Livraison'], ['fr/politique-de-retour.html', 'Retours']]],
      ],
      pago: 'Paiement sécurisé par Stripe',
      legal: [['fr/mentions-legales.html', 'Mentions légales'], ['fr/politique-de-confidentialite.html', 'Confidentialité'], ['fr/conditions-generales-de-vente.html', 'CGV'], ['fr/conditions-d-utilisation.html', 'Conditions d’utilisation']],
    },
  },
};

/** Ruta relativa desde la página (pagePath, desde la raíz) a target (desde la raíz, con #ancla opcional). */
export function enlace(target, pagePath) {
  const [path, hash] = target.split('#');
  let rel;
  if (path === 'index.html' || path.endsWith('/index.html')) {
    // Portadas: enlazar a la carpeta («./», «blog/», «../fr/»), que es la URL canónica,
    // para que Google no descubra también «/index.html» como página alternativa.
    const dir = posix.relative(posix.dirname(pagePath), posix.dirname(path));
    rel = dir ? dir + '/' : './';
  } else {
    rel = posix.relative(posix.dirname(pagePath), path);
    if (!rel) rel = posix.basename(path);
  }
  return rel + (hash ? '#' + hash : '');
}

function esActual(target, pagePath) {
  return !target.includes('#') && target === pagePath;
}

function a(target, text, pagePath, extra = '') {
  const cur = esActual(target, pagePath) ? ' aria-current="page"' : '';
  return `<a href="${enlace(target, pagePath)}"${cur}${extra}>${text}</a>`;
}

/** Página equivalente en el otro idioma, desde la raíz, según <link rel="alternate" hreflang>. */
export function alternativa(html, lang) {
  const m = MENU[lang];
  const re = new RegExp(`<link rel="alternate" hreflang="${m.idioma.otroLang}" href="https://fonotap\\.com/([^"]*)">`);
  const found = html.match(re);
  if (!found) return m.idioma.home;
  const path = found[1];
  if (path === '' ) return 'index.html';
  // Portadas sin barra final: «fr», «blog», «fr/blog».
  return path.endsWith('.html') ? path : path.replace(/\/$/, '') + '/index.html';
}

/** Entradas de un grupo, con o sin familias. */
const entradas = (grupo) => grupo.items || grupo.familias.flatMap(([, items]) => items);

function desplegable(grupo, pagePath, cls = '') {
  const activo = entradas(grupo).some(([t]) => esActual(t, pagePath)) ? ' nav-dd-active' : '';
  const enlaces = (lista) => lista.map(([t, txt, desc, tag]) => {
    const cur = esActual(t, pagePath) ? ' aria-current="page"' : '';
    const etiqueta = tag ? ` <span class="ft-chip ft-chip-sol nav-tag">${tag}</span>` : '';
    return desc
      ? `<a class="nav-item" href="${enlace(t, pagePath)}"${cur}><b>${txt}${etiqueta}</b><small>${desc}</small></a>`
      : `<a class="nav-item" href="${enlace(t, pagePath)}"${cur}>${txt}</a>`;
  }).join('');
  const items = grupo.familias
    ? grupo.familias.map(([titulo, lista]) => `<div class="nav-fam"><p class="nav-fam-title">${titulo}</p>${enlaces(lista)}</div>`).join('')
    : enlaces(grupo.items);
  let extra = '';
  if (grupo.destacado) {
    const d = grupo.destacado;
    extra = `<div class="nav-feature"><p class="nav-feature-eyebrow">${d.eyebrow}</p><b>${d.title}</b><span>${d.text}</span>` +
      `<a class="ft-btn ft-btn-sm nav-feature-btn" href="${enlace(d.href, pagePath)}">${d.cta}</a>` +
      `<a class="nav-feature-more" href="${enlace(d.more[0], pagePath)}">${d.more[1]} →</a></div>`;
  }
  return `<details class="nav-dd${activo}"><summary>${grupo.label}${CHEVRON}</summary>` +
    `<div class="nav-panel${cls}"><div class="nav-items">${items}</div>${extra}</div></details>`;
}

function grupoMovil(grupo, pagePath) {
  const enlaces = (lista) => lista.map(([t, txt, , tag]) => a(t, tag ? `${txt} · ${tag}` : txt, pagePath)).join('');
  const links = grupo.familias
    ? grupo.familias.map(([titulo, lista]) => `<p class="nav-fam-title">${titulo}</p>${enlaces(lista)}`).join('')
    : enlaces(grupo.items);
  return `<details class="mnav-group"><summary>${grupo.label}${CHEVRON}</summary><div class="mnav-links">${links}</div></details>`;
}

export function cabecera(lang, pagePath, html) {
  const m = MENU[lang];
  if (!m) throw new Error(`${pagePath}: idioma desconocido en {{cabecera:${lang}}}`);
  const alt = enlace(alternativa(html, lang), pagePath);
  const i = m.idioma;
  const simples = m.simples.map(([t, txt]) => a(t, txt, pagePath)).join('');
  const logo = enlace('img/logo.svg', pagePath), logoRev = enlace('img/logo-reverse.svg', pagePath);
  return `<header class="site-header">
<div class="wrap">
<a class="logo" href="${enlace(m.home, pagePath)}" aria-label="${m.logoLabel}"><img class="light" src="${logo}" alt="Fonotap" width="151" height="34"><img class="dark" src="${logoRev}" alt="" width="151" height="34"></a>
<nav class="nav" aria-label="${m.navLabel}">${desplegable(m.productos, pagePath, ' nav-panel-wide')}${desplegable(m.negocio, pagePath)}${simples}${desplegable(m.recursos, pagePath)}</nav>
<div class="header-cta"><a class="nav-account" href="${enlace(m.cuenta[0], pagePath)}">${USER}<span>${m.cuenta[1]}</span></a><a class="lang" href="${alt}" hreflang="${i.otroLang}" lang="${i.otroLang}" title="${i.otroNombre}"><span aria-hidden="true">${i.yo} · </span><b>${i.otro}</b></a><a class="ft-btn ft-btn-primary ft-btn-sm" href="${enlace(m.pedir[0], pagePath)}">${m.pedir[1]}</a>
<button class="menu-btn" aria-expanded="false" aria-controls="mnav">${m.menu}</button></div>
</div>
<nav id="mnav" class="mobile-nav" aria-label="${m.mobileLabel}">${grupoMovil(m.productos, pagePath)}${grupoMovil(m.negocio, pagePath)}${m.simples.map(([t, txt]) => a(t, txt, pagePath, ' class="mnav-top"')).join('')}${grupoMovil(m.recursos, pagePath)}
<div class="mnav-actions"><a class="ft-btn ft-btn-sm" href="${enlace(m.cuenta[0], pagePath)}">${m.cuenta[1]}</a><a class="ft-btn ft-btn-sm" href="${enlace(m.seguir[0], pagePath)}">${m.seguir[1]}</a></div>
<p class="mnav-lang">${i.texto}: <b>${i.yoNombre}</b> · <a href="${alt}" hreflang="${i.otroLang}" lang="${i.otroLang}">${i.otroNombre}</a></p>
<a class="ft-btn ft-btn-primary ft-btn-block" href="${enlace(m.pedir[0], pagePath)}">${m.pedir[1]}</a></nav>
</header>
<script src="${enlace('js/nav.js', pagePath)}" defer></script>`;
}

export function pie(lang, pagePath, html) {
  const m = MENU[lang];
  if (!m) throw new Error(`${pagePath}: idioma desconocido en {{pie:${lang}}}`);
  const p = m.pie, i = m.idioma;
  const alt = enlace(alternativa(html, lang), pagePath);
  const cols = p.cols.map(([h, links]) => `<div><h3>${h}</h3><ul>${links.map(([t, txt]) => `<li>${a(t, txt, pagePath)}</li>`).join('')}</ul></div>`).join('\n');
  const contacto = lang === 'fr' ? 'fr/contact.html' : 'contacto.html';
  return `<footer class="site-footer">
<div class="wrap">
<div class="footer-trust"><ul>${p.garantias.map((g) => `<li>${CHECK}${g}</li>`).join('')}</ul><a class="ft-btn ft-btn-sm" href="${enlace(m.seguir[0], pagePath)}">${m.seguir[1]}</a></div>
<div class="footer-grid">
<div class="footer-brand"><img src="${enlace('img/logo.svg', pagePath)}" alt="Fonotap" width="133" height="30" class="light-only"><p>${p.lema}<br>${p.intro}</p><p class="footer-contact"><a href="mailto:contact@fonotap.com">contact@fonotap.com</a><br>${a(contacto, p.contacto, pagePath)} · ${a(p.quienes[0], p.quienes[1], pagePath)}</p></div>
${cols}
</div>
<div class="legal"><span>© 2026 Fonotap · Cyrano SAS · ${p.pago}</span><span>${p.legal.map(([t, txt]) => a(t, txt, pagePath)).join(' · ')} · <a href="${alt}" hreflang="${i.otroLang}" lang="${i.otroLang}">${i.otroNombre}</a></span></div>
</div>
</footer>`;
}
