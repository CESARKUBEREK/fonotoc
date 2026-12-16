// Página de pedido de Fonotap: elegir, configurar y pagar sin salir del sitio.
// El importe final lo calcula siempre el servidor (/api/checkout).
(() => {
  const root = document.getElementById('pedido');
  if (!root) return;
  const lang = document.documentElement.lang === 'fr' ? 'fr' : 'es';

  const T = {
    es: {
      uses: { resenas: 'Reseñas Google', wifi: 'Wi‑Fi', whatsapp: 'WhatsApp', reservas: 'Reservas', redes: 'Redes sociales', propinas: 'Propinas', visita: 'Tarjeta de visita', citas: 'Citas', evento: 'Evento', factura: 'Facturación' },
      card: 'Tarjeta', shared: 'Los datos de la empresa son los mismos en todas las tarjetas: se escriben una sola vez, en la primera.', use: 'Uso de la tarjeta', color: 'Color', colors: { negro: 'Negro', blanco: 'Blanco' },
      fields: {
        google: ['Enlace de su ficha de Google', 'Si no lo tiene, escriba el nombre del negocio y la ciudad: lo buscamos nosotros.'],
        format: ['Formato'], formats: { horizontal: 'Horizontal', vertical: 'Vertical (para el mostrador)' },
        staff: ['Nombre del empleado', 'Se imprime en la tarjeta. Si prefiere no usar nombres, escriba «Caja 1» o «Terraza».'],
        ssid: ['Nombre de la red Wi‑Fi'], password: ['Contraseña del Wi‑Fi'], security: ['Seguridad'],
        securities: { WPA: 'WPA/WPA2 (la más habitual)', WPA3: 'WPA3', nopass: 'Sin contraseña' },
        phone: ['Teléfono', 'Con prefijo, por ejemplo +34 600 000 000.'], message: ['Mensaje inicial (opcional)', 'Por ejemplo: «Hola, quiero reservar…»'],
        url: ['Enlace'], network: ['Red'], networks: { Instagram: 'Instagram', TikTok: 'TikTok', Facebook: 'Facebook', Otra: 'Otra' },
        name: ['Nombre y apellidos'], role: ['Cargo'], company: ['Empresa'], email: ['Email'], web: ['Web (opcional)'],
        first_name: ['Nombre'], last_name: ['Apellido'],
        position: ['Puesto'], mobile: ['Móvil', 'Con prefijo, por ejemplo +34 600 000 000.'], phone2: ['Teléfono fijo'],
        website: ['Web', 'Por ejemplo: www.sunegocio.es'], address: ['Dirección', 'Calle y número. La página muestra el botón «Cómo llegar».'], postal_code: ['Código postal'],
        city: ['Ciudad'], country: ['País'],
        social: ['Redes sociales', 'Puede poner el usuario (@ejemplo) o el enlace del perfil.'],
        linkedin: ['LinkedIn'], x: ['X (Twitter)'], instagram: ['Instagram'], facebook: ['Facebook'], tiktok: ['TikTok'], youtube: ['YouTube'],
        booking: ['Citas', 'Si sus clientes reservan cita en línea, la página muestra el botón «Pedir cita».'],
        printed: ['La tarjeta'],
        intro: ['Sus datos', 'Rellene solo lo que quiera mostrar: su página enseña únicamente lo que complete. Puede cambiarlo después, gratis, desde su espacio cliente.'],
        booking_url: ['Enlace para pedir cita', 'Calendly, Doctolib, Google Calendar, Planity, Treatwell…'],
        photo: ['Foto', 'Aparece en su página y en el contacto que guardan. Se recorta en cuadrado, centrada.'],
        company_h: ['Datos de la empresa', 'Son los que el comercio copia para hacer la factura. Puede cambiarlos después, gratis, desde su espacio cliente.'], holder_h: ['El empleado', 'Opcional. Se imprime en la tarjeta y aparece en la página. Asegúrese de contar con su acuerdo.'], tax_country: ['País de la empresa'], countries: { ES: 'España', FR: 'Francia' }, tax_company: ['Razón social', 'Se imprime en la tarjeta.'], tax_id: ['NIF (España) o SIREN (Francia)', 'Se imprime en la tarjeta. Para Francia también vale el SIRET.'], siret: ['SIRET (opcional, solo Francia)'], vat: ['NIF-IVA intracomunitario (opcional)', 'Por ejemplo: ESB12345674 o FR32123456789.'], einvoice: ['Dirección de facturación electrónica (opcional, solo Francia)', 'No es un email: suele ser el SIREN, a veces con un sufijo. La indica su plataforma autorizada.'], tax_address: ['Domicilio fiscal (calle y número)'], tax_email: ['Email para facturas (opcional)'], employee: ['Nombre del empleado (opcional)'], reference: ['Referencia para la factura (opcional)', 'Por ejemplo, un centro de coste: EE-04.'],
        specialty: ['Especialidad', 'Por ejemplo: Odontóloga · Madrid'], event: ['Nombre del evento'], date: ['Fecha del evento'],
        notes: ['Notas para nosotros (opcional)'],
      },
      urlFor: { reservas: 'Enlace de su página de reservas', redes: 'Usuario o enlace del perfil', citas: 'Enlace de su página de citas', evento: 'Enlace que abrirá la tarjeta (álbum, programa, ubicación…)', propinas: 'Enlace de pago del camarero (PayPal.me, Revolut, Sumeria, Mercado Pago…)' },
      nameFor: { propinas: 'Nombre del camarero (opcional, para reconocer la tarjeta)' },
      photoPick: 'Elegir foto', photoChange: 'Cambiar foto', photoRemove: 'Quitar',
      each: 'c/u', shippingIncl: 'Envío incluido', total: 'Total', qty: 'Cantidad', pay: 'Continuar al pago', paying: 'Preparando el pago…',
      edit: 'Modificar el pedido', customNote: 'Después del pago le enviaremos por email la prueba del diseño. Para el logo, responda a ese email con un SVG, PDF o PNG de buena calidad.',
      errors: { generic: 'No hemos podido preparar el pago. Inténtelo de nuevo o escríbanos a contact@fonotap.com.', missing: 'Revise los campos marcados.', config: 'El pago todavía no está activado en esta web.',
        zone: 'Por ahora solo enviamos a España peninsular, Baleares y Francia metropolitana. No enviamos a Canarias, Ceuta, Melilla ni a ultramar.',
        postal: 'Escriba un código postal de 5 cifras.', blocked: 'Uno de los enlaces no se puede usar en una tarjeta Fonotap (por ejemplo, los acortadores como bit.ly). Ponga el enlace completo.',
        many: 'Demasiados intentos seguidos. Espere unos minutos y vuelva a probar.',
        photo: 'No hemos podido usar esa foto. Pruebe con otra (JPG o PNG) o continúe sin foto.',
        photoUpload: 'No hemos podido guardar la foto. Inténtelo de nuevo o continúe sin foto.',
        visitaEmpty: 'Rellene al menos un dato de la tarjeta de visita (por ejemplo, su nombre o su teléfono).',
        social: 'Revise las redes sociales: ponga el usuario (@ejemplo) o el enlace del perfil de cada red.',
        taxId: 'Revise el NIF o el SIREN: alguna cifra o letra no es correcta.', siret: 'Revise el SIRET: debe tener 14 cifras y empezar por su SIREN.', vat: 'Revise el NIF-IVA: debe corresponder al NIF o al SIREN de la empresa.', einvoice: 'Revise la dirección de facturación electrónica: debe empezar por el SIREN de la empresa.', companyPostal: 'Revise el código postal de la empresa: deben ser 5 cifras.',
        url: 'Revise el enlace para pedir cita: debe ser una dirección web completa.', email: 'Revise el email: debe tener la forma nombre@dominio.com.', website: 'Revise la web: debe ser una dirección como www.sunegocio.es.' },
    },
    fr: {
      uses: { resenas: 'Avis Google', wifi: 'Wi‑Fi', whatsapp: 'WhatsApp', reservas: 'Réservations', redes: 'Réseaux sociaux', propinas: 'Pourboires', visita: 'Carte de visite', citas: 'Rendez-vous', evento: 'Événement', factura: 'Facturation' },
      card: 'Carte', shared: 'Les coordonnées de l’entreprise sont les mêmes sur toutes les cartes : vous les saisissez une seule fois, sur la première.', use: 'Usage de la carte', color: 'Couleur', colors: { negro: 'Noir', blanco: 'Blanc' },
      fields: {
        google: ['Lien de votre fiche Google', 'Si vous ne l’avez pas, indiquez le nom de l’établissement et la ville : nous le trouvons pour vous.'],
        format: ['Format'], formats: { horizontal: 'Horizontale', vertical: 'Verticale (pour le comptoir)' },
        staff: ['Prénom de l’employé', 'Imprimé sur la carte. Si vous préférez ne pas utiliser de prénoms, indiquez « Caisse 1 » ou « Terrasse ».'],
        ssid: ['Nom du réseau Wi‑Fi'], password: ['Mot de passe du Wi‑Fi'], security: ['Sécurité'],
        securities: { WPA: 'WPA/WPA2 (la plus courante)', WPA3: 'WPA3', nopass: 'Sans mot de passe' },
        phone: ['Téléphone', 'Avec l’indicatif, par exemple +33 6 00 00 00 00.'], message: ['Premier message (facultatif)', 'Par exemple : « Bonjour, je voudrais réserver… »'],
        url: ['Lien'], network: ['Réseau'], networks: { Instagram: 'Instagram', TikTok: 'TikTok', Facebook: 'Facebook', Otra: 'Autre' },
        name: ['Prénom et nom'], role: ['Fonction'], company: ['Entreprise'], email: ['E-mail'], web: ['Site web (facultatif)'],
        first_name: ['Prénom'], last_name: ['Nom'],
        position: ['Poste'], mobile: ['Mobile', 'Avec l’indicatif, par exemple +33 6 00 00 00 00.'], phone2: ['Téléphone fixe'],
        website: ['Site web', 'Par exemple : www.votre-entreprise.fr'], address: ['Adresse', 'Numéro et rue. La page affiche le bouton « Itinéraire ».'], postal_code: ['Code postal'],
        city: ['Ville'], country: ['Pays'],
        social: ['Réseaux sociaux', 'Indiquez l’identifiant (@exemple) ou le lien du profil.'],
        linkedin: ['LinkedIn'], x: ['X (Twitter)'], instagram: ['Instagram'], facebook: ['Facebook'], tiktok: ['TikTok'], youtube: ['YouTube'],
        booking: ['Rendez-vous', 'Si vos clients prennent rendez-vous en ligne, la page affiche le bouton « Prendre rendez-vous ».'],
        printed: ['La carte'],
        intro: ['Vos coordonnées', 'Remplissez seulement ce que vous voulez afficher : votre page ne montre que ce que vous complétez. Vous pourrez le modifier ensuite, gratuitement, depuis votre espace client.'],
        booking_url: ['Lien de prise de rendez-vous', 'Calendly, Doctolib, Google Agenda, Planity, Treatwell…'],
        photo: ['Photo', 'Elle apparaît sur votre page et dans le contact enregistré. Recadrée en carré, au centre.'],
        company_h: ['Coordonnées de l’entreprise', 'Ce sont celles que le commerçant copie pour établir la facture. Vous pourrez les modifier ensuite, gratuitement, depuis votre espace client.'], holder_h: ['Le salarié', 'Facultatif. Imprimé sur la carte et affiché sur la page. Assurez-vous d’avoir son accord.'], tax_country: ['Pays de l’entreprise'], countries: { FR: 'France', ES: 'Espagne' }, tax_company: ['Raison sociale', 'Imprimée sur la carte.'], tax_id: ['SIREN (France) ou NIF (Espagne)', 'Imprimé sur la carte. Vous pouvez aussi indiquer le SIRET.'], siret: ['SIRET (facultatif, France uniquement)'], vat: ['N° de TVA intracommunautaire (facultatif)', 'Par exemple : FR32123456789.'], einvoice: ['Adresse de facturation électronique (facultatif, France uniquement)', 'Ce n’est pas un e-mail : c’est souvent le SIREN, parfois avec un suffixe. Votre plateforme agréée vous l’indique.'], tax_address: ['Adresse de facturation (numéro et rue)'], tax_email: ['E-mail pour les factures (facultatif)'], employee: ['Prénom ou nom du salarié (facultatif)'], reference: ['Référence à indiquer sur la facture (facultatif)', 'Par exemple un centre de coût : AE-04.'],
        specialty: ['Spécialité', 'Par exemple : Psychologue · Lyon'], event: ['Nom de l’événement'], date: ['Date de l’événement'],
        notes: ['Notes pour nous (facultatif)'],
      },
      urlFor: { reservas: 'Lien de votre page de réservation', redes: 'Nom du compte ou lien du profil', citas: 'Lien de votre page de prise de rendez-vous', evento: 'Lien ouvert par la carte (album, programme, plan d’accès…)', propinas: 'Lien de paiement du serveur (Sumeria, PayPal.me, Revolut…)' },
      nameFor: { propinas: 'Prénom du serveur (facultatif, pour reconnaître la carte)' },
      photoPick: 'Choisir une photo', photoChange: 'Changer la photo', photoRemove: 'Retirer',
      each: 'l’unité', shippingIncl: 'Livraison incluse', total: 'Total', qty: 'Quantité', pay: 'Passer au paiement', paying: 'Préparation du paiement…',
      edit: 'Modifier la commande', customNote: 'Après le paiement, nous vous enverrons la maquette par e-mail. Pour le logo, répondez à cet e-mail avec un SVG, PDF ou PNG de bonne qualité.',
      errors: { generic: 'Nous n’avons pas pu préparer le paiement. Réessayez ou écrivez-nous à contact@fonotap.com.', missing: 'Vérifiez les champs signalés.', config: 'Le paiement n’est pas encore activé sur ce site.',
        zone: 'Pour l’instant, nous livrons uniquement la France métropolitaine, l’Espagne péninsulaire et les Baléares. Pas de livraison en outre-mer, aux Canaries, à Ceuta ni à Melilla.',
        postal: 'Indiquez un code postal à 5 chiffres.', blocked: 'L’un des liens ne peut pas être utilisé sur une carte Fonotap (par exemple les raccourcisseurs comme bit.ly). Indiquez le lien complet.',
        many: 'Trop de tentatives d’affilée. Patientez quelques minutes avant de réessayer.',
        photo: 'Nous n’avons pas pu utiliser cette photo. Essayez-en une autre (JPG ou PNG) ou continuez sans photo.',
        photoUpload: 'Nous n’avons pas pu enregistrer la photo. Réessayez ou continuez sans photo.',
        visitaEmpty: 'Remplissez au moins une information de la carte de visite (par exemple votre nom ou votre téléphone).',
        social: 'Vérifiez les réseaux sociaux : indiquez l’identifiant (@exemple) ou le lien du profil de chaque réseau.',
        taxId: 'Vérifiez le SIREN ou le NIF : un chiffre ou une lettre ne correspond pas.', siret: 'Vérifiez le SIRET : il doit avoir 14 chiffres et commencer par votre SIREN.', vat: 'Vérifiez le n° de TVA : il doit correspondre au SIREN ou au NIF de l’entreprise.', einvoice: 'Vérifiez l’adresse de facturation électronique : elle doit commencer par le SIREN de l’entreprise.', companyPostal: 'Vérifiez le code postal de l’entreprise : 5 chiffres.',
        url: 'Vérifiez le lien de prise de rendez-vous : il doit s’agir d’une adresse web complète.', email: 'Vérifiez l’e-mail : il doit avoir la forme nom@domaine.fr.', website: 'Vérifiez le site web : il doit s’agir d’une adresse comme www.votre-entreprise.fr.' },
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
    // staff: solo en el kit por empleado (P[producto].staff), y ahí es obligatorio.
    resenas: [['staff', 'text', 0], ['google', 'text', 1], ['format', 'select', 0, 'formats']],
    wifi: [['ssid', 'text', 1], ['password', 'text', 1], ['security', 'select', 0, 'securities']],
    whatsapp: [['phone', 'tel', 1], ['message', 'text', 0]],
    reservas: [['url', 'url', 1]],
    redes: [['network', 'select', 0, 'networks'], ['url', 'text', 1]],
    // Tarjeta de visita: lo que muestra su página /t/<código> y lo que lleva el contacto (vCard).
    // Todo opcional: la página solo muestra lo que el cliente rellena (el servidor pide al menos un dato).
    visita: [['intro', 'heading'], ['photo', 'photo', 0], ['first_name', 'text', 0, null, 'given-name'], ['last_name', 'text', 0, null, 'family-name'],
      ['role', 'text', 0, null, 'organization-title', 'position'], ['company', 'text', 0, null, 'organization'], ['email', 'email', 0, null, 'email'],
      ['phone', 'tel', 0, null, 'tel', 'mobile'], ['phone2', 'tel', 0], ['website', 'url', 0, null, 'url'],
      ['address', 'text', 0, null, 'address-line1'], ['postal_code', 'text', 0, null, 'postal-code'], ['city', 'text', 0, null, 'address-level2'], ['country', 'text', 0, null, 'country-name'],
      ['social', 'heading'], ['linkedin', 'text', 0], ['x', 'text', 0], ['instagram', 'text', 0], ['facebook', 'text', 0], ['tiktok', 'text', 0], ['youtube', 'text', 0],
      ['booking', 'heading'], ['booking_url', 'url', 0]],
    citas: [['name', 'text', 1], ['specialty', 'text', 1], ['url', 'url', 1]],
    // Facturación: en los lotes (P[producto].shared) los datos de la empresa solo se piden en la primera tarjeta.
    factura: [['company_h', 'heading'], ['tax_country', 'select', 1, 'countries'], ['company', 'text', 1, null, 'organization', 'tax_company'], ['tax_id', 'text', 1], ['siret', 'text', 0], ['vat', 'text', 0], ['einvoice', 'text', 0],
      ['address', 'text', 1, null, 'address-line1', 'tax_address'], ['postal_code', 'text', 1, null, 'postal-code'], ['city', 'text', 1, null, 'address-level2'], ['email', 'email', 0, null, null, 'tax_email'],
      ['holder_h', 'heading'], ['employee', 'text', 0], ['reference', 'text', 0]],
    evento: [['event', 'text', 1], ['date', 'date', 1], ['url', 'url', 1]],
    propinas: [['url', 'url', 1], ['name', 'text', 0]],
  };
  const HAS_COLOR = (product, use) => !P[product].custom && !['resenas', 'evento', 'factura'].includes(use);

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

  // Si el producto llega elegido desde otra página (?pack=…), no se vuelven a enseñar todas las opciones:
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

  // Foto de la tarjeta de visita: se recorta en cuadrado y se convierte a JPEG en el navegador
  // (600 × 600 px, unos 60 kB). El servidor comprueba que es un JPEG y la sube al almacenamiento.
  const photos = [];
  async function squareJpeg(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      if (!side) throw new Error('photo');
      const size = Math.min(600, side);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size); // PNG con transparencia: fondo blanco
      ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      for (const q of [0.85, 0.7, 0.55]) {
        const data = canvas.toDataURL('image/jpeg', q);
        if (data.length < 500000) return data;
      }
      throw new Error('photo');
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function photoNode(cardIdx) {
    const [label, hint] = T.fields.photo;
    const id = `c${cardIdx}-photo`;
    const preview = el('span', { class: 'photo-preview', 'aria-hidden': 'true' });
    const input = el('input', { id, type: 'file', accept: 'image/*', class: 'photo-input' });
    const pick = el('label', { class: 'ft-btn ft-btn-sm', for: id });
    const remove = el('button', { class: 'ft-btn-link', type: 'button', text: T.photoRemove });
    const error = el('small', { class: 'order-error', role: 'alert', hidden: '' });
    const paint = () => {
      const data = photos[cardIdx];
      preview.style.backgroundImage = data ? `url("${data}")` : '';
      preview.classList.toggle('has-photo', Boolean(data));
      pick.textContent = data ? T.photoChange : T.photoPick;
      remove.hidden = !data;
    };
    input.addEventListener('change', async () => {
      error.hidden = true;
      const file = input.files && input.files[0];
      if (!file) return;
      try { photos[cardIdx] = await squareJpeg(file); } catch { photos[cardIdx] = null; error.textContent = T.errors.photo; error.hidden = false; }
      input.value = '';
      paint();
    });
    remove.addEventListener('click', () => { photos[cardIdx] = null; paint(); });
    paint();
    return el('div', { class: 'photo-field' }, el('span', { class: 'photo-label', text: label }),
      el('div', { class: 'photo-row' }, preview, el('div', { class: 'photo-actions' }, input, pick, remove)),
      el('small', { class: 'ft-hint', text: hint }), error);
  }

  function fieldNode(cardIdx, use, [name, type, required, optionsKey, autocomplete, labelKey]) {
    if (type === 'photo') return photoNode(cardIdx);
    if (type === 'heading') {
      const [title, text] = T.fields[name];
      return el('div', { class: 'order-subhead' }, el('h3', { text: title }), text ? el('small', { class: 'ft-hint', text }) : null);
    }
    const [label, hint] = T.fields[labelKey || name];
    const id = `c${cardIdx}-${use}-${name}`;
    const shownLabel = name === 'url' && T.urlFor[use] ? T.urlFor[use] : (name === 'name' && T.nameFor[use]) || label;
    let input;
    if (type === 'select') {
      input = el('select', { id, name });
      Object.entries(T.fields[optionsKey]).forEach(([v, t]) => input.append(el('option', { value: v, text: t })));
    } else {
      input = el('input', { id, name, type, required: required ? '' : false, maxlength: '300',
        autocomplete: name === 'password' || name === 'ssid' ? 'off' : autocomplete || false });
    }
    const prev = state.cards[cardIdx]?.data?.[name];
    if (prev) input.value = prev;
    else if (name === 'tax_country') input.value = lang === 'fr' ? 'FR' : 'ES';
    return el('label', {}, shownLabel, input, hint ? el('small', { class: 'ft-hint', text: hint }) : null);
  }

  // Campos de cada empleado; los demás de «factura» son de la empresa.
  const HOLDER = ['holder_h', 'employee', 'reference'];
  // SIRET y dirección electrónica solo existen para empresas francesas.
  function toggleFrench(box) {
    const country = box.querySelector('[name=tax_country]');
    if (!country) return;
    const paint = () => ['siret', 'einvoice'].forEach((n) => {
      const input = box.querySelector(`[name=${n}]`);
      input.closest('label').hidden = country.value !== 'FR';
      input.disabled = country.value !== 'FR';
    });
    country.addEventListener('change', paint);
    paint();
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
        sel.addEventListener('change', () => { collect(); state.cards[i] = { use: sel.value, data: {} }; photos[i] = null; renderCards(); });
        box.append(el('label', {}, T.use, sel));
      }
      // «Contacto en el chip» no tiene página: sin foto.
      FIELDS[use].filter((f) => !(f[1] === 'photo' && spec.variant === 'chip') && !(f[0] === 'staff' && !spec.staff) && !(spec.shared && i > 0 && !HOLDER.includes(f[0])))
        .map((f) => (f[0] === 'staff' ? ['staff', 'text', 1] : f)).forEach((f) => box.append(fieldNode(i, use, f)));
      if (use === 'visita') box.append(fieldNode(i, use, ['printed', 'heading']));
      if (HAS_COLOR(product, use)) {
        const sel = el('select', { name: 'color', id: `c${i}-color` });
        Object.entries(T.colors).forEach(([v, t]) => sel.append(el('option', { value: v, text: t })));
        if (saved.data?.color) sel.value = saved.data.color;
        box.append(el('label', {}, T.color, sel));
      }
      if (!(spec.shared && i > 0)) box.append(fieldNode(i, use, ['notes', 'text', 0]));
      if (use === 'factura') toggleFrench(box);
      box.dataset.use = use;
      if (spec.shared && i === 0) cardsBox.append(el('p', { class: 'note', text: T.shared }));
      cardsBox.append(box);
    }
    customNote.hidden = !spec.custom;
    if (spec.staff) copyGoogleLink();
    updateSummary();
  }

  // Kit por empleado: todas las tarjetas suelen llevar la misma ficha de Google. Lo que se escribe en la
  // primera se copia en las demás mientras sigan vacías o iguales a lo que se copió antes.
  function copyGoogleLink() {
    const inputs = [...cardsBox.querySelectorAll('input[name=google]')];
    const first = inputs[0];
    if (!first) return;
    let last = first.value;
    first.addEventListener('input', () => {
      inputs.slice(1).forEach((inp) => { if (!inp.value || inp.value === last) inp.value = first.value; });
      last = first.value;
    });
  }

  function collect() {
    state.cards = [...cardsBox.querySelectorAll('[data-card]')].map((box) => {
      const data = {};
      box.querySelectorAll('input,select').forEach((inp) => { if (inp.name && inp.name !== 'use' && !inp.disabled && inp.type !== 'file' && inp.value.trim()) data[inp.name] = inp.value.trim(); });
      return { use: box.dataset.use, data };
    });
    return state.cards;
  }

  // Lotes de facturación: cada tarjeta viaja con los datos de la empresa de la primera.
  function shareCompany(cards) {
    if (!P[form.elements.product.value].shared) return cards;
    const { employee, reference, notes, ...company } = cards[0].data;
    return cards.map((c, i) => (i === 0 ? c : { ...c, data: { ...company, ...c.data } }));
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
    if (e.target.name === 'product') { collect(); state.cards = []; photos.length = 0; renderCards(); }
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
        cards: shareCompany(collect()).map((c, i) => (c.use === 'visita' && photos[i] ? { ...c, photo: photos[i] } : c)), email: form.elements.email.value.trim(), business: form.elements.business.value.trim(),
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
      const known = { config: T.errors.config, shipping_zone: T.errors.zone, shipping_country: T.errors.zone, invalid_postal_code: T.errors.postal, blocked_destination: T.errors.blocked, too_many_requests: T.errors.many,
        invalid_photo: T.errors.photo, photo_too_large: T.errors.photo, photo_upload_failed: T.errors.photoUpload,
        invalid_linkedin: T.errors.social, invalid_x: T.errors.social, invalid_instagram: T.errors.social, invalid_facebook: T.errors.social,
        invalid_tiktok: T.errors.social, invalid_youtube: T.errors.social, invalid_booking_url: T.errors.url, invalid_website: T.errors.website, missing_visita_data: T.errors.visitaEmpty, missing_staff: T.errors.missing, invalid_tax_id: T.errors.taxId, invalid_company_postal: T.errors.companyPostal, invalid_siret: T.errors.siret, invalid_vat: T.errors.vat, invalid_einvoice: T.errors.einvoice, invalid_url: T.errors.url, invalid_email: T.errors.email };
      errorBox.textContent = known[err.message] || T.errors.generic;
      errorBox.hidden = false;
      payBtn.disabled = false; payBtn.textContent = T.pay;
    }
  }

  form.addEventListener('submit', startPayment);
  root.querySelector('[data-edit]').addEventListener('click', () => location.reload());
  renderCards();
})();
