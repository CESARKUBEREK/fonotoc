// Tarjeta de facturación (15/12/2026): identificadores, pedido, página y espacio cliente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildOrder, cardData } from '../lib/catalog.js';
import { isSiren, isSiret, isNif, frVatKey, invoiceRows, shareCompany } from '../lib/facturacion.js';
import t from '../api/t.js';
import account from '../api/account.js';

process.env.SUPABASE_URL = 'https://xgbmpziocflgsszzgyeb.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';

// 732829320 es el SIREN de ejemplo habitual de la documentación francesa.
const FR = { tax_country: 'FR', company: 'Atelier <Exemple>', tax_id: '732 829 320', address: '12 rue de l’Exemple', postal_code: '31000', city: 'Toulouse' };
const ES = { tax_country: 'ES', company: 'Estudio Ejemplo', tax_id: 'b-12345674', address: 'Calle del Ejemplo, 12', postal_code: '46001', city: 'Valencia' };
const ZONE = { country: 'FR', postalCode: '31000', lang: 'fr' };

test('identificadores: SIREN, SIRET y NIF con su dígito de control', () => {
  assert.ok(isSiren('732829320')); assert.ok(!isSiren('732829321')); assert.ok(!isSiren('000000000'));
  assert.ok(isSiret('73282932000074')); assert.ok(!isSiret('73282932000075'));
  assert.equal(frVatKey('732829320'), '44');
  for (const ok of ['12345678Z', 'X1234567L', 'B12345674', 'A58818501', 'Q2826000H']) assert.ok(isNif(ok), ok);
  for (const no of ['12345678A', 'X1234567A', 'B12345678', '1234', 'Q28260008']) assert.ok(!isNif(no), no);
});

test('datos: se limpian y se rechaza lo que no cuadra', () => {
  const d = cardData('factura', { ...FR, tax_id: '732 829 320 00074', vat: 'fr 44 732829320', einvoice: '0225:732829320_COMPTA' });
  assert.equal(d.tax_id, '732829320'); assert.equal(d.siret, '73282932000074');
  assert.equal(d.vat, 'FR44732829320'); assert.equal(d.einvoice, '732829320_COMPTA');
  assert.equal(cardData('factura', ES).tax_id, 'B12345674');
  assert.equal(cardData('factura', { ...ES, vat: 'ESB12345674', siret: '73282932000074' }).siret, undefined);
  const bad = (x, code) => assert.throws(() => cardData('factura', x), new RegExp(code));
  bad({ ...FR, tax_id: '732829321' }, 'invalid_tax_id');
  bad({ ...FR, vat: 'FR45732829320' }, 'invalid_vat');
  bad({ ...FR, siret: '35600000000048' }, 'invalid_siret');
  bad({ ...FR, einvoice: 'compta@exemple.fr' }, 'invalid_einvoice');
  bad({ ...FR, postal_code: '3100' }, 'invalid_company_postal');
  bad({ ...FR, tax_country: 'DE' }, 'invalid_tax_country');
  bad({ ...FR, company: '' }, 'missing_company');
});

test('pedido: lote de 5 con el precio del catálogo; «off» no se puede enviar en el pedido', () => {
  const cards = ['Claire', 'Marc', 'Inès', 'Paul', 'Léa'].map((employee) => ({ use: 'factura', data: { ...FR, employee, off: 'si' } }));
  const o = buildOrder({ ...ZONE, product: 'factura5', quantity: 1, cards });
  assert.equal(o.amountTotal, 5900);
  assert.deepEqual(o.cards.map((c) => c.data.employee), ['Claire', 'Marc', 'Inès', 'Paul', 'Léa']);
  assert.equal(o.cards[0].data.off, undefined);
  assert.throws(() => buildOrder({ ...ZONE, product: 'factura1', quantity: 1, cards: [{ use: 'resenas', data: { google: 'x' } }] }), /invalid_use/);
});

test('filas: se ve con espacios y se copia sin ellos', () => {
  const rows = invoiceRows('fr', cardData('factura', { ...FR, siret: '73282932000074' }));
  assert.deepEqual(rows[1], ['SIREN', '732 829 320', '732829320']);
  assert.deepEqual(rows[2], ['SIRET', '732 829 320 00074', '73282932000074']);
  assert.equal(rows[3][2], '12 rue de l’Exemple, 31000 Toulouse, France');
});

function mock(routes) {
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), body: opts.body ? JSON.parse(opts.body) : null });
    for (const [match, reply] of routes) if (String(url).includes(match)) return new Response(JSON.stringify(typeof reply === 'function' ? reply(JSON.parse(opts.body || '{}')) : reply), { status: 200 });
    return new Response('{}', { status: 404 });
  };
  return calls;
}
const open = (card, q = '') => { mock([['fonotap_card_public', { use: 'factura', active: true, lang: 'fr', review_status: 'approved', ...card }]]); return t.fetch(new Request(`https://fonotap.com/api/t?code=abcdefgh${q}`)); };

test('página: enseña los datos escapados, en los dos idiomas, y una denuncia no la apaga', async () => {
  const data = cardData('factura', FR);
  const r = await open({ data });
  const html = await r.text();
  assert.equal(r.status, 200);
  assert.match(html, /Atelier &lt;Exemple&gt;/); assert.doesNotMatch(html, /Atelier <Exemple>/);
  assert.match(html, /data-copy="732829320"/); assert.match(html, /js\/copiar\.js\?v=\d+/); assert.match(html, /noindex/);
  assert.match(await (await open({ data }, '&lang=es')).text(), /Factura a nombre de/);
  assert.equal((await open({ data, review_status: 'pending' })).status, 200);
  assert.equal((await open({ data, review_status: 'blocked' })).status, 451);
});

test('página: una tarjeta desactivada por la empresa no enseña los datos', async () => {
  const r = await open({ data: { ...cardData('factura', FR), off: 'si' } });
  assert.equal(r.status, 410);
  assert.doesNotMatch(await r.text(), /732829320/);
});

test('espacio cliente: «all» lleva los datos de la empresa a las demás tarjetas y respeta a cada empleado', async () => {
  const base = cardData('factura', FR);
  const card = (code, extra, use = 'factura') => ({ code, use, editable: true, data: { ...base, ...extra } });
  const saved = {};
  const calls = mock([
    ['fonotap_session_email', 'a@b.fr'], ['fonotap_blocked_domains', []],
    ['fonotap_account', { cards: [card('aaaaaaaa', { employee: 'Claire' }), card('bbbbbbbb', { employee: 'Marc', off: 'si' }), card('cccccccc', { tax_id: '552100554' }), card('dddddddd', {}, 'visita')] }],
    ['fonotap_card_update', (b) => { saved[b.p_code] = b.p_data; return { code: b.p_code, use: b.p_use, data: b.p_data, review_status: 'approved' }; }],
  ]);
  const r = await account.fetch(new Request('https://fonotap.com/api/account', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://fonotap.com', Host: 'fonotap.com', Cookie: 'ft_session=' + 's'.repeat(43) },
    body: JSON.stringify({ code: 'aaaaaaaa', use: 'factura', all: true, data: { ...base, employee: 'Claire', city: 'Blagnac' } }) }));
  const j = await r.json();
  assert.equal(r.status, 200, JSON.stringify(j) + calls.map((c) => c.url).join());
  assert.deepEqual(j.others, { expected: 1, updated: ['bbbbbbbb'] });
  assert.deepEqual(Object.keys(saved), ['aaaaaaaa', 'bbbbbbbb']);
  assert.equal(saved.bbbbbbbb.city, 'Blagnac'); assert.equal(saved.bbbbbbbb.employee, 'Marc'); assert.equal(saved.bbbbbbbb.off, 'si');
});

test('web: las páginas venden la tarjeta y aclaran que no emite facturas', () => {
  for (const [p, re] of [['tarjeta-de-facturacion.html', /\/pedido\.html\?pack=factura5/], ['fr/carte-de-facturation.html', /\/fr\/commande\.html\?pack=factura5/]]) {
    const html = readFileSync(new URL('../' + p, import.meta.url), 'utf8');
    assert.match(html, re, p); assert.match(html, /"@type": "Product"/, p); assert.doesNotMatch(html, /data-contact|#aviso/, p);
  }
  assert.equal(shareCompany({ company: 'A', employee: 'X' }, { employee: 'Y' }).employee, 'Y');
});
