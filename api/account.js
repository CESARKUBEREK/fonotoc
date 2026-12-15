// GET /api/account — pedidos y tarjetas del cliente con sesión abierta.
// POST /api/account {code, data} — cambia el destino de una de sus tarjetas.
//   En las de facturación, «all: true» lleva los datos de la empresa a las demás del mismo NIF o SIREN.
// GET /api/account?contactos=json|csv|vcf[&id=…] — contactos recibidos con «Enviar mis datos».
// POST /api/account {delete_exchange: id} — borra uno de esos contactos.
import { currentEmail, sameOrigin, isJson, noStore } from '../lib/auth.js';
import { getAccount, updateCard } from '../lib/db.js';
import { cardData } from '../lib/catalog.js';
import { destinationFor } from '../lib/destinations.js';
import { classifyDestination, hostOf } from '../lib/destinos-control.js';
import { blockedDomains } from '../lib/db.js';
import { sendTeamEmail } from '../lib/email.js';
import { parsePhoto, uploadPhoto } from '../lib/fotos.js';
import { listExchanges, deleteExchange } from '../lib/db.js';
import { shareCompany } from '../lib/facturacion.js';
import { exchangesCsv, exchangesVcf } from '../lib/intercambio.js';

const CARD_URL = 'https://fonotap.com/t/';

function present(card) {
  const dest = destinationFor(card.use, card.data);
  return { ...card, link: card.editable ? CARD_URL + card.code : null, destination: dest === 'page' ? CARD_URL + card.code : dest };
}

export default {
  async fetch(request) {
    if (request.method !== 'GET' && request.method !== 'POST') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } });
    }
    if (request.method === 'POST' && (!isJson(request) || !sameOrigin(request))) {
      return Response.json({ error: 'forbidden' }, { status: 403 });
    }
    try {
      const email = await currentEmail(request);
      if (!email) return Response.json({ error: 'no_session' }, { status: 401, headers: noStore });

      const url = new URL(request.url);
      const fmt = url.searchParams.get('contactos');
      if (request.method === 'GET' && fmt) {
        let list = (await listExchanges(email)) || [];
        const id = url.searchParams.get('id');
        if (id) list = list.filter((e) => e.id === id);
        const lang = url.searchParams.get('lang') === 'fr' ? 'fr' : 'es';
        const day = new Date().toISOString().slice(0, 10);
        if (fmt === 'csv') {
          return new Response(exchangesCsv(list, lang), { headers: { ...noStore, 'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="contactos-fonotap-${day}.csv"` } });
        }
        if (fmt === 'vcf') {
          if (!list.length) return Response.json({ error: 'not_found' }, { status: 404, headers: noStore });
          return new Response(exchangesVcf(list), { headers: { ...noStore, 'Content-Type': 'text/vcard; charset=utf-8',
            'Content-Disposition': `attachment; filename="${id ? 'contacto' : 'contactos'}-fonotap-${day}.vcf"` } });
        }
        return Response.json({ contacts: list }, { headers: noStore });
      }

      if (request.method === 'GET') {
        const account = await getAccount(email);
        account.cards = account.cards.map(present);
        return Response.json(account, { headers: noStore });
      }

      let body;
      try { body = await request.json(); } catch { body = null; }
      if (body && body.delete_exchange !== undefined) {
        const id = String(body.delete_exchange);
        if (!/^[0-9a-f-]{36}$/.test(id)) return Response.json({ error: 'invalid_id' }, { status: 400, headers: noStore });
        const ok = await deleteExchange(email, id);
        return Response.json({ ok: !!ok }, { status: ok ? 200 : 404, headers: noStore });
      }
      const code = String((body && body.code) || '');
      const use = String((body && body.use) || '');
      if (!/^[a-z2-9]{8}$/.test(code)) return Response.json({ error: 'invalid_card' }, { status: 400, headers: noStore });
      let data;
      try {
        data = cardData(use, body.data);
      } catch (e) {
        return Response.json({ error: e.code || 'invalid_data' }, { status: 400, headers: noStore });
      }
      if (use === 'visita') data.variant = 'pagina';
      const dest = destinationFor(use, data);
      if (!dest) return Response.json({ error: 'invalid_url' }, { status: 400, headers: noStore });
      // Destinos bloqueados: no se guardan. Dominios nuevos: se guardan «pendientes de revisión»
      // (la tarjeta muestra una página intermedia) y el equipo recibe un aviso.
      const extra = await blockedDomains();
      const review = classifyDestination(dest, extra);
      if (review === 'blocked' || (use === 'visita' && [data.other_url, data.booking_url, data.website].some((u) => u && classifyDestination(u, extra) === 'blocked'))) {
        return Response.json({ error: 'blocked_destination' }, { status: 400, headers: noStore });
      }
      // Foto de la ficha: sin «photo» se conserva la actual; null la quita; una data URL la cambia.
      if (use === 'visita' && body.photo === null) data.photo = null;
      else if (use === 'visita' && body.photo) {
        try {
          data.photo = await uploadPhoto(parsePhoto(body.photo));
        } catch (e) {
          return Response.json({ error: e.code || 'photo_upload_failed' }, { status: e.code === 'photo_upload_failed' ? 502 : 400, headers: noStore });
        }
      }
      // Facturación: qué otras tarjetas de la misma empresa hay que actualizar (se mira antes de guardar).
      let others = [];
      if (use === 'factura' && body.all === true) {
        const cards = (await getAccount(email)).cards;
        const before = cards.find((c) => c.code === code);
        const same = before && before.data && before.data.tax_id;
        others = same ? cards.filter((c) => c.use === 'factura' && c.code !== code && c.editable && c.data && c.data.tax_id === same) : [];
      }
      const saved = await updateCard(email, code, use, data, review);
      if (!saved) return Response.json({ error: 'not_found' }, { status: 404, headers: noStore });
      const updated = [];
      for (const c of others) {
        if (await updateCard(email, c.code, use, shareCompany(data, c.data), review)) updated.push(c.code);
      }
      if (saved.review_status === 'pending' && use !== 'factura') {
        try {
          await sendTeamEmail(`[Revisar destino] Tarjeta ${code} → ${hostOf(dest) || dest}`, [
            ['Tarjeta', code], ['Uso', use], ['Nuevo destino', dest], ['Cliente', email],
            ['Qué hacer', `Comprobar el destino y, en el SQL editor de Supabase: select fonotap.review_card('${code}', 'approved'); (o 'blocked')`],
          ]);
        } catch (e) {
          console.error('review_email_failed', e.message);
        }
      }
      return Response.json({ ...present({ ...saved, editable: true }), ...(others.length ? { others: { expected: others.length, updated } } : {}) }, { headers: noStore });
    } catch (e) {
      console.error('account_failed', e.message);
      return Response.json({ error: 'unavailable' }, { status: 502, headers: noStore });
    }
  },
};
