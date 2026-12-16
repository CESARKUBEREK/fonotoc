// ÚNICA FUENTE de productos y precios de Fonotap.
//
// La leen:
//   - el servidor (lib/catalog.js), que calcula el importe de cada pago;
//   - el generador (scripts/build.mjs), que escribe js/catalogo.js para la página de pedido
//     y sustituye los precios en todas las páginas a partir de las plantillas de src/.
//
// Para cambiar un precio: editarlo aquí, ejecutar `npm run build` y subir los cambios.
// Importes en céntimos de euro, IVA y envío incluidos.

// Usos que admite cada producto.
const CLIENTES = ['resenas', 'wifi', 'whatsapp', 'reservas', 'redes', 'propinas'];
const PERSONALIZADAS = ['resenas', 'wifi', 'whatsapp', 'reservas', 'redes', 'propinas', 'visita'];

// cards: tarjetas que se configuran por unidad.
// compara: con qué se compara el pack para calcular el ahorro que se muestra en la web
//   (lista de [producto, unidades]).
export const PRODUCTOS = {
  '1':           { precio: 1990,  cards: 1, uses: CLIENTES, name: { es: 'Tarjeta NFC + QR', fr: 'Carte NFC + QR' } },
  '3':           { precio: 3490,  cards: 3, uses: CLIENTES, stand: true, compara: [['1', 3]], name: { es: 'Pack Negocio (3 tarjetas + soporte)', fr: 'Pack Commerce (3 cartes + support)' } },
  // Pack de 4 (15/12/2026): caja, mostrador, mesas y personal. Lleva un solo soporte.
  '4':           { precio: 4490,  cards: 4, uses: CLIENTES, stand: true, compara: [['1', 4]], name: { es: 'Pack de 4 tarjetas (con soporte)', fr: 'Pack de 4 cartes (avec support)' } },
  'visita':      { precio: 2490,  cards: 1, uses: ['visita'], variant: 'pagina', name: { es: 'Tarjeta de visita NFC (con página)', fr: 'Carte de visite NFC (avec page)' } },
  'visita-chip': { precio: 2490,  cards: 1, uses: ['visita'], variant: 'chip', name: { es: 'Tarjeta de visita NFC (contacto en el chip)', fr: 'Carte de visite NFC (contact dans la puce)' } },
  'citas':       { precio: 2490,  cards: 1, uses: ['citas'], name: { es: 'Tarjeta de citas', fr: 'Carte de rendez-vous' } },
  // Pack profesional: la 1.ª tarjeta es de visita (con página) y la 2.ª de citas.
  'pro2':        { precio: 3990,  cards: 2, uses: ['visita', 'citas'], cardUses: [['visita'], ['citas']], variant: 'pagina', compara: [['visita', 1], ['citas', 1]], name: { es: 'Pack profesional: tarjeta de visita + tarjeta de citas', fr: 'Lot professionnel : carte de visite + carte de rendez-vous' } },
  'perso1':      { precio: 3490,  cards: 1, uses: PERSONALIZADAS, custom: true, name: { es: 'Tarjeta personalizada', fr: 'Carte personnalisée' } },
  'perso3':      { precio: 7990,  cards: 3, uses: PERSONALIZADAS, custom: true, stand: true, compara: [['perso1', 3]], name: { es: 'Pack de 3 personalizadas', fr: 'Lot de 3 cartes personnalisées' } },
  // Fonotap Equipo: tarjetas de reseñas con el nombre de cada empleado impreso (campo «staff»),
  // cada una con su propio código, para ver cuántas lecturas consigue cada uno.
  'equipo5':     { precio: 5900,  cards: 5,  uses: ['resenas'], staff: true, compara: [['1', 5]], name: { es: 'Fonotap Equipo (5 tarjetas de reseñas con nombre)', fr: 'Fonotap Équipe (5 cartes d’avis avec prénom)' } },
  'equipo10':    { precio: 9900,  cards: 10, uses: ['resenas'], staff: true, compara: [['1', 10]], name: { es: 'Fonotap Equipo (10 tarjetas de reseñas con nombre)', fr: 'Fonotap Équipe (10 cartes d’avis avec prénom)' } },
  // Tarjeta de facturación: datos fiscales de la empresa, impresos y en su página con botones para copiar.
  // shared: los datos de la empresa se escriben una vez y valen para todas las tarjetas del lote.
  'factura1':    { precio: 2490,  cards: 1,  uses: ['factura'], name: { es: 'Tarjeta de facturación', fr: 'Carte de facturation' } },
  'factura5':    { precio: 5900,  cards: 5,  uses: ['factura'], shared: true, compara: [['factura1', 5]], name: { es: 'Tarjetas de facturación (5)', fr: 'Cartes de facturation (5)' } },
  'factura10':   { precio: 9900,  cards: 10, uses: ['factura'], shared: true, compara: [['factura1', 10]], name: { es: 'Tarjetas de facturación (10)', fr: 'Cartes de facturation (10)' } },
  'eventos10':   { precio: 5900,  cards: 1, uses: ['evento'], custom: true, lot: 10, name: { es: 'Tarjetas para eventos (lote de 10)', fr: 'Cartes pour événements (lot de 10)' } },
  'eventos25':   { precio: 11900, cards: 1, uses: ['evento'], custom: true, lot: 25, name: { es: 'Tarjetas para eventos (lote de 25)', fr: 'Cartes pour événements (lot de 25)' } },
  'eventos50':   { precio: 19900, cards: 1, uses: ['evento'], custom: true, lot: 50, name: { es: 'Tarjetas para eventos (lote de 50)', fr: 'Cartes pour événements (lot de 50)' } },
};

// Importes que no se venden en la tienda pero aparecen en la web.
export const EXTRAS = {
  // Tarjeta nueva cuando cambian datos grabados en el chip (Wi‑Fi, contacto en el chip).
  reposicion: 990,
  // Fonotap Pro, la cuota opcional (decisión del 16/12/2026): hasta 5 tarjetas y hasta 10 tarjetas.
  pro_mes: 990,
  pro_anio: 9900,
  pro10_mes: 1800,
  pro10_anio: 18000,
  // Productos EN PREPARACIÓN (no se venden): precios previstos, solo para sus páginas de aviso
  // (vuelvo-enseguida.html, lo-de-siempre.html y sus versiones francesas).
  vuelvo: 2490,
  siempre10: 6900,
  siempre25: 14900,
  siempre50: 26900,
  siempre_mes: 1490,
};

// Zonas de envío. El servidor rechaza el pago fuera de ellas.
export const ENVIO = {
  paises: ['ES', 'FR'],
  // Prefijos de código postal excluidos: Canarias (35, 38), Ceuta (51), Melilla (52);
  // Francia: solo metropolitana (fuera los DROM-COM, 97 y 98).
  excluidos: { ES: ['35', '38', '51', '52'], FR: ['97', '98'] },
};
