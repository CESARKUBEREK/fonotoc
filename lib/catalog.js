// Catálogo de Fonotap: la única fuente de precios del servidor.
// El navegador nunca decide el importe: solo envía el código del producto
// y los datos de configuración de cada tarjeta.

export const CURRENCY = 'eur';
export const MAX_QUANTITY = 10;
export const SHIPPING_COUNTRIES = ['ES', 'FR'];

// Usos que puede tener una tarjeta y los campos que pide cada uno.
// required: campos obligatorios; optional: campos aceptados.
export const USES = {
  resenas:  { required: ['google'], optional: ['format', 'notes'] },
  wifi:     { required: ['ssid', 'password'], optional: ['security', 'color', 'notes'] },
  whatsapp: { required: ['phone'], optional: ['message', 'color', 'notes'] },
  reservas: { required: ['url'], optional: ['color', 'notes'] },
  redes:    { required: ['url'], optional: ['network', 'color', 'notes'] },
  visita:   { required: ['name', 'phone'], optional: ['role', 'company', 'email', 'web', 'variant', 'color', 'notes'] },
  citas:    { required: ['name', 'specialty', 'url'], optional: ['color', 'notes'] },
  evento:   { required: ['event', 'date', 'url'], optional: ['notes'] },
  // Propinas: enlace de pago del camarero (Mercado Pago, PayPal.me, Revolut, Sumeria…).
  propinas: { required: ['url'], optional: ['name', 'color', 'notes'] },
};

// Productos. cards = tarjetas que se configuran por unidad;
// uses = usos permitidos para cada tarjeta.
const CUSTOMER_USES = ['resenas', 'wifi', 'whatsapp', 'reservas', 'redes', 'propinas'];
const CUSTOM_USES = ['resenas', 'wifi', 'whatsapp', 'reservas', 'redes', 'propinas', 'visita'];

export const PRODUCTS = {
  '1':           { price: 1990,  cards: 1, uses: CUSTOMER_USES, name: { es: 'Tarjeta NFC + QR', fr: 'Carte NFC + QR' } },
  '3':           { price: 3490,  cards: 3, uses: CUSTOMER_USES, stand: true, name: { es: 'Pack mostrador (3 tarjetas + soporte)', fr: 'Lot comptoir (3 cartes + support)' } },
  'visita':      { price: 2490,  cards: 1, uses: ['visita'], variant: 'pagina', name: { es: 'Tarjeta de visita NFC (con página)', fr: 'Carte de visite NFC (avec page)' } },
  'visita-chip': { price: 2490,  cards: 1, uses: ['visita'], variant: 'chip', name: { es: 'Tarjeta de visita NFC (contacto en el chip)', fr: 'Carte de visite NFC (contact dans la puce)' } },
  'citas':       { price: 2490,  cards: 1, uses: ['citas'], name: { es: 'Tarjeta de citas', fr: 'Carte de rendez-vous' } },
  // Pack profesional: la 1.ª tarjeta es de visita (con página) y la 2.ª de citas.
  'pro2':        { price: 3990,  cards: 2, uses: ['visita', 'citas'], cardUses: [['visita'], ['citas']], variant: 'pagina', name: { es: 'Pack profesional: tarjeta de visita + tarjeta de citas', fr: 'Lot professionnel : carte de visite + carte de rendez-vous' } },
  'perso1':      { price: 3490,  cards: 1, uses: CUSTOM_USES, custom: true, name: { es: 'Tarjeta personalizada', fr: 'Carte personnalisée' } },
  'perso3':      { price: 7990,  cards: 3, uses: CUSTOM_USES, custom: true, stand: true, name: { es: 'Pack de 3 personalizadas', fr: 'Lot de 3 cartes personnalisées' } },
  'eventos10':   { price: 5900,  cards: 1, uses: ['evento'], custom: true, lot: 10, name: { es: 'Tarjetas para eventos (lote de 10)', fr: 'Cartes pour événements (lot de 10)' } },
  'eventos25':   { price: 11900, cards: 1, uses: ['evento'], custom: true, lot: 25, name: { es: 'Tarjetas para eventos (lote de 25)', fr: 'Cartes pour événements (lot de 25)' } },
  'eventos50':   { price: 19900, cards: 1, uses: ['evento'], custom: true, lot: 50, name: { es: 'Tarjetas para eventos (lote de 50)', fr: 'Cartes pour événements (lot de 50)' } },
};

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
    return { use, data };
  });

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
  };
}
