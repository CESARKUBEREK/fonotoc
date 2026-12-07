// Routing Middleware de Vercel: elige el idioma de la portada (reglas en lib/idioma.js).
// Solo se ejecuta en «/» y «/index.html»; el resto del sitio se sirve sin pasar por aquí.
import { decidir } from './lib/idioma.js';

export const config = { matcher: ['/', '/index.html'] };

export default function middleware(request) {
  const d = decidir(request);
  // Seguir con la página estática (lo mismo que next() de @vercel/functions, sin añadir la dependencia).
  if (!d) return new Response(null, { headers: { 'x-middleware-next': '1' } });

  const headers = new Headers({ Location: d.location, 'Cache-Control': 'private, no-store', Vary: 'Accept-Language, Cookie' });
  if (d.cookie) headers.append('Set-Cookie', d.cookie);
  return new Response(null, { status: 307, headers });
}
