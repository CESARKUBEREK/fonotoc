// Tarjeta de facturación: datos fiscales de la empresa para quien hace la factura.
// Fonotap no emite, recibe ni transmite facturas: solo enseña los datos para copiarlos.
// La usan lib/catalog.js (validación del pedido y del espacio cliente) y api/t.js (la página).

const compact = (v) => String(v || '').replace(/[\s.\-  ]/g, '').toUpperCase();

/** Control de Luhn (SIREN y SIRET). */
export function luhn(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let n = Number(digits[digits.length - 1 - i]);
    if (i % 2) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
}

export const isSiren = (v) => /^\d{9}$/.test(v) && !/^0+$/.test(v) && luhn(v);
// Los establecimientos de La Poste (SIREN 356000000) no siguen el control de Luhn en el SIRET.
export const isSiret = (v) => /^\d{14}$/.test(v) && isSiren(v.slice(0, 9)) && (luhn(v) || v.startsWith('356000000'));

/** Clave numérica del número de IVA francés a partir del SIREN. */
export const frVatKey = (siren) => String((12 + 3 * (Number(siren) % 97)) % 97).padStart(2, '0');

/** NIF español: DNI, NIE, K/L/M y entidades (antiguo CIF). */
export function isNif(v) {
  const LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE';
  if (/^\d{8}[A-Z]$/.test(v)) return LETTERS[Number(v.slice(0, 8)) % 23] === v[8];
  if (/^[XYZ]\d{7}[A-Z]$/.test(v)) return LETTERS[Number('XYZ'.indexOf(v[0]) + v.slice(1, 8)) % 23] === v[8];
  if (/^[KLM]\d{7}[A-Z]$/.test(v)) return LETTERS[Number(v.slice(1, 8)) % 23] === v[8];
  if (!/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(v)) return false;
  let sum = 0;
  for (let i = 1; i <= 7; i++) {
    let n = Number(v[i]);
    if (i % 2) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  const control = (10 - (sum % 10)) % 10;
  const last = v[8];
  if ('PQRSNW'.includes(v[0])) return last === 'JABCDEFGHI'[control];
  if ('ABEH'.includes(v[0])) return last === String(control);
  return last === String(control) || last === 'JABCDEFGHI'[control];
}

/**
 * Limpia y comprueba los datos (ya sin caracteres de control). Lanza un Error con .code.
 * Francia: SIREN (o SIRET, del que se saca el SIREN). España: NIF.
 */
export function normalizeInvoice(d) {
  const fail = (code) => { const e = new Error(code); e.code = code; throw e; };
  const out = { ...d };
  if (out.tax_country !== 'FR' && out.tax_country !== 'ES') fail('invalid_tax_country');
  out.tax_id = compact(out.tax_id);
  if (out.vat) out.vat = compact(out.vat);
  if (out.siret) out.siret = compact(out.siret);
  if (out.tax_country === 'FR') {
    if (/^\d{14}$/.test(out.tax_id)) {
      if (out.siret && out.siret !== out.tax_id) fail('invalid_siret');
      out.siret = out.tax_id;
      out.tax_id = out.tax_id.slice(0, 9);
    }
    if (!isSiren(out.tax_id)) fail('invalid_tax_id');
    if (out.siret && (!isSiret(out.siret) || !out.siret.startsWith(out.tax_id))) fail('invalid_siret');
    if (out.vat) {
      const m = out.vat.match(/^FR([0-9A-HJ-NP-Z]{2})(\d{9})$/);
      if (!m || m[2] !== out.tax_id || (/^\d\d$/.test(m[1]) && m[1] !== frVatKey(out.tax_id))) fail('invalid_vat');
    }
    if (out.einvoice) {
      // Dirección de facturación electrónica: empieza por el SIREN y puede llevar SIRET o sufijo.
      const e = out.einvoice.replace(/\s+/g, '').replace(/^0225:/, '');
      if (!e.startsWith(out.tax_id) || !/^\d{9}(?:[_@][A-Za-z0-9_@.+\-/]{1,100})?$/.test(e)) fail('invalid_einvoice');
      out.einvoice = e;
    }
  } else {
    out.tax_id = out.tax_id.replace(/^ES(?=.{9}$)/, '');
    if (!isNif(out.tax_id)) fail('invalid_tax_id');
    if (out.vat && out.vat !== 'ES' + out.tax_id) fail('invalid_vat');
    delete out.siret;
    delete out.einvoice;
  }
  if (!/^\d{5}$/.test(String(out.postal_code).replace(/\s/g, ''))) fail('invalid_company_postal');
  out.postal_code = String(out.postal_code).replace(/\s/g, '');
  if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) fail('invalid_email');
  if (out.off && out.off !== 'si') delete out.off;
  return out;
}

// Datos comunes a todas las tarjetas de la empresa; el resto es de cada empleado.
export const COMPANY_FIELDS = ['tax_country', 'company', 'tax_id', 'siret', 'vat', 'einvoice', 'address', 'postal_code', 'city', 'email'];

/** Datos de la empresa de «from» con el empleado, la referencia y el estado de «to». */
export function shareCompany(from, to = {}) {
  const out = {};
  for (const k of COMPANY_FIELDS) if (from[k]) out[k] = from[k];
  for (const k of ['employee', 'reference', 'notes', 'off']) if (to[k]) out[k] = to[k];
  return out;
}

const L = {
  es: { company: 'Razón social', siren: 'SIREN', siret: 'SIRET', nif: 'NIF', vat: 'NIF-IVA intracomunitario', einvoice: 'Dirección de facturación electrónica', address: 'Domicilio fiscal',
    email: 'Email para facturas', reference: 'Referencia para la factura', employee: 'Empleado', FR: 'Francia', ES: 'España' },
  fr: { company: 'Raison sociale', siren: 'SIREN', siret: 'SIRET', nif: 'NIF (Espagne)', vat: 'N° de TVA intracommunautaire', einvoice: 'Adresse de facturation électronique', address: 'Adresse de facturation',
    email: 'E-mail pour les factures', reference: 'Référence à indiquer', employee: 'Salarié', FR: 'France', ES: 'Espagne' },
};

/** Filas de la página: [etiqueta, lo que se ve, lo que se copia]. */
export function invoiceRows(lang, d) {
  const t = L[lang === 'fr' ? 'fr' : 'es'];
  const fr = d.tax_country === 'FR';
  const group = (v) => v.replace(/(\d{3})(?=\d)/g, '$1 ');
  const address = [d.address, [d.postal_code, d.city].filter(Boolean).join(' '), t[d.tax_country]].filter(Boolean).join(', ');
  return [
    [t.company, d.company, d.company],
    fr ? [t.siren, group(d.tax_id), d.tax_id] : [t.nif, d.tax_id, d.tax_id],
    d.siret && [t.siret, `${group(d.siret.slice(0, 9))} ${d.siret.slice(9)}`, d.siret],
    d.vat && [t.vat, d.vat, d.vat],
    d.einvoice && [t.einvoice, d.einvoice, d.einvoice],
    [t.address, address, address],
    d.email && [t.email, d.email, d.email],
    d.reference && [t.reference, d.reference, d.reference],
    d.employee && [t.employee, d.employee, d.employee],
  ].filter(Boolean);
}
