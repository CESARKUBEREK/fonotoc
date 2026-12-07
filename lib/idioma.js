// Idioma de la portada según el visitante (lo usa middleware.js, en el edge de Vercel).
//
// Reglas (decisión 7 dic 2026):
//   1. Manda el idioma del navegador (Accept-Language). El país (cabecera x-vercel-ip-country)
//      solo decide si el navegador no pide ni español ni francés.
//   2. Solo actúa en la portada española («/» o «/index.html»). Quien entra a otra página se queda en ella.
//      Quien ya eligió idioma (cookie ft_idioma, que pone el selector ES/FR) manda sobre todo lo demás,
//      y quien llega a la portada desde otra página del sitio (por ejemplo, pulsando «ES») no se redirige.
//   3. Nunca se redirige a robots de buscadores ni a vistas previas de enlaces: Googlebot rastrea
//      desde EE. UU. y debe ver las dos versiones; el hreflang ES/FR ya le indica cuál mostrar.

export const COOKIE = 'ft_idioma';
export const UN_ANO = 60 * 60 * 24 * 365;

// Países donde, si el navegador no pide ni ES ni FR, conviene la versión francesa.
export const PAISES_FR = new Set([
  'FR', 'BE', 'CH', 'LU', 'MC', 'CA',
  'MA', 'DZ', 'TN', 'SN', 'CI', 'CM', 'ML', 'BF', 'NE', 'GN', 'BJ', 'TG', 'GA', 'CG', 'CD', 'MG', 'HT',
  'RE', 'GP', 'MQ', 'GF', 'YT', 'PF', 'NC', 'PM', 'BL', 'MF', 'WF',
]);

const BOT = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|meta-externalagent|embedly|quora link preview|pinterest|vkshare|whatsapp|telegram|skype|discord|slack|linkedin|twitter|mediapartners|lighthouse|pagespeed|headless|preview|python-requests|curl|wget|httpclient|go-http/i;

/** ¿Es un robot o una vista previa de enlaces? Sin user-agent también cuenta como robot. */
export function esRobot(ua) {
  return !ua || BOT.test(ua);
}

/** Lee el valor de una cookie de la cabecera Cookie. */
export function leerCookie(header, nombre) {
  for (const parte of (header || '').split(';')) {
    const i = parte.indexOf('=');
    if (i > 0 && parte.slice(0, i).trim() === nombre) return parte.slice(i + 1).trim();
  }
  return null;
}

/**
 * 'es', 'fr' o null según Accept-Language: gana el que tenga más peso (q);
 * con el mismo peso, el que aparece antes. null si no pide ninguno de los dos.
 */
export function idiomaNavegador(header) {
  let mejor = null, mejorQ = 0;
  for (const parte of (header || '').split(',')) {
    const [etiqueta, ...params] = parte.trim().split(';');
    const lang = etiqueta.trim().toLowerCase().split('-')[0];
    if (lang !== 'es' && lang !== 'fr') continue;
    let q = 1;
    for (const p of params) {
      const m = /^\s*q\s*=\s*([0-9.]+)\s*$/i.exec(p);
      if (m) q = Number(m[1]);
    }
    if (!(q > 0)) continue;
    if (q > mejorQ) { mejor = lang; mejorQ = q; }
  }
  return mejor;
}

/** Idioma para un visitante nuevo: navegador primero, país después, español por defecto. */
export function idiomaVisitante(acceptLanguage, pais) {
  const nav = idiomaNavegador(acceptLanguage);
  if (nav) return nav;
  return PAISES_FR.has((pais || '').toUpperCase()) ? 'fr' : 'es';
}

function mismoSitio(referer, host) {
  if (!referer || !host) return false;
  try { return new URL(referer).host === host; } catch { return false; }
}

/**
 * Decide qué hacer con una petición. Devuelve null (servir la página tal cual) o
 * { location, cookie } para redirigir a la portada francesa.
 */
export function decidir(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const url = new URL(request.url);
  if (url.pathname !== '/' && url.pathname !== '/index.html') return null;

  const h = request.headers;
  if (esRobot(h.get('user-agent'))) return null;
  if (mismoSitio(h.get('referer'), url.host)) return null;

  const elegido = leerCookie(h.get('cookie'), COOKIE);
  let idioma;
  if (elegido === 'es' || elegido === 'fr') idioma = elegido;
  else idioma = idiomaVisitante(h.get('accept-language'), h.get('x-vercel-ip-country'));

  if (idioma !== 'fr') return null;
  return {
    location: '/fr/' + url.search,
    cookie: elegido ? null : `${COOKIE}=fr; Path=/; Max-Age=${UN_ANO}; SameSite=Lax; Secure`,
  };
}
