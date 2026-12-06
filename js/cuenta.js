// Espacio cliente de Fonotap: acceso por enlace enviado por email, tarjetas y pedidos.
// Cada tarjeta tiene su página (#tarjeta-<código>) para ver adónde lleva y cambiar el destino.
(() => {
  const root = document.getElementById('cuenta');
  if (!root) return;
  const lang = document.documentElement.lang === 'fr' ? 'fr' : 'es';

  const T = {
    es: {
      loginTitle: 'Entrar en mi espacio cliente', loginLead: 'Escriba el email con el que hizo el pedido y le enviamos un enlace para entrar, sin contraseña.',
      email: 'Email', send: 'Enviarme el enlace', sending: 'Enviando…',
      sentTitle: 'Revise su email', sent: (e) => `Si ${e} tiene pedidos en Fonotap, le acabamos de enviar un enlace para entrar. Caduca en 20 minutos. Mire también en la carpeta de spam.`,
      again: 'Usar otro email', verifying: 'Abriendo su espacio cliente…',
      badLink: 'Este enlace ya se usó o ha caducado. Pida uno nuevo.',
      error: 'No hemos podido completar la acción. Inténtelo de nuevo o escríbanos a contact@fonotap.com.',
      hello: 'Mi espacio cliente', as: 'Conectado como', logout: 'Salir',
      cardsTitle: 'Mis tarjetas', cardsLead: 'Toque una tarjeta para ver adónde lleva y cambiar el destino. El cambio es inmediato y gratis: la tarjeta no se toca.',
      noCards: 'Todavía no tiene tarjetas. Aparecen aquí en cuanto se confirma el pago.',
      ordersTitle: 'Mis pedidos', order: 'Pedido', date: 'Fecha', product: 'Producto', status: 'Estado', total: 'Total', tracking: 'Seguimiento',
      fulfil: { new: 'Recibido', awaiting_design: 'Esperando su aprobación del diseño', in_production: 'En preparación', shipped: 'Enviado', delivered: 'Entregado', canceled: 'Cancelado' },
      refunded: 'Reembolsado',
      uses: { resenas: 'Tarjeta de reseñas', wifi: 'Tarjeta Wi‑Fi', whatsapp: 'Tarjeta WhatsApp', reservas: 'Tarjeta de reservas', redes: 'Tarjeta de redes', visita: 'Tarjeta de visita', citas: 'Tarjeta de citas', evento: 'Tarjetas para evento', propinas: 'Tarjeta de propinas' },
      scans: (n) => n === 1 ? '1 lectura' : `${n} lecturas`, opens: 'Abre', open: 'Abrir', back: '← Mis tarjetas', units: (n) => `${n} unidades iguales`,
      editTitle: 'Cambiar el destino', save: 'Guardar', saving: 'Guardando…', saved: 'Guardado. La tarjeta ya abre el destino nuevo.',
      ownPage: 'Ver mi ficha', fromOrder: 'Del pedido',
      fixed: {
        wifi: 'La red y la clave van grabadas en el chip y en el QR, no pasan por nuestra web. Si cambia la clave, puede regrabar el chip siguiendo la guía o pedirnos una tarjeta nueva por 9,90 €.',
        visita: 'Su contacto va grabado en el chip y en el QR («contacto en el chip»), no pasa por nuestra web. Para cambiarlo, siga la guía o pídanos una tarjeta nueva por 9,90 €.',
      },
      guide: 'Ver la guía', guideHref: 'cambiar-datos-tarjeta-contacto.html',
      invalid: { invalid_url: 'Revise el enlace: debe ser una dirección web completa.', missing: 'Complete los campos obligatorios.',
        missing_visita_data: 'Deje al menos un dato: su página no puede quedar vacía.',
        social: 'Revise las redes sociales: ponga el usuario (@ejemplo) o el enlace del perfil de cada red.',
        invalid_email: 'Revise el email: debe tener la forma nombre@dominio.com.',
        photo: 'No hemos podido usar esa foto. Pruebe con otra (JPG o PNG).' },
      editTitleVisita: 'Mis datos', visitaHint: 'Su página solo muestra lo que rellene aquí.', savedVisita: 'Guardado. Su página ya muestra los datos nuevos.',
      photoPick: 'Elegir foto', photoChange: 'Cambiar foto', photoRemove: 'Quitar foto',
      fields: {
        google: 'Enlace de su ficha de Google (o nombre del negocio y ciudad)', format: null,
        phone: 'Teléfono, con prefijo', message: 'Mensaje inicial (opcional)', url: 'Enlace', network: 'Red',
        name: 'Nombre y apellidos', role: 'Cargo (opcional)', company: 'Empresa (opcional)', email: 'Email (opcional)', web: 'Web (opcional)',
        first_name: 'Nombre', last_name: 'Apellido', photo: 'Foto', position: 'Puesto', mobile: 'Móvil, con prefijo',
        phone2: 'Teléfono fijo', city: 'Ciudad', country: 'País',
        social: 'Redes sociales', linkedin: 'LinkedIn', x: 'X (Twitter)', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube',
        booking: 'Citas', booking_url: 'Enlace para pedir cita',
        other_label: 'Nombre del otro enlace (opcional)', other_url: 'Otro enlace (opcional)',
        specialty: 'Especialidad', event: 'Nombre del evento', date: 'Fecha del evento',
      },
      urlFor: { reservas: 'Enlace de su página de reservas', redes: 'Usuario o enlace del perfil', citas: 'Enlace de su página de citas', evento: 'Enlace que abre la tarjeta', propinas: 'Enlace de pago (Mercado Pago, PayPal.me, Revolut, Sumeria…)' },
      nameFor: { propinas: 'Nombre del camarero (solo lo ve usted)' },
      printed: { citas: 'El nombre y la especialidad van impresos en la tarjeta: si cambian, escríbanos.' },
    },
    fr: {
      loginTitle: 'Accéder à mon espace client', loginLead: 'Indiquez l’e-mail utilisé pour votre commande : nous vous envoyons un lien de connexion, sans mot de passe.',
      email: 'E-mail', send: 'Recevoir le lien', sending: 'Envoi…',
      sentTitle: 'Consultez vos e-mails', sent: (e) => `Si ${e} a passé commande chez Fonotap, nous venons d’envoyer un lien de connexion. Il expire dans 20 minutes. Pensez à vérifier les spams.`,
      again: 'Utiliser un autre e-mail', verifying: 'Ouverture de votre espace client…',
      badLink: 'Ce lien a déjà servi ou a expiré. Demandez-en un nouveau.',
      error: 'Une erreur est survenue. Réessayez ou écrivez-nous à contact@fonotap.com.',
      hello: 'Mon espace client', as: 'Connecté avec', logout: 'Se déconnecter',
      cardsTitle: 'Mes cartes', cardsLead: 'Touchez une carte pour voir ce qu’elle ouvre et changer sa destination. Le changement est immédiat et gratuit : la carte ne bouge pas.',
      noCards: 'Vous n’avez pas encore de carte. Elles apparaissent ici dès que le paiement est confirmé.',
      ordersTitle: 'Mes commandes', order: 'Commande', date: 'Date', product: 'Produit', status: 'Statut', total: 'Total', tracking: 'Suivi',
      fulfil: { new: 'Reçue', awaiting_design: 'En attente de votre validation de la maquette', in_production: 'En préparation', shipped: 'Expédiée', delivered: 'Livrée', canceled: 'Annulée' },
      refunded: 'Remboursée',
      uses: { resenas: 'Carte d’avis', wifi: 'Carte Wi‑Fi', whatsapp: 'Carte WhatsApp', reservas: 'Carte de réservation', redes: 'Carte réseaux sociaux', visita: 'Carte de visite', citas: 'Carte de rendez-vous', evento: 'Cartes pour événement', propinas: 'Carte pourboires' },
      scans: (n) => n === 1 ? '1 lecture' : `${n} lectures`, opens: 'Ouvre', open: 'Ouvrir', back: '← Mes cartes', units: (n) => `${n} unités identiques`,
      editTitle: 'Changer la destination', save: 'Enregistrer', saving: 'Enregistrement…', saved: 'Enregistré. La carte ouvre déjà la nouvelle destination.',
      ownPage: 'Voir ma fiche', fromOrder: 'Commande',
      fixed: {
        wifi: 'Le réseau et le mot de passe sont enregistrés dans la puce et le QR, sans passer par notre site. S’il change, vous pouvez réécrire la puce avec le guide ou nous demander une nouvelle carte pour 9,90 €.',
        visita: 'Votre contact est enregistré dans la puce et le QR (« contact dans la puce »), sans passer par notre site. Pour le modifier, suivez le guide ou demandez-nous une nouvelle carte pour 9,90 €.',
      },
      guide: 'Voir le guide', guideHref: 'modifier-carte-contact.html',
      invalid: { invalid_url: 'Vérifiez le lien : il doit s’agir d’une adresse web complète.', missing: 'Remplissez les champs obligatoires.',
        missing_visita_data: 'Gardez au moins une information : votre page ne peut pas être vide.',
        social: 'Vérifiez les réseaux sociaux : indiquez l’identifiant (@exemple) ou le lien du profil de chaque réseau.',
        invalid_email: 'Vérifiez l’e-mail : il doit avoir la forme nom@domaine.fr.',
        photo: 'Nous n’avons pas pu utiliser cette photo. Essayez-en une autre (JPG ou PNG).' },
      editTitleVisita: 'Mes coordonnées', visitaHint: 'Votre page ne montre que ce que vous remplissez ici.', savedVisita: 'Enregistré. Votre page affiche déjà les nouvelles coordonnées.',
      photoPick: 'Choisir une photo', photoChange: 'Changer la photo', photoRemove: 'Retirer la photo',
      fields: {
        google: 'Lien de votre fiche Google (ou nom de l’établissement et ville)', format: null,
        phone: 'Téléphone, avec l’indicatif', message: 'Premier message (facultatif)', url: 'Lien', network: 'Réseau',
        name: 'Prénom et nom', role: 'Fonction (facultatif)', company: 'Entreprise (facultatif)', email: 'E-mail (facultatif)', web: 'Site web (facultatif)',
        first_name: 'Prénom', last_name: 'Nom', photo: 'Photo', position: 'Poste', mobile: 'Mobile, avec l’indicatif',
        phone2: 'Téléphone fixe', city: 'Ville', country: 'Pays',
        social: 'Réseaux sociaux', linkedin: 'LinkedIn', x: 'X (Twitter)', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube',
        booking: 'Rendez-vous', booking_url: 'Lien de prise de rendez-vous',
        other_label: 'Nom de l’autre lien (facultatif)', other_url: 'Autre lien (facultatif)',
        specialty: 'Spécialité', event: 'Nom de l’événement', date: 'Date de l’événement',
      },
      urlFor: { reservas: 'Lien de votre page de réservation', redes: 'Nom du compte ou lien du profil', citas: 'Lien de votre page de rendez-vous', evento: 'Lien ouvert par la carte', propinas: 'Lien de paiement (Sumeria, PayPal.me, Revolut…)' },
      nameFor: { propinas: 'Prénom du serveur (visible par vous seul)' },
      printed: { citas: 'Le nom et la spécialité sont imprimés sur la carte : s’ils changent, écrivez-nous.' },
    },
  }[lang];

  // Campos editables por uso: [nombre, tipo, obligatorio]. Debe coincidir con lib/catalog.js.
  const FIELDS = {
    resenas: [['google', 'text', 1]],
    whatsapp: [['phone', 'tel', 1], ['message', 'text', 0]],
    reservas: [['url', 'url', 1]],
    redes: [['network', 'select', 0], ['url', 'text', 1]],
    // Mismo orden que el pedido (js/pedido.js). [nombre, tipo, obligatorio, etiqueta]
    visita: [['photo', 'photo', 0], ['first_name', 'text', 0], ['last_name', 'text', 0], ['role', 'text', 0, 'position'], ['company', 'text', 0],
      ['email', 'email', 0], ['phone', 'tel', 0, 'mobile'], ['phone2', 'tel', 0], ['city', 'text', 0], ['country', 'text', 0],
      ['social', 'heading'], ['linkedin', 'text', 0], ['x', 'text', 0], ['instagram', 'text', 0], ['facebook', 'text', 0], ['tiktok', 'text', 0], ['youtube', 'text', 0],
      ['booking', 'heading'], ['booking_url', 'url', 0]],
    citas: [['url', 'url', 1]],
    evento: [['url', 'url', 1]],
    propinas: [['url', 'url', 1], ['name', 'text', 0]],
  };
  const NETWORKS = ['Instagram', 'TikTok', 'Facebook', 'Otra'];

  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (v !== false && v != null) n.setAttribute(k, v);
    }
    kids.flat().forEach((k) => k != null && k !== false && n.append(k));
    return n;
  };
  const money = (c, cur) => (c / 100).toLocaleString(lang === 'fr' ? 'fr-FR' : 'es-ES', { style: 'currency', currency: (cur || 'eur').toUpperCase() });
  const day = (iso) => new Date(iso).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
  const host = (u) => { try { const x = new URL(u); return (x.host + x.pathname).replace(/\/$/, ''); } catch { return u; } };
  const api = async (path, body) => {
    const res = await fetch(path, body === undefined ? { cache: 'no-store', credentials: 'same-origin' }
      : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let data = {};
    try { data = await res.json(); } catch { /* vacío */ }
    return { ok: res.ok, status: res.status, data };
  };
  const show = (...nodes) => { root.replaceChildren(...nodes); window.scrollTo(0, 0); };

  let account = null;

  // ---------- Acceso ----------
  function loginView(msg) {
    const input = el('input', { type: 'email', name: 'email', autocomplete: 'email', required: '', maxlength: '200' });
    const status = el('p', { class: 'order-error', role: 'alert', text: msg || '' });
    const btn = el('button', { class: 'ft-btn ft-btn-primary', type: 'submit', text: T.send });
    const form = el('form', { class: 'form account-login', novalidate: '' },
      el('h1', { class: 'ft-h1', text: T.loginTitle }), el('p', { class: 'ft-lead', text: T.loginLead }),
      el('label', {}, T.email, input), status, btn);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const email = input.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
      btn.disabled = true; btn.textContent = T.sending; status.textContent = '';
      const r = await api('/api/auth/request', { email, lang });
      btn.disabled = false; btn.textContent = T.send;
      if (!r.ok) { status.textContent = T.error; return; }
      const again = el('button', { class: 'ft-btn-link', type: 'button', text: T.again });
      again.addEventListener('click', () => show(loginView()));
      show(el('div', { class: 'account-login' }, el('h1', { class: 'ft-h1', text: T.sentTitle }), el('p', { class: 'ft-lead', text: T.sent(email) }), again));
    });
    show(form);
    input.focus();
    return form;
  }

  // ---------- Tarjetas ----------
  function cardLabel(c) {
    const d = c.data || {};
    return d.name || d.company || d.ssid || (c.destination && host(c.destination)) || '';
  }

  function listView() {
    const head = el('div', { class: 'account-head' },
      el('div', {}, el('h1', { class: 'ft-h1', text: T.hello }), el('p', { class: 'ft-hint', text: `${T.as} ${account.email}` })),
      logoutButton());
    const cards = account.cards.length
      ? el('div', { class: 'account-cards' }, account.cards.map((c) => el('a', { class: 'account-card', href: `#tarjeta-${c.code}` },
          el('b', { text: T.uses[c.use] || c.use }),
          el('span', { class: 'account-card-dest', text: cardLabel(c) }),
          el('small', { text: [c.editable ? T.scans(c.scans) : null, T.fulfil[c.fulfillment_status]].filter(Boolean).join(' · ') }))))
      : el('p', { class: 'note', text: T.noCards });
    const orders = account.orders.length ? el('div', { class: 'table-wrap' }, el('table', {},
      el('thead', {}, el('tr', {}, [T.order, T.date, T.product, T.status, T.total].map((h) => el('th', { scope: 'col', text: h })))),
      el('tbody', {}, account.orders.map((o) => el('tr', {},
        el('th', { scope: 'row', text: o.number }), el('td', { text: day(o.created_at) }),
        el('td', { text: o.quantity > 1 ? `${o.product_name} × ${o.quantity}` : o.product_name }),
        el('td', {}, o.status === 'refunded' ? T.refunded : T.fulfil[o.fulfillment_status] || o.fulfillment_status,
          o.tracking_number ? el('small', { class: 'ft-hint', text: ` · ${T.tracking}: ${o.tracking_number}` }) : null),
        el('td', { text: money(o.amount_total, o.currency) })))))) : null;
    show(head,
      el('h2', { class: 'ft-h2 account-h2', text: T.cardsTitle }), el('p', { class: 'ft-lead', text: T.cardsLead }), cards,
      orders && el('h2', { class: 'ft-h2 account-h2', text: T.ordersTitle }), orders);
  }

  function cardView(c) {
    const back = el('a', { class: 'ft-btn-link', href: '#', text: T.back });
    const info = el('div', { class: 'card account-detail' },
      el('p', { class: 'ft-eyebrow', text: `${T.fromOrder} ${c.order_number}${c.quantity > 1 ? ' · ' + T.units(c.quantity) : ''}` }),
      el('h1', { class: 'ft-h1', text: T.uses[c.use] || c.use }));
    if (c.editable) {
      const destText = c.use === 'visita' ? T.ownPage : (c.destination ? host(c.destination) : '—');
      info.append(
        el('p', {}, el('b', { text: `${T.opens}: ` }), c.destination ? el('a', { href: c.destination, target: '_blank', rel: 'noopener', text: destText }) : '—'),
        el('p', { class: 'ft-hint', text: [T.scans(c.scans), c.last_scan_at ? day(c.last_scan_at) : null].filter(Boolean).join(' · ') }));
    } else {
      info.append(el('p', { text: T.fixed[c.use] || '' }), el('p', {}, el('a', { href: T.guideHref, text: T.guide })));
      if (c.data && c.data.ssid) info.append(el('p', { class: 'ft-hint', text: `Wi‑Fi: ${c.data.ssid}` }));
    }
    const parts = [back, info];
    if (c.editable && FIELDS[c.use]) parts.push(editForm(c));
    show(...parts);
  }

  // Foto: recorte cuadrado y JPEG en el navegador (igual que en js/pedido.js).
  async function squareJpeg(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      if (!side) throw new Error('photo');
      const size = Math.min(600, side);
      const canvas = el('canvas', { width: size, height: size });
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      for (const q of [0.85, 0.7, 0.55]) { const data = canvas.toDataURL('image/jpeg', q); if (data.length < 500000) return data; }
      throw new Error('photo');
    } finally { URL.revokeObjectURL(url); }
  }

  // Fichas anteriores a diciembre de 2026: solo «name» y «web».
  function visitaData(d) {
    const out = { ...d };
    if (!out.first_name && !out.last_name && out.name) {
      const i = out.name.indexOf(' ');
      out.first_name = i > 0 ? out.name.slice(0, i) : out.name;
      out.last_name = i > 0 ? out.name.slice(i + 1) : '';
    }
    if (!out.other_url && out.web) out.other_url = out.web;
    delete out.web;
    return out;
  }

  function photoEditor(current, onChange) {
    let value; // undefined: sin cambios · null: quitar · data URL: nueva
    const preview = el('span', { class: 'photo-preview', 'aria-hidden': 'true' });
    const input = el('input', { id: 'photo-input', type: 'file', accept: 'image/*', class: 'photo-input' });
    const pick = el('label', { class: 'ft-btn ft-btn-sm', for: 'photo-input' });
    const remove = el('button', { class: 'ft-btn-link', type: 'button', text: T.photoRemove });
    const error = el('small', { class: 'order-error', role: 'alert', hidden: '' });
    const paint = () => {
      const shown = value === undefined ? current : value;
      preview.style.backgroundImage = shown ? `url("${shown}")` : '';
      preview.classList.toggle('has-photo', Boolean(shown));
      pick.textContent = shown ? T.photoChange : T.photoPick;
      remove.hidden = !shown;
    };
    input.addEventListener('change', async () => {
      error.hidden = true;
      const file = input.files && input.files[0];
      if (!file) return;
      try { value = await squareJpeg(file); onChange(value); } catch { error.textContent = T.invalid.photo; error.hidden = false; }
      input.value = '';
      paint();
    });
    remove.addEventListener('click', () => { value = null; onChange(null); paint(); });
    paint();
    return el('div', { class: 'photo-field' }, el('span', { class: 'photo-label', text: T.fields.photo }),
      el('div', { class: 'photo-row' }, preview, el('div', { class: 'photo-actions' }, input, pick, remove)), error);
  }

  function editForm(c) {
    const d = c.use === 'visita' ? visitaData(c.data || {}) : (c.data || {});
    const inputs = {};
    let photo; // ver photoEditor
    // Fichas anteriores con «otro enlace»: se sigue pudiendo editar.
    const fields = c.use === 'visita' && d.other_url ? [...FIELDS.visita, ['other_label', 'text', 0], ['other_url', 'url', 0]] : FIELDS[c.use];
    const rows = fields.map(([name, type, req, labelKey]) => {
      if (type === 'photo') return photoEditor(d.photo, (v) => { photo = v; });
      if (type === 'heading') return el('div', { class: 'order-subhead' }, el('h3', { text: T.fields[name] }));
      let input;
      if (type === 'select') {
        input = el('select', { name });
        NETWORKS.forEach((n) => input.append(el('option', { value: n, text: n === 'Otra' && lang === 'fr' ? 'Autre' : n, selected: d[name] === n ? '' : false })));
      } else {
        input = el('input', { name, type, maxlength: '300', required: req ? '' : false, value: d[name] || '' });
      }
      inputs[name] = input;
      const label = (name === 'url' && T.urlFor[c.use]) || (name === 'name' && T.nameFor[c.use]) || T.fields[labelKey || name];
      return el('label', {}, label, input);
    });
    const status = el('p', { class: 'order-error', role: 'status' });
    const btn = el('button', { class: 'ft-btn ft-btn-primary', type: 'submit', text: T.save });
    const form = el('form', { class: 'form card account-edit', novalidate: '' },
      el('h2', { class: 'ft-h3', text: c.use === 'visita' ? T.editTitleVisita : T.editTitle }),
      c.use === 'visita' ? el('p', { class: 'ft-hint', text: T.visitaHint }) : null, rows,
      T.printed[c.use] ? el('p', { class: 'ft-hint', text: T.printed[c.use] }) : null, status, btn);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const data = { ...d };
      let missing = false;
      for (const [name, type, req] of fields) {
        if (type === 'photo' || type === 'heading') continue;
        const v = inputs[name].value.trim();
        if (v) data[name] = v; else delete data[name];
        inputs[name].removeAttribute('aria-invalid');
        if (req && !v) { missing = true; inputs[name].setAttribute('aria-invalid', 'true'); }
      }
      if (missing) { status.className = 'order-error'; status.textContent = T.invalid.missing; return; }
      btn.disabled = true; btn.textContent = T.saving; status.textContent = '';
      delete data.photo; // la foto va aparte y la URL la pone el servidor
      const r = await api('/api/account', { code: c.code, use: c.use, data, ...(photo !== undefined ? { photo } : {}) });
      btn.disabled = false; btn.textContent = T.save;
      if (r.status === 401) { loginView(); return; }
      if (!r.ok) {
        status.className = 'order-error';
        const code = String(r.data.error || '');
        const socialCode = /^invalid_(linkedin|x|instagram|facebook|tiktok|youtube)$/.test(code);
        status.textContent = T.invalid[code] || (socialCode ? T.invalid.social : null) || (code === 'invalid_booking_url' ? T.invalid.invalid_url : null)
          || (/photo/.test(code) ? T.invalid.photo : null)
          || (code.startsWith('missing_') ? T.invalid.missing : T.error);
        return;
      }
      Object.assign(c, { data: r.data.data, destination: r.data.destination, updated_at: r.data.updated_at });
      cardView(c);
      const ok = root.querySelector('.account-edit [role=status]');
      if (ok) { ok.className = 'account-ok'; ok.textContent = c.use === 'visita' ? T.savedVisita : T.saved; }
    });
    return form;
  }

  function logoutButton() {
    const b = el('button', { class: 'ft-btn ft-btn-sm', type: 'button', text: T.logout });
    b.addEventListener('click', async () => { await api('/api/auth/logout', {}); account = null; history.replaceState(null, '', location.pathname); loginView(); });
    return b;
  }

  function route() {
    if (!account) return;
    const m = location.hash.match(/^#tarjeta-([a-z2-9]{8})$/);
    const card = m && account.cards.find((c) => c.code === m[1]);
    if (card) cardView(card); else listView();
  }
  window.addEventListener('hashchange', route);

  async function load() {
    const r = await api('/api/account');
    if (r.status === 401) { loginView(); return; }
    if (!r.ok) { show(el('p', { class: 'order-error', role: 'alert', text: T.error })); return; }
    account = r.data;
    route();
  }

  async function start() {
    const params = new URLSearchParams(location.search);
    const token = params.get('acceso');
    if (token) {
      // Se quita el token de la barra de direcciones antes de nada (historial, capturas).
      history.replaceState(null, '', location.pathname + location.hash);
      show(el('p', { class: 'ft-lead', text: T.verifying }));
      const r = await api('/api/auth/verify', { token });
      if (!r.ok) { loginView(r.status === 400 ? T.badLink : T.error); return; }
    }
    load();
  }
  start();
})();
