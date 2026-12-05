// Control de los destinos a los que redirige /t/<código>.
//
// - BLOQUEADOS: nunca se aceptan (acortadores que esconden el destino real, dominios de
//   Fonotap reescritos, etc.). El equipo añade más en la tabla fonotap.blocked_domains.
// - CONFIANZA: dominios de servicios conocidos (Google, redes, reservas, pagos). Un destino
//   en ellos se publica directamente.
// - Cualquier otro dominio se acepta, pero queda «pendiente de revisión»: /t/ muestra antes
//   una página intermedia con el dominio de destino y el botón «Denunciar», y el equipo
//   recibe un aviso para aprobarlo o bloquearlo.

const BLOQUEADOS = [
  // Acortadores: esconden adónde lleva la tarjeta.
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'buff.ly', 'cutt.ly', 'rebrand.ly',
  'shorturl.at', 'rb.gy', 'tiny.cc', 'bl.ink', 's.id', 'v.gd', 'qrco.de', 'shorturl.com',
  // Hospedaje anónimo de archivos o páginas, muy usado para phishing.
  'ngrok.io', 'ngrok-free.app', 'trycloudflare.com', 'duckdns.org', 'no-ip.com', '000webhostapp.com',
  // Dominios antiguos o parecidos al nuestro.
  'fonotoc.com',
];

const CONFIANZA = [
  // Google (reseñas, fichas, mapas)
  'google.com', 'google.es', 'google.fr', 'g.page', 'goo.gl/maps', 'maps.app.goo.gl', 'g.co', 'search.google.com', 'business.google.com',
  // Mensajería y redes
  'wa.me', 'whatsapp.com', 'instagram.com', 'facebook.com', 'fb.me', 'tiktok.com', 'linkedin.com',
  'x.com', 'twitter.com', 'youtube.com', 'youtu.be', 'pinterest.com', 'linktr.ee', 'threads.net',
  // Reservas y citas
  'calendly.com', 'doctoralia.es', 'doctolib.fr', 'booksy.com', 'treatwell.es', 'treatwell.fr',
  'thefork.es', 'thefork.fr', 'lafourchette.com', 'covermanager.com', 'opentable.com', 'opentable.es',
  'planity.com', 'fresha.com', 'zenchef.com', 'resy.com', 'booking.com', 'airbnb.com', 'airbnb.es', 'airbnb.fr',
  // Pagos y propinas
  'paypal.me', 'paypal.com', 'revolut.me', 'revolut.com', 'sumeria.eu', 'lydia-app.com', 'mercadopago.com',
  'bizum.es', 'buymeacoffee.com', 'ko-fi.com',
  // Opiniones
  'tripadvisor.com', 'tripadvisor.es', 'tripadvisor.fr', 'trustpilot.com',
];

/** Dominio (sin «www.») de una URL http(s), en minúsculas, o null. */
export function hostOf(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  } catch {
    return null;
  }
}

const matches = (host, domain) => host === domain || host.endsWith('.' + domain);

/**
 * Clasifica un destino: 'approved' (dominio de confianza), 'pending' (dominio nuevo, a revisar)
 * o 'blocked'. extraBlocked: dominios de la tabla fonotap.blocked_domains.
 * 'page' (ficha de visita) y null (Wi‑Fi, contacto en el chip) no salen de Fonotap: 'approved'.
 */
export function classifyDestination(dest, extraBlocked = []) {
  if (!dest || dest === 'page') return 'approved';
  const host = hostOf(dest);
  if (!host) return 'blocked';
  if (host === 'fonotap.com' || host.endsWith('.fonotap.com')) {
    // Un /t/ que lleva a otro /t/ podría encadenar redirecciones sin control.
    return new URL(dest).pathname.startsWith('/t/') ? 'blocked' : 'approved';
  }
  // IP en lugar de dominio, o dominio internacionalizado (puede imitar a otro con letras parecidas).
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':') || host.split('.').some((p) => p.startsWith('xn--'))) {
    return 'pending';
  }
  // Orden: lo que bloquea el equipo manda; después la confianza (así maps.app.goo.gl pasa
  // aunque goo.gl esté en la lista fija); después la lista fija de bloqueados.
  if (extraBlocked.some((d) => matches(host, String(d).toLowerCase()))) return 'blocked';
  const full = host + new URL(dest).pathname;
  if (CONFIANZA.some((d) => (d.includes('/') ? full.startsWith(d) : matches(host, d)))) return 'approved';
  if (BLOQUEADOS.some((d) => matches(host, d))) return 'blocked';
  return 'pending';
}

export const _lists = { BLOQUEADOS, CONFIANZA };
