// Pruebas de los cambios de conversión (6/12/2026): textos de envío, botones al pedido,
// «Seguir mi pedido» y analítica sin cookies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const ROOT = new URL('..', import.meta.url).pathname;
const pages = (dir = ROOT, out = []) => {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (['src', 'node_modules', '.git', 'tests', 'scripts', 'supabase', '.vercel'].includes(n)) continue;
    if (statSync(p).isDirectory()) pages(p, out); else if (n.endsWith('.html')) out.push(p.slice(ROOT.length));
  }
  return out;
};
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

test('envío: «24 h» siempre como salida; no se promete entrega en 24 h', () => {
  for (const p of pages()) {
    const html = read(p);
    assert.doesNotMatch(html, /[Ee]nviad[ao]s? en 24 h/, p);
    assert.doesNotMatch(html, /Testée et expédiée sous 24 h/, p);
  }
  assert.match(read('index.html'), /llegan? en 2–5 días/);
  assert.match(read('fr/index.html'), /livrées? en 3 jours/);
});

test('«Seguir mi pedido» lleva al espacio cliente y explica qué envíos no llevan seguimiento', () => {
  for (const [p, account] of [['seguir-mi-pedido.html', 'mi-cuenta.html'], ['fr/suivre-ma-commande.html', 'mon-compte.html']]) {
    const html = read(p);
    assert.doesNotMatch(html, /id="track"|llegará pronto|arrive bientôt/, p);
    assert.match(html, new RegExp(`class="ft-btn ft-btn-primary" href="${account}"`), p);
    assert.match(html, /sin número de seguimiento|sans suivi/, p);
  }
});

test('botones: «Pedir tarjeta» del menú y «Quiero la mía» van al pedido', () => {
  for (const p of pages()) {
    const html = read(p);
    assert.doesNotMatch(html, /href="(\.\.\/)?precios\.html">Pedir tarjeta/, p);
    assert.doesNotMatch(html, /href="tarifs\.html">Commander/, p);
  }
  assert.match(read('tarjetas-resenas-google.html'), /href="pedido\.html\?pack=1&amp;uso=resenas">Quiero la mía/);
  assert.match(read('fr/cartes-avis-google.html'), /href="commande\.html\?pack=1&amp;uso=resenas">Je commande la mienne/);
});

test('pedido: el selector de producto se puede contraer', () => {
  for (const p of ['pedido.html', 'fr/commande.html']) {
    const html = read(p);
    assert.match(html, /data-chosen hidden/, p);
    assert.match(html, /<div data-picker>/, p);
  }
});

test('analítica: en todas las páginas, sin cookies y sin parámetros de la dirección', () => {
  for (const p of pages()) assert.match(read(p), /js\/analitica\.js\?v=[0-9a-f]+" defer/, p);
  const calls = [];
  const appended = [];
  const scriptElements = [];
  const createElement = (tag) => {
    const el = { 
      dataset: {}, 
      defer: false, 
      src: '', 
      onerror: null,
      addEventListener: () => {}
    };
    if (tag === 'script') scriptElements.push(el);
    return el;
  };
  const ctx = { 
    URL, 
    location: { hostname: 'fonotap.com' }, 
    document: { 
      createElement,
      head: { 
        append: (s) => appended.push(s),
        appendChild: (s) => appended.push(s),
        querySelector: () => null
      } 
    },
    console: { log: () => {} }
  };
  ctx.window = ctx;
  vm.runInNewContext(read('js/analitica.js'), ctx);
  
  // Check that beforeSend was registered
  const [, beforeSend] = (ctx.vaq || []).find(([kind]) => kind === 'beforeSend') || [null, null];
  assert.ok(beforeSend, 'beforeSend debe estar registrado');
  
  // Test beforeSend functionality
  const out = beforeSend({ url: 'https://fonotap.com/pedido-confirmado.html?session_id=cs_live_123&utm_source=ig#x' });
  assert.equal(out.url, 'https://fonotap.com/pedido-confirmado.html?utm_source=ig');
  assert.equal(beforeSend({ url: 'https://fonotap.com/mi-cuenta.html?acceso=secreto' }).url, 'https://fonotap.com/mi-cuenta.html');
  
  // Check that the script was added
  assert.ok(scriptElements.length > 0, 'El script de analytics debe haberse agregado');
  assert.match(scriptElements[0].src, /\/_vercel\/insights\/script\.js|vercel-scripts\.com/, 'El script debe apuntar a Vercel Analytics');
  
  // Test fonotapEvent
  ctx.fonotapEvent('Continuar al pago', { producto: '3', idioma: 'es' });
  const ev = ctx.vaq.at(-1);
  assert.equal(ev[0], 'event');
  assert.equal(ev[1].name, 'Continuar al pago');
  
  // Check no cookies or localStorage
  assert.doesNotMatch(read('js/analitica.js'), /document\.cookie|localStorage/);
});
