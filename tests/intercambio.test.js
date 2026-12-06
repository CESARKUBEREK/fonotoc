// Intercambio de contacto en la tarjeta de visita (7/12/2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseExchange, recipient, exchangeEmail } from '../lib/intercambio.js';
import { cardData } from '../lib/catalog.js';
import t, { exchangeForm, handleExchange } from '../api/t.js';

process.env.SUPABASE_URL = 'https://xgbmpziocflgsszzgyeb.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';

const OK = { first_name: 'Luis', last_name: 'García', email: 'luis@taller.es', phone: '+34 611 22 33 44', company: 'Taller Sur', role: 'Gerente', message: 'Hola\r\nhablamos', consent: 'si', lang: 'es' };
const ANA = { first_name: 'Ana', last_name: 'Pérez', email: 'ana@estudio.es', company: 'Estudio Norte' };

function post(fields, origin = 'https://fonotap.com') {
  return new Request('https://fonotap.com/api/t?code=abcd2345', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...(origin ? { origin } : {}) },
    body: new URLSearchParams(fields).toString(),
  });
}

function deps(card, over = {}) {
  const log = { created: [], sent: [], marked: [] };
  return {
    log,
    deps: {
      allow: async () => true, ipHash: async () => 'h',
      createExchange: async (code, data) => { log.created.push({ code, data }); return card; },
      sendEmail: async (m) => { log.sent.push(m); },
      markExchangeEmailed: async (id) => { log.marked.push(id); },
      ...over,
    },
  };
}

test('parseExchange: limpia y valida', () => {
  const { data, error } = parseExchange(OK);
  assert.equal(error, undefined);
  assert.equal(data.message, 'Hola\nhablamos');
  assert.equal(data.phone, '+34 611 22 33 44');
  assert.equal(parseExchange({ ...OK, consent: '' }).error, 'consent');
  assert.equal(parseExchange({ ...OK, first_name: '', last_name: '' }).error, 'name');
  assert.equal(parseExchange({ ...OK, email: 'no-es-email', phone: '12' }).error, 'contact');
  assert.equal(parseExchange({ ...OK, email: '' }).error, undefined, 'basta el teléfono');
  assert.equal(parseExchange({ ...OK, phone: '' }).error, undefined, 'basta el email');
  assert.equal(parseExchange({ ...OK, website: 'http://spam' }).error, 'bot');
  assert.equal(parseExchange({ ...OK, first_name: 'x'.repeat(500) }).data.first_name.length, 80);
});

test('recipient: email de la ficha; si no, el de la cuenta', () => {
  assert.equal(recipient({ card_email: 'ana@estudio.es', account_email: 'compras@empresa.es' }), 'ana@estudio.es');
  assert.equal(recipient({ card_email: '', account_email: 'compras@empresa.es' }), 'compras@empresa.es');
  assert.equal(recipient({ card_email: 'mal', account_email: 'compras@empresa.es' }), 'compras@empresa.es');
});

test('exchangeEmail: asunto, respuesta directa y vCard adjunto', () => {
  const m = exchangeEmail('fr', parseExchange(OK).data);
  assert.match(m.subject, /Luis García vous a laissé ses coordonnées/);
  assert.equal(m.replyTo, 'luis@taller.es');
  assert.equal(m.attachments[0].filename, 'Luis-Garcia.vcf');
  const vcf = Buffer.from(m.attachments[0].content, 'base64').toString('utf8');
  assert.match(vcf, /FN:Luis García/);
  assert.match(vcf, /TEL;TYPE=CELL:\+34 611 22 33 44/);
  assert.match(vcf, /EMAIL;TYPE=INTERNET:luis@taller.es/);
  assert.match(vcf, /ORG:Taller Sur/);
  const html = exchangeEmail('es', { ...parseExchange(OK).data, company: '<b>x</b>' }).html;
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
});

test('formulario: autocompletado del teléfono y consentimiento obligatorio', () => {
  const html = exchangeForm('es', 'abcd2345', ANA);
  for (const ac of ['given-name', 'family-name', 'email', 'tel', 'organization', 'organization-title']) {
    assert.match(html, new RegExp(`autocomplete="${ac}"`), ac);
  }
  assert.match(html, /action="\/t\/abcd2345"/);
  assert.match(html, /name="consent" value="si" required/);
  assert.match(html, /Enviar sus datos a Ana/);
  assert.match(html, /name="website" type="text" tabindex="-1"/);
  assert.match(exchangeForm('fr', 'abcd2345', ANA), /Envoyer vos coordonnées à Ana/);
});

test('ficha: muestra el intercambio salvo si el dueño lo desactivó', async () => {
  const card = (data) => { globalThis.fetch = async () => new Response(JSON.stringify({ use: 'visita', data: { ...data, variant: 'pagina' }, active: true, lang: 'es' })); };
  card(ANA);
  let html = await (await t.fetch(new Request('https://fonotap.com/api/t?code=abcd2345'))).text();
  assert.match(html, /id="intercambio"/);
  assert.match(html, /href="#intercambio"/);
  card({ ...ANA, exchange: 'no' });
  html = await (await t.fetch(new Request('https://fonotap.com/api/t?code=abcd2345'))).text();
  assert.doesNotMatch(html, /intercambio/);
});

test('envío: guarda, avisa al dueño por email y confirma', async () => {
  const { log, deps: d } = deps({ id: 'x1', lang: 'fr', card_email: 'ana@estudio.es', account_email: 'c@e.es', first_name: 'Ana' });
  const res = await handleExchange(post(OK), 'abcd2345', d);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Datos enviados/);
  assert.match(html, /Ana ha recibido sus datos/);
  assert.match(html, /\/t\/abcd2345\?vcf=1/);
  assert.equal(log.created[0].code, 'abcd2345');
  assert.equal(log.created[0].data.email, 'luis@taller.es');
  assert.equal(log.sent[0].to, 'ana@estudio.es');
  assert.match(log.sent[0].subject, /vous a laissé/, 'en el idioma del dueño');
  assert.deepEqual(log.marked, ['x1']);
});

test('envío: errores', async () => {
  let r = await handleExchange(post(OK, null), 'abcd2345', deps({}).deps);
  assert.equal(r.status, 403, 'otro origen');
  r = await handleExchange(post({ ...OK, consent: '' }), 'abcd2345', deps({}).deps);
  assert.equal(r.status, 422);
  assert.match(await r.text(), /Falta su consentimiento/);
  const { log, deps: d } = deps({});
  r = await handleExchange(post({ ...OK, website: 'x' }), 'abcd2345', d);
  assert.equal(r.status, 400);
  assert.equal(log.created.length, 0, 'el robot no guarda nada');
  r = await handleExchange(post(OK), 'abcd2345', deps(null).deps);
  assert.equal(r.status, 404, 'tarjeta sin intercambio');
  r = await handleExchange(post(OK), 'abcd2345', deps({ error: 'limit' }).deps);
  assert.equal(r.status, 429);
  r = await handleExchange(post(OK), 'abcd2345', deps({}, { allow: async () => false }).deps);
  assert.equal(r.status, 429);
});

test('envío: si el email falla, los datos quedan guardados y se confirma igual', async () => {
  const { log, deps: d } = deps({ id: 'x2', lang: 'es', account_email: 'c@e.es' }, { sendEmail: async () => { throw new Error('resend 500'); } });
  const res = await handleExchange(post(OK), 'abcd2345', d);
  assert.equal(res.status, 200);
  assert.equal(log.created.length, 1);
  assert.deepEqual(log.marked, []);
});

test('espacio cliente: exchange solo admite «no»', () => {
  assert.equal(cardData('visita', { ...ANA, exchange: 'no' }).exchange, 'no');
  assert.equal(cardData('visita', { ...ANA, exchange: 'si' }).exchange, undefined);
  assert.throws(() => cardData('visita', { exchange: 'no' }), /missing_visita_data/);
});
