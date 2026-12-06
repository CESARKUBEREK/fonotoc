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
      errors: { generic: 'No hemos podido preparar el pago. Inténtelo de nuevo o escríbanos a contact@fonotap.com.', missing: 'Revise los campos marcados.', config: 'El pago todavía no está activado en esta web.',
        zone: 'Por ahora solo enviamos a España peninsular, Baleares y Francia metropolitana. No enviamos a Canarias, Ceuta, Melilla ni a ultramar.',
        postal: 'Escriba un código postal de 5 cifras.', blocked: 'Uno de los enlaces no se puede usar en una tarjeta Fonotap (por ejemplo, los acortadores como bit.ly). Ponga el enlace completo.',
        many: 'Demasiados intentos seguidos. Espere unos minutos y vuelva a probar.' },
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
      errors: { generic: 'Nous n’avons pas pu préparer le paiement. Réessayez ou écrivez-nous à contact@fonotap.com.', missing: 'Vérifiez les champs signalés.', config: 'Le paiement n’est pas encore activé sur ce site.',
        zone: 'Pour l’instant, nous livrons uniquement la France métropolitaine, l’Espagne péninsulaire et les Baléares. Pas de livraison en outre-mer, aux Canaries, à Ceuta ni à Melilla.',
        postal: 'Indiquez un code postal à 5 chiffres.', blocked: 'L’un des liens ne peut pas être utilisé sur une carte Fonotap (par exemple les raccourcisseurs comme bit.ly). Indiquez le lien complet.',
        many: 'Trop de tentatives d’affilée. Patientez quelques minutes avant de réessayer.' },
    },
  }[lang];

  // Productos y precios: js/catalogo.js, generado desde lib/catalogo-datos.js (npm run build).
  // Solo sirven para mostrar el resumen: el servidor vuelve a validar todo y calcula el importe.
  const P = window.FONOTAP_CATALOGO || {};
  // Zonas sin envío (ENVIO.excluidos del catálogo; el servidor vuelve a comprobarlo).
  const ENVIO = window.FONOTAP_ENVIO || null;
  const outOfZone = (country, cp) => {
    if (!ENVIO) return false; // sin catálogo cargado, decide el servidor
    const c = String(country || '').toUpperCase();
    const code = String(cp || '').replace(/\s+/g, '');
    return !ENVIO.paises.includes(c) || (ENVIO.excluidos[c] || []).some((p) => code.startsWith(p));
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

  // Si el producto llega elegido desde otra página (?pack=…), no se vuelven a enseñar las 11 opciones:
  // se muestra «Su tarjeta: Una tarjeta · 19,90 € — Cambiar» y el pedido empieza en «Qué debe abrir».
  const picker = root.querySelector('[data-picker]');
  const chosen = root.querySelector('[data-chosen]');
  function showChosen() {
    const opt = form.querySelector(`input[name=product][value="${form.elements.product.value}"]`)?.closest('label');
    chosen.querySelector('[data-chosen-name]').textContent = opt?.querySelector('b')?.textContent || '';
    chosen.querySelector('[data-chosen-price]').textContent = opt?.querySelector('strong')?.textContent || '';
  }
  if (picker && chosen && params.has('pack') && P[params.get('pack') === 'eventos' ? 'eventos10' : params.get('pack')]) {
    picker.hidden = true;
    chosen.hidden = false;
    showChosen();
    chosen.querySelector('[data-change]').addEventListener('click', () => {
      picker.hidden = false;
      chosen.hidden = true;
      form.querySelector('input[name=product]:checked')?.focus();
    });
  }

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
    if (outOfZone(form.elements.country.value, form.elements.postalCode.value)) {
      errorBox.textContent = T.errors.zone; errorBox.hidden = false; form.elements.postalCode.focus(); return;
    }
    window.fonotapEvent?.('Continuar al pago', { producto: form.elements.product.value, idioma: lang });
    payBtn.disabled = true; payBtn.textContent = T.paying;
    try {
      const cfg = await fetch('/api/config', { cache: 'no-store' }).then((r) => r.json());
      if (!cfg.stripePublishableKey || typeof Stripe === 'undefined') throw new Error('config');
      const body = {
        lang, product: form.elements.product.value, quantity: parseInt(qtyInput.value, 10) || 1,
        cards: collect(), email: form.elements.email.value.trim(), business: form.elements.business.value.trim(),
        country: form.elements.country.value, postalCode: form.elements.postalCode.value.trim(),
      };
      const res = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok) throw new Error(res.status === 429 ? 'too_many_requests' : json.error || 'generic');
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
          // Si Stripe deja leer la dirección antes de cobrar, se comprueba la zona aquí; el servidor
          // lo vuelve a comprobar al recibir el pago y reembolsa si está fuera de zona.
          try {
            const session = typeof actions.actions.getSession === 'function' ? actions.actions.getSession() : null;
            const addr = session && (session.shippingAddress?.address || session.shipping?.address);
            if (addr && addr.postal_code && outOfZone(addr.country, addr.postal_code)) {
              errorBox.textContent = T.errors.zone; errorBox.hidden = false;
              errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
              return;
            }
          } catch (err) { console.error(err); }
          try { await actions.actions.confirm({ formConfirmEvent: event }); } catch (err) { console.error(err); }
        });
      }
      payBtn.hidden = true;
    } catch (err) {
      const known = { config: T.errors.config, shipping_zone: T.errors.zone, shipping_country: T.errors.zone, invalid_postal_code: T.errors.postal, blocked_destination: T.errors.blocked, too_many_requests: T.errors.many };
      errorBox.textContent = known[err.message] || T.errors.generic;
      errorBox.hidden = false;
      payBtn.disabled = false; payBtn.textContent = T.pay;
    }
  }

  form.addEventListener('submit', startPayment);
  root.querySelector('[data-edit]').addEventListener('click', () => location.reload());
  renderCards();
})();
