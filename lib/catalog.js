// Catálogo de Fonotap: validación de pedidos y cálculo del importe en el servidor.
import { PRODUCTOS, ENVIO } from './catalogo-datos.js';
import { safeUrl, SOCIAL } from './destinations.js';
import { normalizeInvoice } from './facturacion.js';

// El navegador nunca decide el importe: solo envía el código del producto
// y los datos de configuración de cada tarjeta.

export const CURRENCY = 'eur';
export const MAX_QUANTITY = 10;
export const SHIPPING_COUNTRIES = ENVIO.paises;

// Usos que puede tener una tarjeta y los campos que pide cada uno.
// required: campos obligatorios; optional: campos aceptados.
export const USES = {
  // staff: nombre del empleado impreso en la tarjeta (solo en el kit por empleado).
  resenas:  { required: ['google'], optional: ['format', 'staff', 'notes'] },
  wifi:     { required: ['ssid', 'password'], optional: ['security', 'color', 'notes'] },
  whatsapp: { required: ['phone'], optional: ['message', 'color', 'notes'] },
  reservas: { required: ['url'], optional: ['color', 'notes'] },
  redes:    { required: ['url'], optional: ['network', 'color', 'notes'] },
  // Tarjeta de visita: lo que muestra la ficha /t/<código> y lo que lleva el vCard.
  // «name» (nombre + apellido) lo calcula el servidor; la foto la sube /api/checkout o /api/account.
  // Orden del formulario: foto, nombre, apellido, puesto, empresa, email, móvil, teléfono fijo, web, dirección,
  // código postal, ciudad, país;
  // redes sociales; citas. other_label/other_url: fichas anteriores (ya no se piden, se conservan).
  // Todo es opcional: el cliente rellena lo que quiere mostrar (al menos un dato).
  visita:   { required: [],
              optional: ['first_name', 'last_name', 'phone', 'role', 'company', 'email', 'phone2', 'website', 'address', 'postal_code', 'city', 'country', 'linkedin', 'x', 'instagram', 'facebook', 'tiktok', 'youtube',
                         'booking_url', 'other_label', 'other_url', 'exchange', 'variant', 'color', 'notes'] },
  citas:    { required: ['name', 'specialty', 'url'], optional: ['color', 'notes'] },
  evento:   { required: ['event', 'date', 'url'], optional: ['notes'] },
  // Facturación: tax_id es el SIREN (Francia) o el NIF (España). employee y reference son de cada tarjeta.
  // off: 'si' desactiva la tarjeta desde el espacio cliente.
  factura:  { required: ['tax_country', 'company', 'tax_id', 'address', 'postal_code', 'city'], optional: ['siret', 'vat', 'einvoice', 'email', 'employee', 'reference', 'off', 'notes'] },
  // Propinas: enlace de pago del camarero (Mercado Pago, PayPal.me, Revolut, Sumeria…).
  propinas: { required: ['url'], optional: ['name', 'color', 'notes'] },
};

// Productos y precios: lib/catalogo-datos.js (única fuente, también para la web).
export const PRODUCTS = Object.fromEntries(Object.entries(PRODUCTOS).map(([code, p]) => [code, { ...p, price: p.precio }]));

const COLORS = ['negro', 'blanco'];
const FORMATS = ['horizontal', 'vertical'];
const MAX_FIELD = 300;

function clean(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, MAX_FIELD);
}

/**
 * Valida los datos de una tarjeta para un uso. Devuelve solo los campos conocidos,
 * limpios, o lanza un Error con .code. La usan el pedido y el espacio cliente.
 */
export function cardData(use, raw) {
  const fail = (code) => { const e = new Error(code); e.code = code; throw e; };
  const spec = USES[use];
  if (!spec) fail('invalid_use');
  const data = {};
  for (const field of [...spec.required, ...spec.optional]) {
    const v = clean(raw && raw[field]);
    if (v) data[field] = v;
  }
  for (const field of spec.required) if (!data[field]) fail('missing_' + field);
  if (data.color && !COLORS.includes(data.color)) fail('invalid_color');
  if (data.format && !FORMATS.includes(data.format)) fail('invalid_format');
  if (use === 'factura') return normalizeInvoice(data);
  if (use === 'visita') {
    // exchange: 'no' desactiva el intercambio de contacto en la ficha (por defecto está activado).
    if (data.exchange && data.exchange !== 'no') delete data.exchange;
    const shown = Object.keys(data).filter((k) => !['variant', 'color', 'notes', 'exchange'].includes(k));
    if (!shown.length) fail('missing_visita_data');
    const name = [data.first_name, data.last_name].filter(Boolean).join(' ');
    if (name) data.name = name.slice(0, MAX_FIELD);
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) fail('invalid_email');
    for (const [kind, s] of Object.entries(SOCIAL)) if (data[kind]) data[kind] = s.store(data[kind]) || fail('invalid_' + kind);
    if (data.booking_url) data.booking_url = safeUrl(data.booking_url) || fail('invalid_booking_url');
    if (data.website) data.website = safeUrl(data.website) || fail('invalid_website');
    if (data.other_url) data.other_url = safeUrl(data.other_url) || fail('invalid_url');
    if (data.other_label && !data.other_url) delete data.other_label;
  }
  return data;
}

/**
 * Valida un pedido enviado por el navegador y devuelve el pedido normalizado
 * con el importe calculado en el servidor, o lanza un Error con .code.
 */
export function buildOrder(input) {
  const fail = (code) => { const e = new Error(code); e.code = code; throw e; };
  if (!input || typeof input !== 'object') fail('invalid_body');

  const lang = input.lang === 'fr' ? 'fr' : 'es';
  const product = PRODUCTS[input.product];
  if (!product) fail('unknown_product');

  const quantity = Number.parseInt(input.quantity, 10);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) fail('invalid_quantity');

  if (!Array.isArray(input.cards) || input.cards.length !== product.cards) fail('invalid_cards');

  const cards = input.cards.map((raw, i) => {
    if (!raw || typeof raw !== 'object') fail('invalid_cards');
    const use = String(raw.use || '');
    const allowed = product.cardUses ? product.cardUses[i] : product.uses;
    if (!allowed.includes(use)) fail('invalid_use');
    const data = cardData(use, raw.data);
    if (use === 'visita' && product.variant) data.variant = product.variant;
    if (product.staff && !data.staff) fail('missing_staff');
    if (!product.staff) delete data.staff;
    delete data.off; // solo se cambia desde el espacio cliente
    return { use, data };
  });

  const shipping = shippingZone(input.country, input.postalCode);
  if (!shipping.ok) fail(shipping.error);

  const email = clean(input.email).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('invalid_email');

  return {
    lang,
    productCode: input.product,
    productName: product.name[lang],
    unitAmount: product.price,
    quantity,
    amountTotal: product.price * quantity,
    currency: CURRENCY,
    custom: Boolean(product.custom),
    cards,
    email: email || null,
    business: clean(input.business) || null,
    country: shipping.country,
    postalCode: shipping.postalCode,
  };
}

/**
 * Comprueba que el envío va a una zona servida (España peninsular y Baleares, Francia metropolitana).
 * Devuelve { ok: true, country, postalCode } o { ok: false, error }.
 * La usan el pedido (antes de pagar) y el webhook (con la dirección que recogió Stripe).
 */
export function shippingZone(country, postalCode) {
  const c = String(country || '').trim().toUpperCase();
  const cp = String(postalCode || '').replace(/\s+/g, '');
  if (!ENVIO.paises.includes(c)) return { ok: false, error: 'shipping_country' };
  if (!/^\d{5}$/.test(cp)) return { ok: false, error: 'invalid_postal_code' };
  if ((ENVIO.excluidos[c] || []).some((prefix) => cp.startsWith(prefix))) return { ok: false, error: 'shipping_zone' };
  return { ok: true, country: c, postalCode: cp };
}
