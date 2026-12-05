// Página de pedido de Fonotap: elegir, configurar y pagar sin salir del sitio.
// El importe final lo calcula siempre el servidor (/api/checkout).
(() => {
  const root = document.getElementById('pedido');
  if (!root) return;
  const lang = document.documentElement.lang === 'fr' ? 'fr' : 'es';

  const T = {
    es: {
      uses: { resenas: 'Reseñas Google', wifi: 'Wi‑Fi', whatsapp: 'WhatsApp', reservas: 'Reservas', redes: 'Redes sociales', propinas: 'Propinas', visita: 'Tarjeta de visita', citas: 'Citas', evento: 'Evento' },
      card: 'Tarjeta', use: 'Uso de la tarjeta', color: 'Color', colors: { negro: 'Negro', blanco: 'Blanco' },
      fields: {
        google: ['Enlace de su ficha de Google', 'Si no lo tiene, escriba el nombre del negocio y la ciudad: lo buscamos nosotros.'],
        format: ['Formato'], formats: { horizontal: 'Horizontal', vertical: 'Vertical (para el mostrador)' },
        ssid: ['Nombre de la red Wi‑Fi'], password: ['Contraseña del Wi‑Fi'], security: ['Seguridad'],
        securities: { WPA: 'WPA/WPA2 (la más habitual)', WPA3: 'WPA3', nopass: 'Sin contraseña' },
        phone: ['Teléfono', 'Con prefijo, por ejemplo +34 600 000 000.'], message: ['Mensaje inicial (opcional)', 'Por ejemplo: «Hola, quiero reservar…»'],
        url: ['Enlace'], network: ['Red'], networks: { Instagram: 'Instagram', TikTok: 'TikTok', Facebook: 'Facebook', Otra: 'Otra' },
        name: ['Nombre y apellidos'], role: ['Cargo (opcional)'], company: ['Empresa (opcional)'], email: ['Email (opcional)'], web: ['Web (opcional)'],
        specialty: ['Especialidad', 'Por ejemplo: Odontóloga · Madrid'], event: ['Nombre del evento'], date: ['Fecha del evento'],
        notes: ['Notas para nosotros (opcional)'],
      },
      urlFor: { reservas: 'Enlace de su página de reservas', redes: 'Usuario o enlace del perfil', citas: 'Enlace de su página de citas', evento: 'Enlace que abrirá la tarjeta (álbum, programa, ubicación…)', propinas: 'Enlace de pago del camarero (PayPal.me, Revolut, Sumeria, Mercado Pago…)' },
      nameFor: { propinas: 'Nombre del camarero (opcional, para reconocer la tarjeta)' },
      each: 'c/u', shippingIncl: 'Envío incluido', total: 'Total', qty: 'Cantidad', pay: 'Continuar al pago', paying: 'Preparando el pago…',
      edit: 'Modificar el pedido', customNote: 'Después del pago le enviaremos por email la prueba del diseño. Para el logo, responda a ese email con un SVG, PDF o PNG de buena calidad.',
      errors: { generic: 'No hemos podido preparar el pago. Inténtelo de nuevo o escríbanos a contact@fonotap.com.', missing: 'Revise los campos marcados.', config: 'El pago todavía no está activado en esta web.' },
    },
    fr: {
      uses: { resenas: 'Avis Google', wifi: 'Wi‑Fi', whatsapp: 'WhatsApp', reservas: 'Réservations', redes: 'Réseaux sociaux', propinas: 'Pourboires', visita: 'Carte de visite', citas: 'Rendez-vous', evento: 'Événement' },
      card: 'Carte', use: 'Usage de la carte', color: 'Couleur', colors: { negro: 'Noir', blanco: 'Blanc' },
      fields: {
        google: ['Lien de votre fiche Google', 'Si vous ne l’avez pas, indiquez le nom de l’établissement et la ville : nous le trouvons pour vous.'],
        format: ['Format'], formats: { horizontal: 'Horizontale', vertical: 'Verticale (pour le comptoir)' },
        ssid: ['Nom du réseau Wi‑Fi'], password: ['Mot de passe du Wi‑Fi'], security: ['Sécurité'],
        securities: { WPA: 'WPA/WPA2 (la plus courante)', WPA3: 'WPA3', nopass: 'Sans mot de passe' },
        phone: ['Téléphone', 'Avec l’indicatif, par exemple +33 6 00 00 00 00.'], message: ['Premier message (facultatif)', 'Par exemple : « Bonjour, je voudrais réserver… »'],
        url: ['Lien'], network: ['Réseau'], networks: { Instagram: 'Instagram', TikTok: 'TikTok', Facebook: 'Facebook', Otra: 'Autre' },
        name: ['Prénom et nom'], role: ['Fonction (facultatif)'], company: ['Entreprise (facultatif)'], email: ['E-mail (facultatif)'], web: ['Site web (facultatif)'],
        specialty: ['Spécialité', 'Par exemple : Psychologue · Lyon'], event: ['Nom de l’événement'], date: ['Date de l’événement'],
        notes: ['Notes pour nous (facultatif)'],
      },
      urlFor: { reservas: 'Lien de votre page de réservation', redes: 'Nom du compte ou lien du profil', citas: 'Lien de votre page de prise de rendez-vous', evento: 'Lien ouvert par la carte (album, programme, plan d’accès…)', propinas: 'Lien de paiement du serveur (Sumeria, PayPal.me, Revolut…)' },
      nameFor: { propinas: 'Prénom du serveur (facultatif, pour reconnaître la carte)' },
      each: 'l’unité', shippingIncl: 'Livraison incluse', total: 'Total', qty: 'Quantité', pay: 'Passer au paiement', paying: 'Préparation du paiement…',
      edit: 'Modifier la commande', customNote: 'Après le paiement, nous vous enverrons la maquette par e-mail. Pour le logo, répondez à cet e-mail avec un SVG, PDF ou PNG de bonne qualité.',
      errors: { generic: 'Nous n’avons pas pu préparer le paiement. Réessayez ou écrivez-nous à contact@fonotap.com.', missing: 'Vérifiez les champs signalés.', config: 'Le paiement n’est pas encore activé sur ce site.' },
    },
  }[lang];

  // Debe coincidir con lib/catalog.js (el servidor vuelve a validar todo).
  const CUSTOMER = ['resenas', 'wifi', 'whatsapp', 'reservas', 'redes', 'propinas'];
  const CUSTOM = ['resenas', 'wifi', 'whatsapp', 'reservas', 'redes', 'propinas', 'visita'];
  const P = {
    '1': { price: 1990, cards: 1, uses: CUSTOMER }, '3': { price: 3490, cards: 3, uses: CUSTOMER },
    'visita': { price: 2490, cards: 1, uses: ['visita'] }, 'visita-chip': { price: 2490, cards: 1, uses: ['visita'] },
    'citas': { price: 2490, cards: 1, uses: ['citas'] }, 'pro2': { price: 3990, cards: 2, uses: ['visita', 'citas'], cardUses: [['visita'], ['citas']] }, 'perso1': { price: 3490, cards: 1, uses: CUSTOM, custom: true },
    'perso3': { price: 7990, cards: 3, uses: CUSTOM, custom: true }, 'eventos10': { price: 5900, cards: 1, uses: ['evento'], custom: true },
    'eventos25': { price: 11900, cards: 1, uses: ['evento'], custom: true }, 'eventos50': { price: 19900, cards: 1, uses: ['evento'], custom: true },
  };
  const FIELDS = {
    resenas: [['google', 'text', 1], ['format', 'select', 0, 'formats']],
    wifi: [['ssid', 'text', 1], ['password', 'text', 1], ['security', 'select', 0, 'securities']],
    whatsapp: [['phone', 'tel', 1], ['message', 'text', 0]],
    reservas: [['url', 'url', 1]],
    redes: [['network', 'select', 0, 'networks'], ['url', 'text', 1]],
    visita: [['name', 'text', 1], ['phone', 'tel', 1], ['role', 'text', 0], ['company', 'text', 0], ['email', 'email', 0], ['web', 'url', 0]],
    citas: [['name', 'text', 1], ['specialty', 'text', 1], ['url', 'url', 1]],
    evento: [['event', 'text', 1], ['date', 'date', 1], ['url', 'url', 1]],
    propinas: [['url', 'url', 1], ['name', 'text', 0]],
  };
  const HAS_COLOR = (product, use) => !P[product].custom && !['resenas', 'evento'].includes(use);

  const euro = (c) => (c / 100).toLocaleString(lang === 'fr' ? 'fr-FR' : 'es-ES', { style: 'currency', currency: 'EUR' });
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (v !== false && v != null) n.setAttribute(k, v);
    }
    kids.flat().forEach((k) => k && n.append(k));
    return n;
  };

  const form = root.querySelector('form');
  const cardsBox = root.querySelector('[data-cards]');
  const qtyInput = form.elements.quantity;
  const summary = { unit: root.querySelector('[data-unit]'), total: root.querySelector('[data-total]'), name: root.querySelector('[data-name]') };
  const errorBox = root.querySelector('[data-error]');
  const customNote = root.querySelector('[data-custom-note]');
  const payBtn = root.querySelector('[data-pay]');
  const state = { cards: [] };

  const params = new URLSearchParams(location.search);
  let initial = params.get('pack') || '1';
  if (initial === 'eventos') initial = 'eventos10';
  if (!P[initial]) initial = '1';
  const initialUse = params.get('uso');
  form.elements.product.value = initial;

  function fieldNode(cardIdx, use, [name, type, required, optionsKey]) {
    const [label, hint] = T.fields[name];
    const id = `c${cardIdx}-${use}-${name}`;
    const shownLabel = name === 'url' && T.urlFor[use] ? T.urlFor[use] : (name === 'name' && T.nameFor[use]) || label;
    let input;
    if (type === 'select') {
      input = el('select', { id, name });
      Object.entries(T.fields[optionsKey]).forEach(([v, t]) => input.append(el('option', { value: v, text: t })));
    } else {
      input = el('input', { id, name, type, required: required ? '' : false, maxlength: '300',
        autocomplete: name === 'password' || name === 'ssid' ? 'off' : false });
    }
    const prev = state.cards[cardIdx]?.data?.[name];
    if (prev) input.value = prev;
    return el('label', {}, shownLabel, input, hint ? el('small', { class: 'ft-hint', text: hint }) : null);
  }

  function renderCards() {
    const product = form.elements.product.value;
    const spec = P[product];
    cardsBox.replaceChildren();
    for (let i = 0; i < spec.cards; i++) {
      const saved = state.cards[i] || {};
      const uses = spec.cardUses ? spec.cardUses[i] : spec.uses;
      let use = uses.includes(saved.use) ? saved.use : (i === 0 && uses.includes(initialUse) ? initialUse : uses[0]);
      const box = el('fieldset', { class: 'order-card card', 'data-card': i });
      box.append(el('legend', { text: spec.cards > 1 ? `${T.card} ${i + 1}${spec.cardUses ? ' · ' + T.uses[use] : ''}` : T.card }));
      if (uses.length > 1) {
        const sel = el('select', { name: 'use', id: `c${i}-use` });
        uses.forEach((u) => sel.append(el('option', { value: u, text: T.uses[u] })));
        sel.value = use;
        sel.addEventListener('change', () => { collect(); state.cards[i] = { use: sel.value, data: {} }; renderCards(); });
        box.append(el('label', {}, T.use, sel));
      }
      FIELDS[use].forEach((f) => box.append(fieldNode(i, use, f)));
      if (HAS_COLOR(product, use)) {
        const sel = el('select', { name: 'color', id: `c${i}-color` });
        Object.entries(T.colors).forEach(([v, t]) => sel.append(el('option', { value: v, text: t })));
        if (saved.data?.color) sel.value = saved.data.color;
        box.append(el('label', {}, T.color, sel));
      }
      box.append(fieldNode(i, use, ['notes', 'text', 0]));
      box.dataset.use = use;
      cardsBox.append(box);
    }
    customNote.hidden = !spec.custom;
    updateSummary();
  }

  function collect() {
    state.cards = [...cardsBox.querySelectorAll('[data-card]')].map((box) => {
      const data = {};
      box.querySelectorAll('input,select').forEach((inp) => { if (inp.name !== 'use' && inp.value.trim()) data[inp.name] = inp.value.trim(); });
      return { use: box.dataset.use, data };
    });
    return state.cards;
  }

  function updateSummary() {
    const product = form.elements.product.value;
    const q = Math.min(10, Math.max(1, parseInt(qtyInput.value, 10) || 1));
    const label = form.querySelector(`input[name=product][value="${product}"]`)?.closest('label')?.querySelector('b')?.textContent || '';
    summary.name.textContent = label;
    summary.unit.textContent = `${q} × ${euro(P[product].price)}`;
    summary.total.textContent = euro(P[product].price * q);
  }

  form.addEventListener('change', (e) => {
    if (e.target.name === 'product') { collect(); state.cards = []; renderCards(); }
    else updateSummary();
  });
  qtyInput.addEventListener('input', updateSummary);

  async function startPayment(e) {
    e.preventDefault();
    errorBox.hidden = true;
    if (!form.reportValidity()) { errorBox.textContent = T.errors.missing; errorBox.hidden = false; return; }
    payBtn.disabled = true; payBtn.textContent = T.paying;
    try {
      const cfg = await fetch('/api/config', { cache: 'no-store' }).then((r) => r.json());
      if (!cfg.stripePublishableKey || typeof Stripe === 'undefined') throw new Error('config');
      const body = {
        lang, product: form.elements.product.value, quantity: parseInt(qtyInput.value, 10) || 1,
        cards: collect(), email: form.elements.email.value.trim(), business: form.elements.business.value.trim(),
      };
      const res = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'generic');
      const stripe = Stripe(cfg.stripePublishableKey);
      const checkout = stripe.initCheckoutFormSdk({
        clientSecret: json.clientSecret,
        appearance: { theme: 'stripe', variables: { colorPrimary: '#D53A1F', colorText: '#1A1714', fontFamily: 'DM Sans, system-ui, sans-serif', borderRadius: '12px' } },
      });
      const payment = checkout.createForm({ layout: 'expanded' });
      form.querySelectorAll('input,select,button').forEach((n) => { n.disabled = true; });
      root.querySelector('[data-edit]').hidden = false;
      const mountPoint = root.querySelector('#checkout-form');
      mountPoint.hidden = false;
      payment.mount('#checkout-form');
      mountPoint.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const actions = await checkout.loadActions();
      if (actions.type === 'success') {
        payment.on('confirm', async (event) => {
          try { await actions.actions.confirm({ formConfirmEvent: event }); } catch (err) { console.error(err); }
        });
      }
      payBtn.hidden = true;
    } catch (err) {
      errorBox.textContent = err.message === 'config' ? T.errors.config : T.errors.generic;
      errorBox.hidden = false;
      payBtn.disabled = false; payBtn.textContent = T.pay;
    }
  }

  form.addEventListener('submit', startPayment);
  root.querySelector('[data-edit]').addEventListener('click', () => location.reload());
  renderCards();
})();
