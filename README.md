# Fonotap — sitio web (borrador)

Sitio estático (HTML + CSS) de Fonotap: tarjetas NFC + QR configuradas y listas en 24 h.

- Despliegue: Vercel, sin comando de build (Framework Preset: Other). Se publican los archivos tal como están en el repositorio.

## Cómo se editan las páginas (generador)

**No se editan las páginas de la raíz a mano.** Cada página tiene su plantilla en `src/` (misma ruta: `src/precios.html` → `precios.html`).

```
1. editar src/<página>.html   (o los precios en lib/catalogo-datos.js)
2. npm run generar              (escribe las páginas, js/catalogo.js y la CSP de vercel.json)
3. npm test                   (falla si algo publicado no coincide con src/ + catálogo)
4. commit de src/ y de lo generado
```

- **Precios: una sola fuente, `lib/catalogo-datos.js`.** La usan el servidor (`lib/catalog.js`, que calcula el importe del pago), la página de pedido (`js/catalogo.js`, generado) y todas las páginas (marcas `{{precio:3}}`, `{{unidad:3}}`, `{{ahorro:3}}`, `{{ahorro-pct:3}}`, `{{separado:3}}`, `{{diferencia:3:1}}`, `{{importe:1}}` para JSON-LD, `{{extra:reposicion}}`). La lista completa está al principio de `scripts/build.mjs`. Una marca desconocida detiene el generador.
- **Cabecera y pie: `lib/plantilla.js`.** Todas las páginas (salvo `404.html`) llevan `{{cabecera:es}}` / `{{pie:es}}` (o `:fr`). Los menús, enlaces y textos se cambian ahí una sola vez; el generador convierte todos los enlaces en rutas completas desde la raíz (las portadas se sirven sin barra final, `/fr`, y ahí un enlace relativo se rompe), marca la página actual y enlaza el cambio de idioma con la página equivalente (su `<link rel="alternate" hreflang>`). Los desplegables son `<details>` y funcionan sin JavaScript; `js/nav.js` solo cierra el resto al abrir uno y los cierra con Escape o al pulsar fuera.
- **Testimonios: `lib/testimonios-datos.js`.** Solo clientes reales con autorización firmada y capturas de Google en `img/testimonios/`. La marca `{{testimonios:es}}` / `{{testimonios:fr}}` (inicio y página de reseñas) no escribe nada hasta que haya 3 publicados; el generador se detiene si a uno le falta la autorización, una captura o las cifras no cuadran con las fechas.
- **Caché:** el generador añade `?v=<huella del archivo>` a cada CSS, JS e imagen propios, así que `css/`, `js/` e `img/` se sirven con caché de un año (`immutable`). Ya no hay que cambiar números de versión a mano.
- **CSP:** los `<script>` en línea se permiten por su huella SHA-256, que el generador recalcula en `vercel.json`. Si se añade un script en línea, basta con `npm run generar`.
- El script se llama `generar` y no `build` a propósito: si `package.json` tuviera un script `build`, Vercel lo ejecutaría y esperaría una carpeta `public`, y el despliegue fallaría.
- **Idioma de la portada: `middleware.js` + `lib/idioma.js`** (Routing Middleware de Vercel, solo en `/` y `/index.html`). Un visitante nuevo cuyo navegador prefiere el francés (o, si no pide ni ES ni FR, que llega desde un país francófono según `x-vercel-ip-country`) va con un 307 a `/fr`. No se redirige a robots ni vistas previas de enlaces, ni a quien llega desde otra página del sitio. El selector ES/FR guarda la elección en la cookie `ft_idioma` (`js/nav.js`), que manda sobre todo lo demás.
- `.vercelignore` deja fuera de la web `src/`, `scripts/`, `tests/`, `supabase/` y este README.
- **Trato:** usted en español y «vous» en francés, en todo el sitio. `tests/trato-usted.test.js` falla si una página tutea o usa voseo.
- **Sitemap:** `sitemap.xml` se edita a mano. Cada página nueva indexable necesita su entrada, con `lastmod` y los mismos `hreflang` que su `<head>`; `tests/sitemap.test.js` falla si falta algo.
- GitHub Actions ejecuta `npm test` en cada pull request.
- Imagen para redes (`img/og-cover.jpg`, `img/og-cover-fr.jpg`): `python3 scripts/og_cover.py --fonts …` (instrucciones dentro del script). Usa las escenas de `img/tarjetas/` y el precio del catálogo; después, `npm run generar`. Las páginas de aplicaciones tienen su propia portada en `img/og/`, con el mismo script.

## Pedidos y pagos (diciembre 2026)

El cliente elige, configura y paga en `pedido.html` / `fr/commande.html` sin salir de la web.
El formulario de pago es el **formulario incrustado de Stripe** (`ui_mode=form`): tarjeta, Apple Pay,
Google Pay y PayPal según lo activado en el panel de Stripe. Los datos de tarjeta nunca pasan por el servidor.

```
navegador ──POST /api/checkout──► lib/catalog.js (precio en servidor) ──► Supabase: pedido «pending»
                                  └► lib/payments/stripe.js ──► Stripe Checkout Session ──► client_secret
Stripe ──POST /api/stripe-webhook──► firma verificada ──► payment_events (idempotencia) ──► pedido «paid»
pedido-confirmado.html ──GET /api/order?session_id=…──► estado del pedido (sin datos sensibles)
```

- Cambiar de proveedor de pagos = escribir otro `lib/payments/<proveedor>.js` con
  `createCheckout`, `parseWebhook` y `getCheckoutStatus`.
- Precios: `lib/catalog.js` (servidor) y la copia de `js/pedido.js` (solo para mostrar el resumen).
- Pruebas: `npm test`.

### Puesta en marcha

1. **Supabase**: los pedidos viven en el proyecto **DOrkesta** (`xgbmpziocflgsszzgyeb`, Oregón), en el esquema
   propio `fonotap`, separado de Orkesta. Migración aplicada el 5/12/2026:
   `supabase/migrations/20261205110000_fonotap_pedidos.sql`. La web solo llama a las funciones
   `public.fonotap_*` (ejecutables únicamente por `service_role`). Ver pedidos: tabla `fonotap.orders`.
2. **Variables en Vercel** (Settings → Environment Variables; primero con claves de prueba):
   `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`,
   `SUPABASE_URL` (`https://xgbmpziocflgsszzgyeb.supabase.co`), `SUPABASE_SERVICE_ROLE_KEY` (la «secret key» de DOrkesta).
3. **Stripe → Developers → Webhooks**: endpoint `https://<dominio>/api/stripe-webhook` con los eventos
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `checkout.session.async_payment_failed` y `checkout.session.expired`. Su «signing secret» es `STRIPE_WEBHOOK_SECRET`.
4. **Stripe → Settings → Payment methods**: activar Apple Pay, Google Pay y PayPal, y registrar el dominio
   en «Payment method domains» (necesario para Apple Pay).
5. **Aviso de cada pedido**: Stripe → Settings → Email notifications → «Successful payments».
6. Probar con la tarjeta `4242 4242 4242 4242` (cualquier fecha futura y CVC) y comprobar el pedido en la
   tabla `fonotap.orders` (`status = paid`).

Estados del pedido: `status` (pago) y `fulfillment_status` (`in_production`, o `awaiting_design` para
personalizadas y eventos; después `shipped`). `fonotap.purge_chip_data()` borra claves Wi‑Fi y contactos del chip
30 días después del envío; pg_cron la ejecuta cada día a las 04:10 UTC (`fonotap-purge-chip-data`).

### Dominio (5 dic 2026)

Dominio principal: **fonotap.com**. `vercel.json` redirige `www.fonotap.com` y `(www.)fonotoc.com` a `https://fonotap.com`
(solo actúa si esos dominios están añadidos al proyecto en Vercel). `og-cover*` ya muestra fonotap.com (6/12/2026).

## Espacio cliente y enlaces de las tarjetas (diciembre 2026)

- **Cada tarjeta tiene un código** de 8 caracteres (tabla `fonotap.cards`), creado automáticamente cuando el pedido pasa a pagado. **El chip y el QR deben grabarse con `https://fonotap.com/t/<código>`**, no con el destino final: así el cliente puede cambiar el destino sin cambiar la tarjeta. Excepciones: Wi‑Fi y visita «contacto en el chip», que se graban con los datos directamente.
- `/t/<código>` (reescrito a `api/t.js`) redirige con un 302 sin caché al destino actual, muestra la ficha de la tarjeta de visita (con `?vcf=1` descarga el contacto) y cuenta las lecturas.
- **Acceso:** `mi-cuenta.html` / `fr/mon-compte.html`. El cliente escribe su email y recibe un enlace de un solo uso (20 min) si tiene pedidos pagados; la respuesta es la misma si no los tiene. El enlace se canjea con un POST (los antivirus de correo no lo gastan) y abre una sesión de 30 días en la cookie `ft_session` (HttpOnly, Secure, SameSite=Lax). En la base solo se guardan hashes SHA‑256. Máximo 5 enlaces por email y hora.
- **API:** `POST /api/auth/request`, `POST /api/auth/verify`, `POST /api/auth/logout`, `GET/POST /api/account`. Los POST exigen JSON y el mismo origen.
- **Variables nuevas en Vercel:** `RESEND_API_KEY` (cuenta en resend.com con el dominio fonotap.com verificado: registros SPF/DKIM en el DNS) y, opcional, `EMAIL_FROM` (por defecto `Fonotap <contact@fonotap.com>`).
- Migración: `supabase/migrations/20261205150000_fonotap_espacio_cliente.sql`.
- **Foto de la ficha de visita:** la sube el cliente en el pedido o en su espacio cliente (ver «Tarjeta de visita» más abajo). La ficha solo acepta fotos de fonotap.com o de Supabase.

## Mejoras de la auditoría (6 dic 2026)

**Orden de puesta en marcha:** primero aplicar la migración `supabase/migrations/20261206090000_fonotap_auditoria.sql`
en Supabase y después desplegar. El código funciona sin ella (sin límites, sin revisión de destinos), pero la necesita para todo lo nuevo.

- **Zona de envío.** Solo España peninsular, Baleares y Francia metropolitana (`ENVIO` en `lib/catalogo-datos.js`).
  El pedido pide país y código postal y rechaza Canarias (35, 38), Ceuta (51), Melilla (52) y DROM-COM (97, 98).
  Stripe no permite filtrar por código postal: si aun así se paga con una dirección fuera de zona, el webhook
  **reembolsa el pago completo**, deja el pedido en `refunded` / `canceled` (sin tarjetas) y avisa al cliente y a contact@fonotap.com.
- **Contacto.** `contacto.html` y `fr/contact.html` envían a `POST /api/contact`: email a `contact@fonotap.com`
  (responder = responder al cliente) y copia en `fonotap.contact_messages`. Campo trampa contra robots y 5 mensajes por hora e IP.
  No se envía nada al remitente, para que el formulario no sirva para mandar correos a terceros.
- **Límites por IP** (`lib/ratelimit.js`, tabla `fonotap.rate_hits`, solo hash de la IP): pago 10 cada 10 min, contacto 5/h, denuncias 10/h.
  `/api/checkout` exige además el mismo origen.
- **Destinos de `/t/`** (`lib/destinos-control.js`):
  - *Bloqueados*: acortadores (bit.ly…), hospedajes anónimos, otro `/t/`, y lo que el equipo añada a `fonotap.blocked_domains`. No se aceptan en el pedido ni en el espacio cliente, y `/t/` no redirige (451).
  - *De confianza* (Google, redes, reservas, pagos…): redirección directa.
  - *Nuevos*: se aceptan, pero la tarjeta queda `pending`: `/t/` muestra una página intermedia con el dominio de destino y el equipo recibe un email.
  - *Denunciar*: enlace en la ficha de visita y en la página intermedia (`/t/<código>?denunciar=1` → `POST /api/report`). Con 3 denuncias de IP distintas en 7 días la tarjeta pasa a `pending`.
  - Para el equipo, en el SQL editor de Supabase:
    ```sql
    select * from fonotap.cards_to_review;                       -- pendientes y denunciadas
    select fonotap.review_card('abcd2345', 'approved');          -- o 'blocked'
    insert into fonotap.blocked_domains (domain, reason) values ('ejemplo.com', 'phishing');
    ```
- **Webhook:** el pago se aplica también en los reintentos de Stripe (antes, si fallaba después de registrar el evento, el pedido se quedaba sin actualizar). Es seguro: cada estado solo avanza y el reembolso es idempotente.
- **Encabezados:** CSP, HSTS con subdominios, `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` (pago permitido a Stripe). Página `404.html` propia (bilingüe).
- **Variables nuevas en Vercel (opcionales):** `CONTACT_TO` (por defecto `contact@fonotap.com`) y `RATE_LIMIT_SALT` (cadena aleatoria para el hash de las IP).

## Conversión (6 dic 2026)

- **Plazos de envío:** «24 h» es siempre la salida. Cada vez que aparece va con la llegada (España: 2–5 días hábiles; Francia: unos 3).
  Una tarjeta sola a España no lleva número de seguimiento, y así se dice en el pedido, en «Seguir mi pedido» y en la política de envíos.
- **Seguir mi pedido:** el formulario que no hacía nada se sustituye por el acceso al espacio cliente (estado y número de seguimiento).
- **Botones:** «Pedir tarjeta» (menú, barra fija) va a `pedido.html`; «Quiero la mía» va a `pedido.html?pack=1&uso=resenas`.
- **Pedido:** si el producto llega en la URL (`?pack=`), el selector se contrae («Su tarjeta: … — Cambiar»).
- **Portada:** «4 pasos» y «3 ventajas» fusionados en 3 pasos; en móvil, comparativa con las alternativas plegadas y blog compacto; pie a dos columnas.
- **Analítica:** `js/analitica.js` carga Vercel Web Analytics (sin cookies) en todas las páginas y quita los parámetros de la URL
  (salvo `utm_*`) antes de enviar la visita. Hay que **activar Web Analytics** en el proyecto de Vercel.
  Eventos (solo planes Pro/Enterprise): `Continuar al pago`, `Pedido pagado`, `Mensaje de contacto`.
  En el plan Hobby, la conversión se ve comparando las visitas a `/pedido.html` y a `/pedido-confirmado.html`.

## Tarjeta de visita: ficha y datos del cliente (6 dic 2026)

**Orden de puesta en marcha:** aplicar `supabase/migrations/20261206120000_fonotap_fotos_visita.sql` en Supabase
(crea el bucket público `fonotap-fotos` y deja cambiar la foto desde el espacio cliente) y después desplegar.
Sin el bucket, los pedidos con foto fallan con «No hemos podido guardar la foto» (sin foto funcionan igual).

- **Datos:** el cliente los rellena en el pedido, en este orden: foto, nombre, apellido, puesto, empresa, email, móvil,
  teléfono fijo, ciudad y país; sección **Redes sociales** (LinkedIn, X, Instagram, Facebook, TikTok, YouTube); sección
  **Citas** (enlace para pedir cita: Calendly, Doctolib…). **Todo es opcional:** el cliente rellena lo que quiere mostrar
  y la ficha enseña solo eso (sin nombre, la empresa hace de título). El servidor exige al menos un dato (`missing_visita_data`). Se guardan con el pedido y pasan a
  la tarjeta cuando el pago se confirma (`fonotap.create_cards`); después el cliente los cambia en su espacio cliente.
  El servidor normaliza cada red (`SOCIAL` en `lib/destinations.js`: usuario o enlace, solo del dominio de esa red) y el enlace de citas,
  y calcula `name` = nombre + apellido (lo usan el panel y el chip).
- **Foto:** el navegador la recorta en cuadrado y la convierte a JPEG de 600 px (`js/pedido.js`, `js/cuenta.js`).
  `lib/fotos.js` comprueba que es un JPEG de menos de 400 kB y la sube a `fonotap-fotos/<uuid>.jpg` con la clave de servicio.
  La URL la pone siempre el servidor. «Contacto en el chip» no lleva foto (no tiene página).
  Las fotos de pedidos que no se llegan a pagar quedan en el bucket: se pueden borrar a mano.
- **Ficha `/t/<código>`** (`api/t.js`): banda roja con las ondas, foto o iniciales, nombre, puesto · empresa, accesos
  Llamar / WhatsApp / Email / Citas, datos de contacto (móvil, fijo, email, ubicación), «Redes sociales», «Citas» con el
  botón «Pedir cita» y botón fijo «Guardar contacto». Sin JavaScript (la CSP no permite scripts en
  línea): idioma con `?lang=es|fr` y contacto con `?vcf=1`. Claro y oscuro según el teléfono. Logo oficial en el pie.
- **vCard:** nombre y apellido separados, empresa, puesto, móvil y fijo, email, ciudad y país, las seis redes (también
  como perfil social), el enlace de citas y la foto incrustada. Líneas plegadas a 75 octetos.
- **Fichas anteriores** (solo `name` y `web`, u «otro enlace»): se siguen mostrando; al editarlas en el espacio cliente,
  el nombre se separa en nombre y apellido y la web o el otro enlace siguen editables.

## Fonotap Pro (diciembre 2026)

Suscripción opcional: hasta 5 tarjetas, 9,90 €/mes o 99 €/año; hasta 10, 18 €/mes o 180 €/año (`EXTRAS.pro_*` y `pro10_*` en `lib/catalogo-datos.js`). Migración `supabase/migrations/20261207090000_fonotap_pro.sql`, aplicada el 6/12/2026 en DOrkesta (solo el esquema `fonotap`).

- **Qué incluye:** estadísticas de lectura (día, hora, NFC o QR, tipo de teléfono, por tarjeta y por empleado), destino según la hora y mini-página del negocio en `fonotap.com/n/<dirección>` (`api/n.js`). Todo se gestiona en el espacio cliente (`#pro`, `#pagina` y la ficha de cada tarjeta). API: `api/pro.js`.
- **Primer mes gratis (30 días):** una vez por cuenta, para quien tiene alguna tarjeta de reseñas pagada. No pide tarjeta bancaria y al terminar no se cobra nada.
- **Grabado de las tarjetas, desde ahora:** el chip con `https://fonotap.com/t/<código>?n=1` y el QR con `https://fonotap.com/t/<código>?q=1`. Así las estadísticas separan NFC y QR; las tarjetas grabadas antes cuentan como «sin distinguir».
- **Lecturas:** `fonotap.scan_events`, sin IP ni cookies. Cada noche (pg_cron `fonotap-rollup-scans`, 04:40 UTC), las lecturas de más de 90 días pasan a un recuento diario (`scan_daily`), que se guarda 24 meses.
- **Stripe (hacer una vez, primero en modo de prueba):**
  1. Developers → Webhooks → el endpoint `https://fonotap.com/api/stripe-webhook`: añadir los eventos `customer.subscription.created`, `customer.subscription.updated` y `customer.subscription.deleted`. `checkout.session.completed` ya está.
  2. Settings → Billing → Customer portal: guardar la configuración (permitir cancelar, cambiar el medio de pago y ver facturas). Sin esto, «Gestionar la suscripción» da error.
  3. Probar con la tarjeta `4242 4242 4242 4242` desde `mi-cuenta.html#pro`.
- Para el equipo: `select * from fonotap.subscriptions;` y, para aprobar un destino programado pendiente, `update fonotap.card_schedules set review_status = 'approved' where card_id = (select id from fonotap.cards where code = '<código>');`.

## Fonotap Equipo (16 de diciembre de 2026)

Tarjetas de reseñas con el nombre de cada empleado (`equipo5`, `equipo10`), guía imprimible (`guia-equipo-resenas.html`) y, con Fonotap Pro, dos emails: aviso de tarjeta parada y resumen semanal. No consulta Google: cuenta lecturas, no reseñas.

- **Antes de fusionar:** aplicar `supabase/migrations/20261216020000_fonotap_equipo.sql` en DOrkesta. La web anterior funciona con ella. Sin ella, la web nueva no vende la cuota de 10, la prueba dura 90 días y no sale ningún email.
- **Variable nueva en Vercel (Production):** `CRON_SECRET`, una cadena aleatoria de 16 caracteres o más. Sin ella no se envía nada.
- **Envío:** `api/avisos-equipo.js`, tarea diaria de Vercel a las 6:00 UTC (`vercel.json` → `crons`). Los lunes sale el resumen (el martes solo lo que falló) y cada día los avisos. Unos 50 emails por día; con más clientes, subir `budgetMs` y `maxDuration`.
- **Aviso:** 7 días sin lecturas, una sola vez hasta que la tarjeta se use otra vez. En una tarjeta nueva se cuenta desde 5 días después de `orders.shipped_at`: **hay que rellenar esa fecha al enviar**, o la tarjeta no entra en los emails.
- **Sin ranking ni objetivos:** Google prohíbe desde abril de 2026 fijar al personal un número de reseñas y pedir que la reseña nombre a un empleado (https://support.google.com/contributionpolicy/answer/7400114). No añadir clasificaciones, concursos ni premios.
- **Cambio de cuota:** en el espacio cliente; al subir, Stripe cobra la diferencia en el momento. Probar en modo de prueba antes de publicar.
