// Tarjeta de visita (6/12/2026): datos del pedido, foto, ficha /t/ y vCard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardData, buildOrder } from '../lib/catalog.js';
import { vcard, linkedinUrl, instagramHandle, personName } from '../lib/destinations.js';
import { parsePhoto } from '../lib/fotos.js';
import checkout from '../api/checkout.js';
import account from '../api/account.js';
import t from '../api/t.js';

process.env.SUPABASE_URL = 'https://xgbmpziocflgsszzgyeb.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
process.env.STRIPE_SECRET_KEY = 'sk_test_x';

function mockFetch(routes) {
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    for (const [match, reply] of routes) if (String(url).includes(match)) {
      if (reply.raw) return new Response(reply.raw, { status: 200, headers: { 'content-type': reply.type } });
      return new Response(JSON.stringify(reply.body ?? null), { status: reply.status || 200 });
    }
    return new Response('{}', { status: 404 });
  };
  return calls;
}

// JPEG mínimo válido para las comprobaciones (firma FF D8 FF … FF D9).
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7), Buffer.from([0xff, 0xd9])]);
const JPEG_URL = 'data:image/jpeg;base64,' + JPEG.toString('base64');
const ANA = { first_name: 'Ana', last_name: 'Pérez', phone: '+34 600 11 22 33', email: 'ana@estudio.es', company: 'Estudio Norte',
  role: 'Directora', linkedin: 'ana-perez', instagram: '@estudio.norte', other_label: 'Portfolio', other_url: 'estudio.es' };
const ZONE = { country: 'ES', postalCode: '28001' };

test('visita: LinkedIn, Instagram y otro enlace se normalizan', () => {
  const d = cardData('visita', ANA);
  assert.equal(d.name, 'Ana Pérez');
  assert.equal(d.linkedin, 'https://www.linkedin.com/in/ana-perez');
  assert.equal(d.instagram, 'estudio.norte');
  assert.equal(d.other_url, 'https://estudio.es/');
  assert.throws(() => cardData('visita', { ...ANA, linkedin: 'https://evil.example/in/ana' }), /invalid_linkedin/);
  assert.throws(() => cardData('visita', { ...ANA, instagram: 'no vale!' }), /invalid_instagram/);
  assert.throws(() => cardData('visita', { ...ANA, other_url: 'javascript:alert(1)' }), /invalid_url/);
  assert.throws(() => cardData('visita', { ...ANA, email: 'no-es-email' }), /invalid_email/);
  assert.equal(cardData('visita', { ...ANA, other_url: '' }).other_label, undefined);
  assert.equal(instagramHandle('https://www.instagram.com/estudio.norte/?hl=es'), 'estudio.norte');
  assert.equal(linkedinUrl('https://es.linkedin.com/in/ana'), 'https://es.linkedin.com/in/ana');
  assert.deepEqual(personName({ name: 'María José García' }), { first: 'María', last: 'José García', full: 'María José García' });
});

test('visita: el navegador no puede elegir la URL de la foto', () => {
  const o = buildOrder({ ...ZONE, product: 'visita', quantity: 1, cards: [{ use: 'visita', data: { ...ANA, photo: 'https://evil.example/x.jpg' } }] });
  assert.equal(o.cards[0].data.photo, undefined);
});

test('foto: solo JPEG de verdad y de menos de 400 kB', () => {
  assert.equal(parsePhoto(JPEG_URL).length, JPEG.length);
  assert.throws(() => parsePhoto('data:image/png;base64,iVBORw0KGgo='), /invalid_photo/);
  assert.throws(() => parsePhoto('data:image/jpeg;base64,' + Buffer.from('<svg onload=alert(1)>'.repeat(10)).toString('base64')), /invalid_photo/);
  assert.throws(() => parsePhoto('data:image/jpeg;base64,' + 'A'.repeat(600000)), /photo_too_large/);
});

test('checkout: sube la foto y la guarda con los datos de la tarjeta', async () => {
  const calls = mockFetch([
    ['/storage/v1/object/fonotap-fotos/', { body: { Key: 'ok' } }],
    ['/rpc/fonotap_create_order', { body: [{ id: 'uuid-9', number: 'FT-1009' }] }],
    ['/checkout/sessions', { body: { id: 'cs_test_v', client_secret: 'cs_secret_v' } }],
    ['/rpc/fonotap_set_session', { body: null }],
  ]);
  const res = await checkout.fetch(new Request('https://fonotap.test/api/checkout', { method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://fonotap.test' },
    body: JSON.stringify({ ...ZONE, product: 'visita', quantity: 1, cards: [{ use: 'visita', data: ANA, photo: JPEG_URL }] }) }));
  assert.equal(res.status, 200);
  const up = calls.find((c) => c.url.includes('/storage/v1/object/fonotap-fotos/'));
  assert.equal(up.opts.headers['Content-Type'], 'image/jpeg');
  assert.match(up.url, /fonotap-fotos\/[0-9a-f-]{36}\.jpg$/);
  const card = JSON.parse(calls.find((c) => c.url.endsWith('/rpc/fonotap_create_order')).opts.body).p.cards[0];
  assert.match(card.data.photo, /^https:\/\/xgbmpziocflgsszzgyeb\.supabase\.co\/storage\/v1\/object\/public\/fonotap-fotos\/[0-9a-f-]{36}\.jpg$/);
  assert.equal(card.data.name, 'Ana Pérez');
});

test('checkout: una foto que no es JPEG se rechaza antes de tocar la base', async () => {
  const calls = mockFetch([]);
  const res = await checkout.fetch(new Request('https://fonotap.test/api/checkout', { method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://fonotap.test' },
    body: JSON.stringify({ ...ZONE, product: 'visita', quantity: 1, cards: [{ use: 'visita', data: ANA, photo: 'data:text/html;base64,PGI+' }] }) }));
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, 'invalid_photo');
  assert.ok(!calls.some((c) => c.url.includes('create_order') || c.url.includes('storage')));
});

test('cuenta: sin «photo» conserva la foto; null la quita; una data URL la cambia', async () => {
  const cookie = { cookie: 'ft_session=' + 's'.repeat(43) };
  const post = (body) => new Request('https://fonotap.test/api/account', { method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://fonotap.test', ...cookie }, body: JSON.stringify(body) });
  const sent = async (body) => {
    const calls = mockFetch([
      ['/rpc/fonotap_session_email', { body: 'ana@example.com' }],
      ['/storage/v1/object/fonotap-fotos/', { body: { Key: 'ok' } }],
      ['/rpc/fonotap_card_update', { body: { code: 'abcd2345', use: 'visita', data: {} } }],
    ]);
    assert.equal((await account.fetch(post(body))).status, 200);
    return JSON.parse(calls.find((c) => c.url.includes('card_update')).opts.body).p_data;
  };
  const base = { code: 'abcd2345', use: 'visita', data: ANA };
  assert.ok(!('photo' in await sent(base)));
  assert.equal((await sent({ ...base, photo: null })).photo, null);
  assert.match((await sent({ ...base, photo: JPEG_URL })).photo, /fonotap-fotos\/[0-9a-f-]{36}\.jpg$/);
});

test('/t/: la ficha nueva muestra todos los datos, sin scripts, con el logo y los dos idiomas', async () => {
  const data = { ...cardData('visita', ANA), variant: 'pagina', photo: 'https://xgbmpziocflgsszzgyeb.supabase.co/storage/v1/object/public/fonotap-fotos/a.jpg' };
  mockFetch([['/rpc/fonotap_card_public', { body: { use: 'visita', data, active: true, lang: 'es' } }]]);
  const html = await (await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345'))).text();
  for (const s of ['Ana Pérez', 'Directora', 'Estudio Norte', 'tel:+34600112233', 'mailto:ana@estudio.es', 'https://wa.me/34600112233',
    'https://www.linkedin.com/in/ana-perez', 'https://www.instagram.com/estudio.norte', '@estudio.norte', 'Portfolio', 'https://estudio.es/',
    '/t/abcd2345?vcf=1', 'Guardar contacto', '/t/abcd2345?lang=fr', 'Denunciar esta tarjeta', 'fonotap-fotos/a.jpg']) {
    assert.ok(html.includes(s), s);
  }
  assert.doesNotMatch(html, /<script/);
  assert.match(html, /M378\.59 -0\.55 A62 62/); // la onda grande del logo
  const fr = await (await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345&lang=fr'))).text();
  assert.match(fr, /Enregistrer le contact/);
});

test('/t/: el vCard lleva nombre separado, redes, otro enlace y la foto', async () => {
  const data = { ...cardData('visita', ANA), variant: 'pagina', photo: 'https://xgbmpziocflgsszzgyeb.supabase.co/storage/v1/object/public/fonotap-fotos/a.jpg' };
  mockFetch([
    ['/rpc/fonotap_card_public', { body: { use: 'visita', data, active: true, lang: 'es' } }],
    ['fonotap-fotos/a.jpg', { raw: JPEG, type: 'image/jpeg' }],
  ]);
  const res = await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345&vcf=1'));
  assert.equal(res.headers.get('content-disposition'), 'attachment; filename="Ana-Perez.vcf"');
  const v = await res.text();
  assert.match(v, /\r\nN:Pérez;Ana;;;\r\n/);
  assert.match(v, /\r\nORG:Estudio Norte\r\n/);
  assert.match(v, /X-SOCIALPROFILE;TYPE=linkedin:https:\/\/www\.linkedin\.com\/in\/ana-perez/);
  assert.match(v, /item3\.X-ABLabel:Portfolio/);
  assert.match(v, /PHOTO;ENCODING=b;TYPE=JPEG:/);
  assert.ok(v.split('\r\n').every((l) => Buffer.byteLength(l) <= 75), 'líneas plegadas a 75 octetos');
  assert.equal(v.replace(/\r\n /g, '').match(/PHOTO;ENCODING=b;TYPE=JPEG:(\S+)/)[1], JPEG.toString('base64'));
});

test('/t/: las fichas antiguas (name y web) se siguen viendo', async () => {
  mockFetch([['/rpc/fonotap_card_public', { body: { use: 'visita', data: { name: 'Juan Gómez', phone: '+34 611', web: 'https://juan.es', variant: 'pagina' }, active: true, lang: 'es' } }]]);
  const html = await (await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345'))).text();
  assert.match(html, /Juan Gómez/);
  assert.match(html, /https:\/\/juan\.es\//);
  assert.match(vcard({ name: 'Juan Gómez' }), /N:Gómez;Juan;;;/);
});

test('visita: orden nuevo con móvil y fijo, ciudad y país, seis redes y enlace de citas', async () => {
  const d = cardData('visita', { first_name: 'Ana', last_name: 'Pérez', phone: '+34 600 11 22 33', phone2: '+34 910 00 00 00', city: 'Madrid', country: 'España',
    linkedin: 'linkedin.com/in/ana-perez', x: 'https://twitter.com/ana_p', instagram: '@estudio.norte', facebook: 'estudionorte',
    tiktok: 'https://www.tiktok.com/@ana.p', youtube: '@AnaPerez', booking_url: 'calendly.com/ana/30min' });
  assert.equal(d.x, 'ana_p');
  assert.equal(d.facebook, 'https://www.facebook.com/estudionorte');
  assert.equal(d.tiktok, 'ana.p');
  assert.equal(d.youtube, 'https://www.youtube.com/@AnaPerez');
  assert.equal(d.booking_url, 'https://calendly.com/ana/30min');
  for (const [k, v] of [['x', 'https://evil.example/ana'], ['facebook', 'https://evil.example/fb'], ['youtube', 'https://evil.example/@a'], ['tiktok', 'no vale'], ['booking_url', 'javascript:alert(1)']]) {
    assert.throws(() => cardData('visita', { first_name: 'A', last_name: 'B', phone: '1', [k]: v }), new RegExp('invalid_' + k));
  }

  mockFetch([['/rpc/fonotap_card_public', { body: { use: 'visita', data: { ...d, variant: 'pagina' }, active: true, lang: 'es' } }]]);
  const html = await (await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345'))).text();
  const order = ['Móvil', 'Teléfono', 'Madrid, España', 'Redes sociales', 'linkedin.com/in/ana-perez', 'https://x.com/ana_p', 'instagram.com/estudio.norte',
    'facebook.com/estudionorte', 'tiktok.com/@ana.p', 'youtube.com/@AnaPerez', '<h2>Citas</h2>', 'Pedir cita', 'calendly.com'];
  let last = -1;
  for (const s of order) { const i = html.indexOf(s, last + 1); assert.ok(i > last, s); last = i; }
  assert.match(html, /tel:\+34910000000/);

  const v = vcard(d);
  assert.match(v, /TEL;TYPE=WORK,VOICE:\+34 910 00 00 00/);
  assert.match(v, /ADR;TYPE=WORK:;;;Madrid;;;España/);
  assert.match(v, /X-SOCIALPROFILE;TYPE=twitter:https:\/\/x\.com\/ana_p/);
  assert.match(v, /X-SOCIALPROFILE;TYPE=youtube:/);
  assert.match(v, /item7\.URL:https:\/\/calendly\.com\/ana\/30min\r\nitem7\.X-ABLabel:Citas/);
});

test('visita: todo es opcional, pero la tarjeta no puede quedar vacía', () => {
  assert.throws(() => cardData('visita', {}), /missing_visita_data/);
  assert.throws(() => cardData('visita', { color: 'negro', notes: 'x', variant: 'pagina' }), /missing_visita_data/);
  assert.deepEqual(cardData('visita', { instagram: '@cafe.sol' }), { instagram: 'cafe.sol' });
  assert.equal(cardData('visita', { first_name: 'Ana' }).name, 'Ana');
});

test('/t/: la ficha solo muestra lo que el cliente rellenó', async () => {
  mockFetch([['/rpc/fonotap_card_public', { body: { use: 'visita', data: { company: 'Café Sol', instagram: 'cafe.sol', variant: 'pagina' }, active: true, lang: 'es' } }]]);
  const html = await (await t.fetch(new Request('https://fonotap.test/api/t?code=abcd2345'))).text();
  assert.match(html, /<h1>Café Sol<\/h1>/);
  assert.match(html, /<span aria-hidden="true">C<\/span>/);
  assert.match(html, /Redes sociales/);
  for (const absent of ['Llamar', 'WhatsApp', 'Móvil', 'Ubicación', 'Citas', 'class="role"', 'mailto:', 'tel:']) assert.ok(!html.includes(absent), absent);
  const v = vcard({ company: 'Café Sol' });
  assert.match(v, /FN:Café Sol\r\nN:;;;;\r\nORG:Café Sol/);
});
