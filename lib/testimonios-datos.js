// Testimonios de clientes REALES de Fonotap. Única fuente para la sección de testimonios.
//
// Reglas (no negociables):
//   - Solo clientes reales que hayan usado la tarjeta y firmado la autorización de testimonio
//     (modelo en el proyecto: «Autorización de testimonio – comercios piloto»).
//   - Las cifras salen de capturas de la ficha de Google tomadas por nosotros: «antes» el día
//     de la entrega de la tarjeta y «después» pasado el plazo. No se redondean ni se adornan.
//   - Nunca se inventan, se mezclan ni se «mejoran» testimonios. Inventarlos es una práctica
//     comercial engañosa (Francia: art. L121-4 C. consom.; España: Ley 3/1991 y directiva Ómnibus).
//   - Si un cliente retira su autorización: poner publicado: false (o borrar la entrada) y
//     borrar sus capturas de img/testimonios/.
//
// La sección solo aparece en la web cuando hay al menos MIN_TESTIMONIOS publicados.
// Hasta entonces la marca {{testimonios:es}} / {{testimonios:fr}} no escribe nada.
//
// Para añadir uno:
//   1. Guardar las dos capturas en img/testimonios/ (webp o png, ~800 px de ancho, sin datos
//      personales de terceros: tapar nombres y fotos de los autores de las reseñas).
//   2. Copiar el ejemplo de abajo en TESTIMONIOS y rellenarlo.
//   3. npm run generar && npm test
//
// Ejemplo (NO es un cliente real; no copiar sus datos):
// {
//   id: 'lumiere-toulouse',
//   publicado: true,
//   autorizacion: '2027-01-15',            // fecha de la autorización firmada (AAAA-MM-DD)
//   persona: 'Nombre Apellido',            // quien da el testimonio
//   cargo: { es: 'propietaria', fr: 'gérante' },
//   negocio: 'Nombre del negocio',
//   ciudad: 'Toulouse',
//   sector: { es: 'Peluquería', fr: 'Salon de coiffure' },
//   tarjeta: { es: 'Pack mostrador', fr: 'Lot comptoir' },
//   piloto: true,                          // true si la recibió gratis en el piloto (se indica en la web)
//   resenas: { antes: 18, despues: 41, dias: 30 },
//   fechas: { antes: '2027-01-02', despues: '2027-02-01' },
//   capturas: { antes: 'img/testimonios/lumiere-antes.webp', despues: 'img/testimonios/lumiere-despues.webp' },
//   cita: { es: 'Texto literal del cliente.', fr: 'Texte exact du client.' },
// }

export const MIN_TESTIMONIOS = 3;
export const MAX_TESTIMONIOS = 5;

export const TESTIMONIOS = [];
