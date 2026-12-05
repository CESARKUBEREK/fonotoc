# Fonotap — sitio web (borrador)

Sitio estático (HTML + CSS) de Fonotap: tarjetas NFC + QR configuradas y listas en 24 h.

- Despliegue: Vercel, sin comando de build (Framework Preset: Other).
- El código fuente del generador está en `build/build.py` en el workspace de Claude; las páginas se editan directamente aquí.

## Caché

- `css/` e `img/` se guardan en caché 1 hora (`vercel.json`).
- La hoja de estilos y los logos se cargan con `?v=AAAAMMDD`. Al cambiar `css/site.css` o un logo, actualizar ese número en todas las páginas para que los navegadores bajen la versión nueva.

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
(solo actúa si esos dominios están añadidos al proyecto en Vercel). Las tarjetas de las imágenes `img/tarjetas/*`
y `og-cover*` todavía muestran «fonotoc.com» impreso: hay que regenerarlas con el dominio nuevo.

## Espacio cliente y enlaces de las tarjetas (diciembre 2026)

- **Cada tarjeta tiene un código** de 8 caracteres (tabla `fonotap.cards`), creado automáticamente cuando el pedido pasa a pagado. **El chip y el QR deben grabarse con `https://fonotap.com/t/<código>`**, no con el destino final: así el cliente puede cambiar el destino sin cambiar la tarjeta. Excepciones: Wi‑Fi y visita «contacto en el chip», que se graban con los datos directamente.
- `/t/<código>` (reescrito a `api/t.js`) redirige con un 302 sin caché al destino actual, muestra la ficha de la tarjeta de visita (con `?vcf=1` descarga el contacto) y cuenta las lecturas.
- **Acceso:** `mi-cuenta.html` / `fr/mon-compte.html`. El cliente escribe su email y recibe un enlace de un solo uso (20 min) si tiene pedidos pagados; la respuesta es la misma si no los tiene. El enlace se canjea con un POST (los antivirus de correo no lo gastan) y abre una sesión de 30 días en la cookie `ft_session` (HttpOnly, Secure, SameSite=Lax). En la base solo se guardan hashes SHA‑256. Máximo 5 enlaces por email y hora.
- **API:** `POST /api/auth/request`, `POST /api/auth/verify`, `POST /api/auth/logout`, `GET/POST /api/account`. Los POST exigen JSON y el mismo origen.
- **Variables nuevas en Vercel:** `RESEND_API_KEY` (cuenta en resend.com con el dominio fonotap.com verificado: registros SPF/DKIM en el DNS) y, opcional, `EMAIL_FROM` (por defecto `Fonotap <contact@fonotap.com>`).
- Migración: `supabase/migrations/20261205150000_fonotap_espacio_cliente.sql`.
- **Foto de la ficha de visita:** solo en las tarjetas de visita personalizadas. El cliente la envía por email con el logo; el equipo la sube (Supabase Storage o fonotap.com) y pone la URL en `cards.data.photo`. La ficha solo acepta fotos de esos dominios y el cliente no la pierde al editar sus datos.
