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

1. **Supabase**: crear el proyecto `fonotap` (región `eu-west-3`, París) y ejecutar
   `supabase/migrations/20261205100000_pedidos.sql`.
2. **Variables en Vercel** (Settings → Environment Variables; primero con claves de prueba):
   `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`,
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
3. **Stripe → Developers → Webhooks**: endpoint `https://<dominio>/api/stripe-webhook` con los eventos
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `checkout.session.async_payment_failed` y `checkout.session.expired`. Su «signing secret» es `STRIPE_WEBHOOK_SECRET`.
4. **Stripe → Settings → Payment methods**: activar Apple Pay, Google Pay y PayPal, y registrar el dominio
   en «Payment method domains» (necesario para Apple Pay).
5. **Aviso de cada pedido**: Stripe → Settings → Email notifications → «Successful payments».
6. Probar con la tarjeta `4242 4242 4242 4242` (cualquier fecha futura y CVC) y comprobar el pedido en la
   tabla `orders` (`status = paid`).

Estados del pedido: `status` (pago) y `fulfillment_status` (`in_production`, o `awaiting_design` para
personalizadas y eventos; después `shipped`). `purge_chip_data()` borra claves Wi‑Fi y contactos del chip
30 días después del envío (programarla con pg_cron).
