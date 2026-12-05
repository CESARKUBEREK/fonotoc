// GET /api/account — pedidos y tarjetas del cliente con sesión abierta.
// POST /api/account {code, data} — cambia el destino de una de sus tarjetas.
import { currentEmail, sameOrigin, isJson, noStore } from '../lib/auth.js';
import { getAccount, updateCard } from '../lib/db.js';
import { cardData } from '../lib/catalog.js';
import { destinationFor } from '../lib/destinations.js';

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

      if (request.method === 'GET') {
        const account = await getAccount(email);
        account.cards = account.cards.map(present);
        return Response.json(account, { headers: noStore });
      }

      let body;
      try { body = await request.json(); } catch { body = null; }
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
      const saved = await updateCard(email, code, use, data);
      if (!saved) return Response.json({ error: 'not_found' }, { status: 404, headers: noStore });
      return Response.json(present({ ...saved, editable: true }), { headers: noStore });
    } catch (e) {
      console.error('account_failed', e.message);
      return Response.json({ error: 'unavailable' }, { status: 502, headers: noStore });
    }
  },
};
