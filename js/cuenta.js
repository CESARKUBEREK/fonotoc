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
      uses: { resenas: 'Tarjeta de reseñas', wifi: 'Tarjeta Wi‑Fi', whatsapp: 'Tarjeta WhatsApp', reservas: 'Tarjeta de reservas', redes: 'Tarjeta de redes', visita: 'Tarjeta de visita', citas: 'Tarjeta de citas', evento: 'Tarjetas para evento', factura: 'Tarjeta de facturación', propinas: 'Tarjeta de propinas' },
      scans: (n) => n === 1 ? '1 lectura' : `${n} lecturas`, opens: 'Abre', open: 'Abrir', back: '← Mis tarjetas', units: (n) => `${n} unidades iguales`,
      editTitle: 'Cambiar el destino', save: 'Guardar', saving: 'Guardando…', saved: 'Guardado. La tarjeta ya abre el destino nuevo.',
      ownPage: 'Ver mi ficha', fromOrder: 'Del pedido',
      contacts: {
        title: 'Contactos recibidos', lead: 'Las personas que le dejaron sus datos con «Enviar mis datos» en su tarjeta de visita. También le llegan por email. Se borran solos a los 12 meses.',
        link: 'Contactos recibidos', linkHint: 'Quién le dejó sus datos desde su tarjeta', back: '← Mi espacio cliente',
        none: 'Todavía no ha recibido ninguno. Cuando alguien toque «Enviar mis datos» en su tarjeta, aparecerá aquí.',
        csv: 'Descargar todos (Excel, CSV)', vcf: 'Guardar todos en el teléfono (.vcf)', save: 'Guardar contacto', del: 'Borrar',
        confirm: '¿Borrar este contacto? No se puede deshacer.', via: 'Desde', loading: 'Cargando…',
      },
      fixed: {
        wifi: 'La red y la clave van grabadas en el chip y en el QR, no pasan por nuestra web. Si cambia la clave, puede regrabar el chip siguiendo la guía o pedirnos una tarjeta nueva por 9,90 €.',
        visita: 'Su contacto va grabado en el chip y en el QR («contacto en el chip»), no pasa por nuestra web. Para cambiarlo, siga la guía o pídanos una tarjeta nueva por 9,90 €.',
      },
      guide: 'Ver la guía', guideHref: 'cambiar-datos-tarjeta-contacto.html',
      invalid: { invalid_url: 'Revise el enlace: debe ser una dirección web completa.', missing: 'Complete los campos obligatorios.',
        missing_visita_data: 'Deje al menos un dato: su página no puede quedar vacía.',
        social: 'Revise las redes sociales: ponga el usuario (@ejemplo) o el enlace del perfil de cada red.',
        invalid_email: 'Revise el email: debe tener la forma nombre@dominio.com.',
        invalid_tax_id: 'Revise el NIF o el SIREN: alguna cifra o letra no es correcta.', invalid_siret: 'Revise el SIRET: debe tener 14 cifras y empezar por su SIREN.', invalid_vat: 'Revise el NIF-IVA: debe corresponder al NIF o al SIREN de la empresa.', invalid_einvoice: 'Revise la dirección de facturación electrónica: debe empezar por el SIREN de la empresa.', invalid_company_postal: 'Revise el código postal de la empresa: deben ser 5 cifras.',
        photo: 'No hemos podido usar esa foto. Pruebe con otra (JPG o PNG).' },
      editTitleVisita: 'Mis datos', visitaHint: 'Su página solo muestra lo que rellene aquí.', savedVisita: 'Guardado. Su página ya muestra los datos nuevos.',
      photoPick: 'Elegir foto', photoChange: 'Cambiar foto', photoRemove: 'Quitar foto',
      fields: {
        google: 'Enlace de su ficha de Google (o nombre del negocio y ciudad)', format: null,
        phone: 'Teléfono, con prefijo', message: 'Mensaje inicial (opcional)', url: 'Enlace', network: 'Red',
        name: 'Nombre y apellidos', role: 'Cargo (opcional)', company: 'Empresa (opcional)', email: 'Email (opcional)', web: 'Web (opcional)',
        first_name: 'Nombre', last_name: 'Apellido', photo: 'Foto', position: 'Puesto', mobile: 'Móvil, con prefijo',
        phone2: 'Teléfono fijo', website: 'Web', address: 'Dirección (calle y número)', postal_code: 'Código postal', city: 'Ciudad', country: 'País',
        social: 'Redes sociales', linkedin: 'LinkedIn', x: 'X (Twitter)', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube',
        booking: 'Citas', booking_url: 'Enlace para pedir cita',
        exchange_h: 'Intercambio de contacto',
        exchange: 'Mostrar «Enviar mis datos»: quien abre la tarjeta puede dejarle su nombre, email y teléfono. Le llegan por email, al de la tarjeta o, si no tiene, al de su cuenta.',
        other_label: 'Nombre del otro enlace (opcional)', other_url: 'Otro enlace (opcional)',
        company_h: 'Datos de la empresa', holder_h: 'El empleado', off_h: 'Estado', tax_country: 'País de la empresa', tax_company: 'Razón social', tax_id: 'NIF (España) o SIREN (Francia)', siret: 'SIRET (opcional, solo Francia)', vat: 'NIF-IVA intracomunitario (opcional)', einvoice: 'Dirección de facturación electrónica (opcional, solo Francia)', tax_address: 'Domicilio fiscal (calle y número)', tax_email: 'Email para facturas (opcional)', employee: 'Nombre del empleado (opcional)', reference: 'Referencia para la factura (opcional)',
        on: 'Tarjeta activa. Desmárquela si el empleado se va o la pierde: dejará de mostrar los datos.',
        specialty: 'Especialidad', event: 'Nombre del evento', date: 'Fecha del evento',
      },
      urlFor: { reservas: 'Enlace de su página de reservas', redes: 'Usuario o enlace del perfil', citas: 'Enlace de su página de citas', evento: 'Enlace que abre la tarjeta', propinas: 'Enlace de pago (Mercado Pago, PayPal.me, Revolut, Sumeria…)' },
      nameFor: { propinas: 'Nombre del camarero (solo lo ve usted)' },
      invoice: { title: 'Datos de facturación', saved: 'Guardado. La página ya muestra los datos nuevos.', view: 'Ver la página', off: 'Desactivada', countries: { ES: 'España', FR: 'Francia' },
        all: (n) => `Actualizar también los datos de la empresa en ${n === 1 ? 'la otra tarjeta' : `las otras ${n} tarjetas`}`, partial: 'Guardado, pero alguna de las otras tarjetas no se ha actualizado. Vuelva a guardar.',
        printed: 'La razón social, el NIF o SIREN y el nombre del empleado van impresos: si cambian, la página se actualiza, pero hace falta una tarjeta nueva. Escríbanos a contact@fonotap.com.' },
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
      uses: { resenas: 'Carte d’avis', wifi: 'Carte Wi‑Fi', whatsapp: 'Carte WhatsApp', reservas: 'Carte de réservation', redes: 'Carte réseaux sociaux', visita: 'Carte de visite', citas: 'Carte de rendez-vous', evento: 'Cartes pour événement', factura: 'Carte de facturation', propinas: 'Carte pourboires' },
      scans: (n) => n === 1 ? '1 lecture' : `${n} lectures`, opens: 'Ouvre', open: 'Ouvrir', back: '← Mes cartes', units: (n) => `${n} unités identiques`,
      editTitle: 'Changer la destination', save: 'Enregistrer', saving: 'Enregistrement…', saved: 'Enregistré. La carte ouvre déjà la nouvelle destination.',
      ownPage: 'Voir ma fiche', fromOrder: 'Commande',
      contacts: {
        title: 'Contacts reçus', lead: 'Les personnes qui vous ont laissé leurs coordonnées avec « Envoyer mes coordonnées » sur votre carte de visite. Vous les recevez aussi par e-mail. Ils sont effacés automatiquement après 12 mois.',
        link: 'Contacts reçus', linkHint: 'Qui vous a laissé ses coordonnées depuis votre carte', back: '← Mon espace client',
        none: 'Vous n’en avez pas encore reçu. Quand quelqu’un touchera « Envoyer mes coordonnées » sur votre carte, il apparaîtra ici.',
        csv: 'Tout télécharger (Excel, CSV)', vcf: 'Tout enregistrer sur le téléphone (.vcf)', save: 'Enregistrer le contact', del: 'Supprimer',
        confirm: 'Supprimer ce contact ? Cette action est définitive.', via: 'Depuis', loading: 'Chargement…',
      },
      fixed: {
        wifi: 'Le réseau et le mot de passe sont enregistrés dans la puce et le QR, sans passer par notre site. S’il change, vous pouvez réécrire la puce avec le guide ou nous demander une nouvelle carte pour 9,90 €.',
        visita: 'Votre contact est enregistré dans la puce et le QR (« contact dans la puce »), sans passer par notre site. Pour le modifier, suivez le guide ou demandez-nous une nouvelle carte pour 9,90 €.',
      },
      guide: 'Voir le guide', guideHref: 'modifier-carte-contact.html',
      invalid: { invalid_url: 'Vérifiez le lien : il doit s’agir d’une adresse web complète.', missing: 'Remplissez les champs obligatoires.',
        missing_visita_data: 'Gardez au moins une information : votre page ne peut pas être vide.',
        social: 'Vérifiez les réseaux sociaux : indiquez l’identifiant (@exemple) ou le lien du profil de chaque réseau.',
        invalid_email: 'Vérifiez l’e-mail : il doit avoir la forme nom@domaine.fr.',
        invalid_tax_id: 'Vérifiez le SIREN ou le NIF : un chiffre ou une lettre ne correspond pas.', invalid_siret: 'Vérifiez le SIRET : il doit avoir 14 chiffres et commencer par votre SIREN.', invalid_vat: 'Vérifiez le n° de TVA : il doit correspondre au SIREN ou au NIF de l’entreprise.', invalid_einvoice: 'Vérifiez l’adresse de facturation électronique : elle doit commencer par le SIREN de l’entreprise.', invalid_company_postal: 'Vérifiez le code postal de l’entreprise : 5 chiffres.',
        photo: 'Nous n’avons pas pu utiliser cette photo. Essayez-en une autre (JPG ou PNG).' },
      editTitleVisita: 'Mes coordonnées', visitaHint: 'Votre page ne montre que ce que vous remplissez ici.', savedVisita: 'Enregistré. Votre page affiche déjà les nouvelles coordonnées.',
      photoPick: 'Choisir une photo', photoChange: 'Changer la photo', photoRemove: 'Retirer la photo',
      fields: {
        google: 'Lien de votre fiche Google (ou nom de l’établissement et ville)', format: null,
        phone: 'Téléphone, avec l’indicatif', message: 'Premier message (facultatif)', url: 'Lien', network: 'Réseau',
        name: 'Prénom et nom', role: 'Fonction (facultatif)', company: 'Entreprise (facultatif)', email: 'E-mail (facultatif)', web: 'Site web (facultatif)',
        first_name: 'Prénom', last_name: 'Nom', photo: 'Photo', position: 'Poste', mobile: 'Mobile, avec l’indicatif',
        phone2: 'Téléphone fixe', website: 'Site web', address: 'Adresse (numéro et rue)', postal_code: 'Code postal', city: 'Ville', country: 'Pays',
        social: 'Réseaux sociaux', linkedin: 'LinkedIn', x: 'X (Twitter)', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube',
        booking: 'Rendez-vous', booking_url: 'Lien de prise de rendez-vous',
        exchange_h: 'Échange de contact',
        exchange: 'Afficher « Envoyer mes coordonnées » : la personne qui ouvre la carte peut vous laisser son nom, son e-mail et son téléphone. Vous les recevez par e-mail, à l’adresse de la carte ou, à défaut, à celle de votre compte.',
        other_label: 'Nom de l’autre lien (facultatif)', other_url: 'Autre lien (facultatif)',
        company_h: 'Coordonnées de l’entreprise', holder_h: 'Le salarié', off_h: 'État', tax_country: 'Pays de l’entreprise', tax_company: 'Raison sociale', tax_id: 'SIREN (France) ou NIF (Espagne)', siret: 'SIRET (facultatif, France uniquement)', vat: 'N° de TVA intracommunautaire (facultatif)', einvoice: 'Adresse de facturation électronique (facultatif, France uniquement)', tax_address: 'Adresse de facturation (numéro et rue)', tax_email: 'E-mail pour les factures (facultatif)', employee: 'Prénom ou nom du salarié (facultatif)', reference: 'Référence à indiquer sur la facture (facultatif)',
        on: 'Carte active. Décochez si le salarié part ou perd sa carte : elle n’affichera plus les données.',
        specialty: 'Spécialité', event: 'Nom de l’événement', date: 'Date de l’événement',
      },
      urlFor: { reservas: 'Lien de votre page de réservation', redes: 'Nom du compte ou lien du profil', citas: 'Lien de votre page de rendez-vous', evento: 'Lien ouvert par la carte', propinas: 'Lien de paiement (Sumeria, PayPal.me, Revolut…)' },
      nameFor: { propinas: 'Prénom du serveur (visible par vous seul)' },
      invoice: { title: 'Coordonnées de facturation', saved: 'Enregistré. La page affiche déjà les nouvelles données.', view: 'Voir la page', off: 'Désactivée', countries: { FR: 'France', ES: 'Espagne' },
        all: (n) => `Mettre aussi à jour les données de l’entreprise sur ${n === 1 ? 'l’autre carte' : `les ${n} autres cartes`}`, partial: 'Enregistré, mais certaines des autres cartes n’ont pas été mises à jour. Enregistrez à nouveau.',
        printed: 'La raison sociale, le SIREN ou le NIF et le nom du salarié sont imprimés : s’ils changent, la page est mise à jour, mais il faut une nouvelle carte. Écrivez-nous à contact@fonotap.com.' },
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
      ['email', 'email', 0], ['phone', 'tel', 0, 'mobile'], ['phone2', 'tel', 0],
      ['website', 'url', 0], ['address', 'text', 0], ['postal_code', 'text', 0], ['city', 'text', 0], ['country', 'text', 0],
      ['social', 'heading'], ['linkedin', 'text', 0], ['x', 'text', 0], ['instagram', 'text', 0], ['facebook', 'text', 0], ['tiktok', 'text', 0], ['youtube', 'text', 0],
      ['booking', 'heading'], ['booking_url', 'url', 0],
      ['exchange_h', 'heading'], ['exchange', 'check', 0]],
    factura: [['company_h', 'heading'], ['tax_country', 'select', 1], ['company', 'text', 1, 'tax_company'], ['tax_id', 'text', 1], ['siret', 'text', 0], ['vat', 'text', 0], ['einvoice', 'text', 0],
      ['address', 'text', 1, 'tax_address'], ['postal_code', 'text', 1], ['city', 'text', 1], ['email', 'email', 0, 'tax_email'],
      ['holder_h', 'heading'], ['employee', 'text', 0], ['reference', 'text', 0], ['off_h', 'heading'], ['on', 'check', 0]],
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
  const show = (...nodes) => { root.replaceChildren(...nodes.filter((n) => n != null && n !== false)); window.scrollTo(0, 0); };

  let account = null;

  // ---------- Fonotap Pro ----------
  const PRICE = { pro_mensual: root.dataset.proMes || '9,90 €', pro_anual: root.dataset.proAnio || '99 €',
    pro10_mensual: root.dataset.pro10Mes || '18 €', pro10_anual: root.dataset.pro10Anio || '180 €' };
  // Cuotas: hasta 5 o hasta 10 tarjetas (lib/pro.js).
  const TIERS = [[5, 'pro_mensual', 'pro_anual'], [10, 'pro10_mensual', 'pro10_anual']];
  const P = {
    es: {
      title: 'Fonotap Pro', lead: 'Vea cuántas lecturas consigue cada tarjeta y cada empleado, reciba un aviso si una se queda parada, cambie el destino según la hora y tenga una página para su negocio.',
      features: ['Lecturas por día, hora, NFC o QR y tipo de teléfono', 'Lecturas de cada empleado con Fonotap Equipo', 'Resumen por email los lunes y aviso si una tarjeta de reseñas lleva 7 días sin uso', 'Destino según la hora: menú del día, carta, reservas…', 'Mini-página del negocio en fonotap.com/n/…'],
      trial: 'Probar 1 mes gratis', trialNote: 'Sin tarjeta y sin cobro automático: al terminar, usted decide.',
      monthly: (p) => `${p} al mes`, yearly: (p) => `${p} al año`, yearlyNote: 'Al año, dos meses gratis.', upTo: (n) => `Hasta ${n} tarjetas`,
      over: (n, max) => `Su cuota cubre ${max} tarjetas y tiene ${n}.`, toTier: (n, p) => `Pasar a ${n} tarjetas: ${p}`,
      upConfirm: (p) => `Su cuota pasará a ${p}. Se cobra ahora solo la diferencia de lo que queda de periodo. ¿Continuar?`,
      downConfirm: (p) => `Su cuota pasará a ${p}. La diferencia de este periodo se descuenta en la próxima factura. ¿Continuar?`,
      many: (n) => `Tiene ${n} tarjetas. Para más de 10, le preparamos un presupuesto.`, quote: 'Pedir presupuesto', quoteUrl: 'para-empresas.html#presupuesto',
      mailsTitle: 'Emails', mailWeekly: 'Resumen semanal, los lunes', mailAlerts: 'Aviso si una tarjeta de reseñas lleva 7 días sin uso', mailSaved: 'Guardado.',
      guide: 'Guía para el equipo', guideUrl: 'guia-equipo-resenas.html', optional: 'Opcional y sin permanencia. Sus tarjetas funcionan igual sin Pro.',
      going: 'Abriendo el pago…', manage: 'Gestionar la suscripción', stats: 'Ver estadísticas', page: 'Mi mini-página',
      st: { trial: (d) => `Prueba gratis hasta el ${d}`, active: (d) => d ? `Activo · se renueva el ${d}` : 'Activo', canceling: (d) => `Activo hasta el ${d} · no se renovará`,
        past_due: 'Pago pendiente: actualice su tarjeta para no perder Pro', canceled: 'Pro cancelado' },
      subscribe: 'Contratar Pro', thanks: 'Gracias. Pro se activa en unos segundos.',
      statsTitle: 'Estadísticas', range: { 7: '7 días', 30: '30 días', 90: '3 meses', 365: '12 meses' },
      total: 'Lecturas', channel: { nfc: 'Con NFC', qr: 'Con el QR', desconocido: 'Sin distinguir' }, device: { ios: 'iPhone', android: 'Android', otro: 'Otros' },
      byDay: 'Lecturas por día', byHour: 'Por hora del día (hora de Francia y España)', byCard: 'Por tarjeta y por empleado', noData: 'Todavía no hay lecturas en este periodo.',
      channelNote: 'Las tarjetas grabadas antes de Pro no distinguen NFC y QR: cuentan como «sin distinguir».',
      card: 'Tarjeta', reads: 'Lecturas',
      schedTitle: 'Destino según la hora', schedLead: 'En estas franjas la tarjeta abre otro destino; fuera de ellas, el de siempre. Hora de Francia y España.',
      schedPromo: 'Con Fonotap Pro, esta tarjeta puede abrir un destino distinto según la hora: el menú del día a mediodía, la carta por la noche…',
      days: ['L', 'M', 'X', 'J', 'V', 'S', 'D'], daysLong: ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'],
      from: 'De', to: 'a', url: 'Abre', add: 'Añadir una franja', remove: 'Quitar', saveSched: 'Guardar las franjas', savedSched: 'Guardado. La tarjeta ya sigue estas franjas.',
      pendingSched: 'Destino nuevo: lo revisamos antes de usarlo; mientras, se muestra un aviso antes de salir.',
      pageTitle: 'Mi mini-página', pageLead: 'Una página sencilla para su negocio: horario, dirección, teléfono y botones para reservar o dejar una reseña.',
      pagePromo: 'Con Fonotap Pro tiene una mini-página para su negocio en fonotap.com/n/…, que puede abrir cualquiera de sus tarjetas.',
      f: { slug: 'Dirección de la página', name: 'Nombre del negocio', tagline: 'Frase corta (opcional)', hours: 'Horario (opcional)', address: 'Dirección (opcional)',
        phone: 'Teléfono (opcional)', whatsapp: 'WhatsApp (opcional)', email: 'Email (opcional)', review_url: 'Enlace para dejar una reseña en Google (opcional)',
        booking_url: 'Enlace para reservar (opcional)', menu_url: 'Enlace de la carta (opcional)', instagram_url: 'Instagram (opcional)',
        links: 'Otros enlaces (hasta 6)', label: 'Texto del botón', lang: 'Idioma de la página', published: 'Publicada (visible para todos)' },
      langs: { es: 'Español', fr: 'Francés' }, useReview: 'Usar el de mi tarjeta de reseñas', addLink: 'Añadir un enlace',
      savePage: 'Guardar la página', savedPage: 'Guardado.', viewPage: 'Ver mi página', views: (n) => n === 1 ? '1 visita' : `${n} visitas`,
      pageHint: 'Para que una tarjeta la abra, ponga esta dirección como destino de la tarjeta.',
      err: { slug_taken: 'Esa dirección ya la usa otro negocio. Pruebe otra.', invalid_slug: 'La dirección solo puede tener letras sin acentos, números y guiones (3 a 40).',
        missing_name: 'Escriba el nombre del negocio.', invalid_url: 'Revise los enlaces: deben ser direcciones web completas.', invalid_email: 'Revise el email.',
        missing_label: 'Cada enlace necesita un texto.', blocked_destination: 'Uno de los enlaces no se puede usar en Fonotap.', invalid_time: 'Revise las horas.',
        missing_weekdays: 'Marque al menos un día en cada franja.', too_many: 'Como máximo 6.', not_pro: 'Esta función necesita Fonotap Pro.', trial_unavailable: 'La prueba gratis ya no está disponible para esta cuenta.',
        too_many_cards: 'Tiene más tarjetas de las que cubre esta cuota.', plan_unavailable: 'Esta cuota todavía no está disponible.', change_failed: 'No se pudo cobrar la diferencia, así que su cuota no ha cambiado. Revise su medio de pago en «Gestionar la suscripción».', change_unavailable: 'No se puede hacer este cambio desde aquí. Escríbanos y lo hacemos nosotros.' },
    },
    fr: {
      title: 'Fonotap Pro', lead: 'Voyez combien de lectures obtient chaque carte et chaque employé, recevez une alerte si l’une d’elles ne sert plus, changez la destination selon l’heure et ayez une page pour votre établissement.',
      features: ['Lectures par jour, heure, NFC ou QR et type de téléphone', 'Lectures de chaque employé avec Fonotap Équipe', 'Résumé par e-mail le lundi et alerte si une carte d’avis reste 7 jours sans utilisation', 'Destination selon l’heure : menu du jour, carte, réservations…', 'Mini-page de l’établissement sur fonotap.com/n/…'],
      trial: 'Essayer 1 mois gratuit', trialNote: 'Sans carte bancaire ni prélèvement automatique : à la fin, vous décidez.',
      monthly: (p) => `${p} par mois`, yearly: (p) => `${p} par an`, yearlyNote: 'À l’année, deux mois offerts.', upTo: (n) => `Jusqu’à ${n} cartes`,
      over: (n, max) => `Votre abonnement couvre ${max} cartes et vous en avez ${n}.`, toTier: (n, p) => `Passer à ${n} cartes : ${p}`,
      upConfirm: (p) => `Votre abonnement passera à ${p}. Seule la différence pour le reste de la période est prélevée maintenant. Continuer ?`,
      downConfirm: (p) => `Votre abonnement passera à ${p}. La différence pour cette période sera déduite de la prochaine facture. Continuer ?`,
      many: (n) => `Vous avez ${n} cartes. Au-delà de 10, nous vous préparons un devis.`, quote: 'Demander un devis', quoteUrl: 'entreprises.html#devis',
      mailsTitle: 'E-mails', mailWeekly: 'Résumé de la semaine, le lundi', mailAlerts: 'Alerte si une carte d’avis reste 7 jours sans utilisation', mailSaved: 'Enregistré.',
      guide: 'Guide pour l’équipe', guideUrl: 'guide-equipe-avis.html', optional: 'En option et sans engagement. Vos cartes fonctionnent de la même façon sans Pro.',
      going: 'Ouverture du paiement…', manage: 'Gérer l’abonnement', stats: 'Voir les statistiques', page: 'Ma mini-page',
      st: { trial: (d) => `Essai gratuit jusqu’au ${d}`, active: (d) => d ? `Actif · renouvelé le ${d}` : 'Actif', canceling: (d) => `Actif jusqu’au ${d} · ne sera pas renouvelé`,
        past_due: 'Paiement en attente : mettez à jour votre carte pour garder Pro', canceled: 'Pro résilié' },
      subscribe: 'S’abonner à Pro', thanks: 'Merci. Pro s’active dans quelques secondes.',
      statsTitle: 'Statistiques', range: { 7: '7 jours', 30: '30 jours', 90: '3 mois', 365: '12 mois' },
      total: 'Lectures', channel: { nfc: 'En NFC', qr: 'Avec le QR', desconocido: 'Non distinguées' }, device: { ios: 'iPhone', android: 'Android', otro: 'Autres' },
      byDay: 'Lectures par jour', byHour: 'Par heure de la journée (heure de Paris)', byCard: 'Par carte et par employé', noData: 'Pas encore de lecture sur cette période.',
      channelNote: 'Les cartes gravées avant Pro ne distinguent pas NFC et QR : elles comptent comme « non distinguées ».',
      card: 'Carte', reads: 'Lectures',
      schedTitle: 'Destination selon l’heure', schedLead: 'Pendant ces plages, la carte ouvre une autre destination ; en dehors, la destination habituelle. Heure de Paris.',
      schedPromo: 'Avec Fonotap Pro, cette carte peut ouvrir une destination différente selon l’heure : le menu du jour à midi, la carte le soir…',
      days: ['L', 'M', 'M', 'J', 'V', 'S', 'D'], daysLong: ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'],
      from: 'De', to: 'à', url: 'Ouvre', add: 'Ajouter une plage', remove: 'Retirer', saveSched: 'Enregistrer les plages', savedSched: 'Enregistré. La carte suit déjà ces plages.',
      pendingSched: 'Nouvelle destination : nous la vérifions avant de l’utiliser ; en attendant, un avertissement s’affiche avant de quitter le site.',
      pageTitle: 'Ma mini-page', pageLead: 'Une page simple pour votre établissement : horaires, adresse, téléphone et boutons pour réserver ou laisser un avis.',
      pagePromo: 'Avec Fonotap Pro, vous avez une mini-page pour votre établissement sur fonotap.com/n/…, que n’importe laquelle de vos cartes peut ouvrir.',
      f: { slug: 'Adresse de la page', name: 'Nom de l’établissement', tagline: 'Phrase courte (facultatif)', hours: 'Horaires (facultatif)', address: 'Adresse (facultatif)',
        phone: 'Téléphone (facultatif)', whatsapp: 'WhatsApp (facultatif)', email: 'E-mail (facultatif)', review_url: 'Lien pour laisser un avis Google (facultatif)',
        booking_url: 'Lien de réservation (facultatif)', menu_url: 'Lien de la carte (facultatif)', instagram_url: 'Instagram (facultatif)',
        links: 'Autres liens (6 au maximum)', label: 'Texte du bouton', lang: 'Langue de la page', published: 'Publiée (visible par tous)' },
      langs: { es: 'Espagnol', fr: 'Français' }, useReview: 'Utiliser celui de ma carte d’avis', addLink: 'Ajouter un lien',
      savePage: 'Enregistrer la page', savedPage: 'Enregistré.', viewPage: 'Voir ma page', views: (n) => n === 1 ? '1 visite' : `${n} visites`,
      pageHint: 'Pour qu’une carte l’ouvre, indiquez cette adresse comme destination de la carte.',
      err: { slug_taken: 'Cette adresse est déjà utilisée. Essayez-en une autre.', invalid_slug: 'L’adresse ne peut contenir que des lettres sans accent, des chiffres et des tirets (3 à 40).',
        missing_name: 'Indiquez le nom de l’établissement.', invalid_url: 'Vérifiez les liens : ce doivent être des adresses web complètes.', invalid_email: 'Vérifiez l’e-mail.',
        missing_label: 'Chaque lien a besoin d’un texte.', blocked_destination: 'L’un des liens ne peut pas être utilisé sur Fonotap.', invalid_time: 'Vérifiez les heures.',
        missing_weekdays: 'Cochez au moins un jour par plage.', too_many: '6 au maximum.', not_pro: 'Cette fonction nécessite Fonotap Pro.', trial_unavailable: 'L’essai gratuit n’est plus disponible pour ce compte.',
        too_many_cards: 'Vous avez plus de cartes que n’en couvre cet abonnement.', plan_unavailable: 'Cet abonnement n’est pas encore disponible.', change_failed: 'La différence n’a pas pu être prélevée : votre abonnement n’a pas changé. Vérifiez votre moyen de paiement dans « Gérer l’abonnement ».', change_unavailable: 'Ce changement n’est pas possible ici. Écrivez-nous et nous nous en chargeons.' },
    },
  }[lang];
  const errText = (code) => P.err[code] || T.error;
  let pro = null; // { status, stats }
  let statsDays = 30;

  async function loadPro(days = statsDays) {
    const r = await api(`/api/pro?days=${days}`);
    if (r.ok) { pro = r.data; statsDays = days; }
    return r;
  }

  function goCheckout(plan, btn, status) {
    return async () => {
      btn.disabled = true; const label = btn.textContent; btn.textContent = P.going;
      const r = await api('/api/pro', { action: 'checkout', plan, lang });
      if (r.ok && r.data.url) { location.href = r.data.url; return; }
      btn.disabled = false; btn.textContent = label; status.textContent = errText(r.data.error);
    };
  }

  function statusLine(s) {
    if (s.status === 'trial' && s.pro) return P.st.trial(day(s.trial_ends_at));
    if (s.status === 'active') return s.cancel_at_period_end && s.current_period_end ? P.st.canceling(day(s.current_period_end)) : P.st.active(s.current_period_end ? day(s.current_period_end) : '');
    if (s.status === 'past_due') return P.st.past_due;
    if (s.status === 'canceled') return P.st.canceled;
    return '';
  }

  // Recuadro de Pro: estado y accesos si lo tiene; si no, qué incluye, la prueba y los precios.
  function proBox() {
    if (!pro) return null;
    const s = pro.status;
    const status = el('p', { class: 'order-error', role: 'status' });
    const box = el('div', { class: 'card pro-box', id: 'pro-box' }, el('h2', { class: 'ft-h3', text: P.title }));
    // Sin s.cards (base sin la migración 20261216020000) solo se ofrece la cuota de 5.
    const tiers = typeof s.cards === 'number' ? TIERS.filter(([n]) => n >= s.cards) : TIERS.slice(0, 1);
    const quote = () => el('p', { class: 'pro-status' }, `${P.many(s.cards)} `, el('a', { href: P.quoteUrl, text: P.quote }));
    const buy = () => {
      if (!tiers.length) return quote();
      return el('div', { class: 'pro-tiers' }, tiers.map(([n, monthly, yearly], i) => {
        const m = el('button', { class: i ? 'ft-btn' : 'ft-btn ft-btn-primary', type: 'button', text: P.monthly(PRICE[monthly]) });
        const y = el('button', { class: 'ft-btn', type: 'button', text: P.yearly(PRICE[yearly]) });
        m.addEventListener('click', goCheckout(monthly, m, status));
        y.addEventListener('click', goCheckout(yearly, y, status));
        return el('div', { class: 'pro-tier', role: 'group', 'aria-label': P.upTo(n) }, el('b', { text: P.upTo(n) }), el('div', { class: 'pro-actions' }, m, y));
      }), el('small', { class: 'ft-hint', text: P.yearlyNote }));
    };
    // Con la suscripción activa: pasar de «hasta 5» a «hasta 10» o al revés, sin volver a pagar.
    const change = () => {
      const cur = TIERS.findIndex((t) => t.includes(s.plan));
      if (s.status !== 'active' || cur < 0 || typeof s.cards !== 'number') return null;
      const max = TIERS[cur][0], other = TIERS[1 - cur];
      const over = s.cards > max;
      if (s.cards > 10) return quote();
      if (other[0] < s.cards) return null;
      const yearly = s.plan === TIERS[cur][2];
      const price = (yearly ? P.yearly : P.monthly)(PRICE[other[yearly ? 2 : 1]]);
      const b = el('button', { class: over ? 'ft-btn ft-btn-primary' : 'ft-btn-link', type: 'button', text: P.toTier(other[0], price) });
      b.addEventListener('click', async () => {
        if (!window.confirm((other[0] > max ? P.upConfirm : P.downConfirm)(price))) return;
        b.disabled = true;
        const r = await api('/api/pro', { action: 'change', plan: other[yearly ? 2 : 1], lang });
        if (!r.ok) { b.disabled = false; status.textContent = errText(r.data.error); return; }
        await loadPro(); route();
      });
      return el('div', { class: 'pro-change' }, over ? el('p', { class: 'pro-status', text: P.over(s.cards, max) }) : null, b);
    };
    // Qué emails recibe.
    const mails = () => {
      if (typeof s.mail_weekly !== 'boolean') return null;
      const ok = el('small', { class: 'ft-hint', role: 'status' });
      const mk = (on) => { const i = el('input', { type: 'checkbox' }); i.checked = on; return i; };
      const weekly = mk(s.mail_weekly), alerts = mk(s.mail_alerts);
      const save = async (box) => {
        ok.textContent = '';
        const r = await api('/api/pro', { action: 'mails', weekly: weekly.checked, alerts: alerts.checked });
        if (!r.ok) { box.checked = !box.checked; ok.textContent = errText(r.data.error); return; }
        s.mail_weekly = weekly.checked; s.mail_alerts = alerts.checked; ok.textContent = P.mailSaved;
      };
      for (const i of [weekly, alerts]) i.addEventListener('change', () => save(i));
      return el('fieldset', { class: 'pro-mails' }, el('legend', { text: P.mailsTitle }),
        el('label', { class: 'pro-check' }, weekly, P.mailWeekly), el('label', { class: 'pro-check' }, alerts, P.mailAlerts), ok);
    };
    if (s.pro) {
      box.append(el('p', { class: 'pro-status', text: statusLine(s) }),
        el('div', { class: 'pro-actions' }, el('a', { class: 'ft-btn ft-btn-primary', href: '#pro', text: P.stats }), el('a', { class: 'ft-btn', href: '#pagina', text: P.page }), el('a', { class: 'ft-btn', href: P.guideUrl, text: P.guide })));
      if (s.status === 'trial') box.append(el('p', { class: 'ft-hint', text: P.subscribe }), buy());
      for (const part of [change(), mails()]) if (part) box.append(part);
    } else {
      box.append(el('p', { text: P.lead }), el('ul', { class: 'pro-features' }, P.features.map((f) => el('li', { text: f }))));
      if (s.status === 'canceled' || s.status === 'past_due') box.append(el('p', { class: 'pro-status', text: statusLine(s) }));
      if (s.trial_available) {
        const t = el('button', { class: 'ft-btn ft-btn-primary', type: 'button', text: P.trial });
        t.addEventListener('click', async () => {
          t.disabled = true;
          const r = await api('/api/pro', { action: 'trial', lang });
          if (!r.ok) { t.disabled = false; status.textContent = errText(r.data.error); return; }
          await loadPro(); location.hash = '#pro'; route();
        });
        box.append(el('div', { class: 'pro-actions' }, t), el('small', { class: 'ft-hint', text: P.trialNote }));
      }
      box.append(buy());
      box.append(el('small', { class: 'ft-hint', text: P.optional }));
    }
    if (s.has_customer) {
      const m = el('button', { class: 'ft-btn-link', type: 'button', text: P.manage });
      m.addEventListener('click', async () => {
        m.disabled = true;
        const r = await api('/api/pro', { action: 'portal', lang });
        if (r.ok && r.data.url) { location.href = r.data.url; return; }
        m.disabled = false; status.textContent = errText(r.data.error);
      });
      box.append(m);
    }
    box.append(status);
    return box;
  }

  // Barras simples en HTML (sin librerías: la CSP no deja cargar scripts de fuera).
  function bars(rows, labelOf) {
    const max = Math.max(1, ...rows.map((r) => r[1]));
    return el('div', { class: 'pro-bars', role: 'img', 'aria-label': rows.map((r) => `${labelOf(r[0])}: ${r[1]}`).join(', ') },
      rows.map(([k, n]) => el('div', { class: 'pro-bar', title: `${labelOf(k)}: ${n}` },
        el('span', { class: 'pro-bar-fill', style: `height:${Math.round((n / max) * 100)}%` }), el('small', { text: labelOf(k) }))));
  }

  function shareList(obj, names) {
    const total = Object.values(obj).reduce((a, b) => a + b, 0) || 1;
    return el('ul', { class: 'pro-share' }, Object.entries(names).filter(([k]) => obj[k]).map(([k, label]) =>
      el('li', {}, el('span', { text: label }), el('b', { text: `${obj[k]} · ${Math.round((obj[k] / total) * 100)} %` }))));
  }

  function statsView() {
    const back = el('a', { class: 'ft-btn-link', href: '#', text: T.back });
    if (!pro || !pro.status.pro) { show(back, el('h1', { class: 'ft-h1', text: P.title }), proBox()); return; }
    const st = pro.stats || { total: 0, by_day: [], by_hour: [], by_card: [], by_channel: {}, by_device: {} };
    const range = el('div', { class: 'pro-range', role: 'group' }, Object.entries(P.range).map(([d, label]) => {
      const b = el('button', { type: 'button', class: Number(d) === statsDays ? 'ft-btn ft-btn-sm ft-btn-primary' : 'ft-btn ft-btn-sm', text: label, 'aria-pressed': String(Number(d) === statsDays) });
      b.addEventListener('click', async () => { await loadPro(Number(d)); statsView(); });
      return b;
    }));
    // Días sin lecturas también, para que la serie no engañe.
    const days = [];
    const counts = Object.fromEntries(st.by_day.map(([d, n]) => [d, n]));
    for (let i = Math.min(statsDays, 90) - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
      days.push([d, counts[d] || 0]);
    }
    const hours = Array.from({ length: 24 }, (_, h) => [h, (st.by_hour.find((x) => x[0] === h) || [h, 0])[1]]);
    const cardName = (c) => {
      const full = account.cards.find((x) => x.code === c.code);
      return [c.staff, c.label || (full && cardLabel(full)), T.uses[c.use] || c.use].filter(Boolean)[0] + (c.staff ? ` · ${T.uses[c.use] || c.use}` : '');
    };
    const body = st.total ? [
      el('div', { class: 'pro-kpis' }, el('div', {}, el('b', { text: String(st.total) }), el('small', { text: P.total })),
        shareList(st.by_channel, P.channel), shareList(st.by_device, P.device)),
      st.by_channel.desconocido ? el('p', { class: 'ft-hint', text: P.channelNote }) : null,
      statsDays <= 90 ? el('h2', { class: 'ft-h3', text: P.byDay }) : null,
      statsDays <= 90 ? bars(days, (d) => d.slice(8)) : null,
      el('h2', { class: 'ft-h3', text: P.byHour }), bars(hours, (h) => String(h)),
      el('h2', { class: 'ft-h3', text: P.byCard }),
      el('div', { class: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', { scope: 'col', text: P.card }), el('th', { scope: 'col', text: P.reads }))),
        el('tbody', {}, st.by_card.map((c) => el('tr', {}, el('th', { scope: 'row' }, el('a', { href: `#tarjeta-${c.code}`, text: cardName(c) })), el('td', { text: String(c.scans) })))))),
    ] : [el('p', { class: 'note', text: P.noData })];
    show(back, el('h1', { class: 'ft-h1', text: P.statsTitle }), proBox(), range, ...body);
  }

  function scheduleEditor(c) {
    const wrap = el('div', { class: 'card account-edit pro-sched' }, el('h2', { class: 'ft-h3', text: P.schedTitle }));
    if (!pro || !pro.status.pro) { wrap.append(el('p', { text: P.schedPromo }), el('a', { class: 'ft-btn ft-btn-sm', href: '#pro', text: P.title })); return wrap; }
    wrap.append(el('p', { class: 'ft-hint', text: P.schedLead }));
    const list = el('div', { class: 'pro-sched-list' });
    const status = el('p', { class: 'order-error', role: 'status' });
    const addRow = (it = { weekdays: [1, 2, 3, 4, 5], start: '12:00', end: '16:00', url: '' }) => {
      const row = el('fieldset', { class: 'pro-sched-row' });
      const days = el('div', { class: 'pro-days' }, P.days.map((d, i) => el('label', { title: P.daysLong[i] },
        el('input', { type: 'checkbox', value: String(i + 1), checked: it.weekdays.includes(i + 1) ? '' : false, 'aria-label': P.daysLong[i] }), d)));
      const start = el('input', { type: 'time', value: it.start, required: '' });
      const end = el('input', { type: 'time', value: it.end, required: '' });
      const url = el('input', { type: 'url', value: it.url, required: '', maxlength: '600', placeholder: 'https://' });
      const rm = el('button', { class: 'ft-btn-link', type: 'button', text: P.remove });
      rm.addEventListener('click', () => row.remove());
      row.append(days, el('div', { class: 'pro-times' }, el('label', {}, P.from, start), el('label', {}, P.to, end)), el('label', {}, P.url, url),
        it.review_status === 'pending' ? el('small', { class: 'ft-hint', text: P.pendingSched }) : null, rm);
      row.read = () => ({ weekdays: [...days.querySelectorAll('input:checked')].map((x) => Number(x.value)), start: start.value, end: end.value, url: url.value.trim() });
      list.append(row);
    };
    const add = el('button', { class: 'ft-btn ft-btn-sm', type: 'button', text: P.add });
    add.addEventListener('click', () => { if (list.children.length < 6) addRow(); });
    const save = el('button', { class: 'ft-btn ft-btn-primary', type: 'button', text: P.saveSched });
    save.addEventListener('click', async () => {
      save.disabled = true; status.className = 'order-error'; status.textContent = '';
      const r = await api('/api/pro', { action: 'schedules_set', code: c.code, items: [...list.children].map((row) => row.read()) });
      save.disabled = false;
      if (!r.ok) { status.textContent = errText(r.data.error); return; }
      list.replaceChildren(); r.data.items.forEach(addRow);
      status.className = 'account-ok'; status.textContent = P.savedSched;
    });
    wrap.append(list, add, status, save);
    api('/api/pro', { action: 'schedules_get', code: c.code }).then((r) => { if (r.ok) r.data.items.forEach(addRow); });
    return wrap;
  }

  async function pageView() {
    const back = el('a', { class: 'ft-btn-link', href: '#', text: T.back });
    if (!pro || !pro.status.pro) { show(back, el('h1', { class: 'ft-h1', text: P.pageTitle }), el('p', { class: 'ft-lead', text: P.pagePromo }), proBox()); return; }
    const r = await api('/api/pro', { action: 'page_get' });
    const page = (r.ok && r.data.page) || { slug: '', content: { lang }, published: false };
    const c = page.content || {};
    const inputs = {};
    const field = (name, type = 'text', attrs = {}) => {
      const input = type === 'textarea' ? el('textarea', { name, rows: '4', maxlength: '600', ...attrs }) : el('input', { name, type, maxlength: '600', ...attrs });
      input.value = c[name] || '';
      inputs[name] = input;
      return el('label', {}, P.f[name], input);
    };
    const slug = el('input', { name: 'slug', type: 'text', required: '', maxlength: '40', pattern: '[a-z0-9][a-z0-9-]{1,38}[a-z0-9]', value: page.slug || '' });
    const nameField = field('name', 'text', { required: '', maxlength: '80' });
    inputs.name.addEventListener('input', () => { if (!page.slug) slug.value = inputs.name.value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); });
    const reviewField = field('review_url', 'url');
    const reviewCard = account.cards.find((x) => x.use === 'resenas' && x.destination);
    if (reviewCard) {
      const b = el('button', { class: 'ft-btn-link', type: 'button', text: P.useReview });
      b.addEventListener('click', () => { inputs.review_url.value = reviewCard.destination; });
      reviewField.append(b);
    }
    const langSel = el('select', { name: 'lang' }, Object.entries(P.langs).map(([v, t]) => el('option', { value: v, text: t, selected: (c.lang || lang) === v ? '' : false })));
    const published = el('input', { type: 'checkbox', checked: page.published ? '' : false });
    const links = el('div', { class: 'pro-links' });
    const addLink = (l = { label: '', url: '' }) => {
      const label = el('input', { type: 'text', maxlength: '60', value: l.label, 'aria-label': P.f.label, placeholder: P.f.label });
      const url = el('input', { type: 'url', maxlength: '600', value: l.url, placeholder: 'https://' });
      const rm = el('button', { class: 'ft-btn-link', type: 'button', text: P.remove });
      const row = el('div', { class: 'pro-link-row' }, label, url, rm);
      rm.addEventListener('click', () => row.remove());
      row.read = () => ({ label: label.value.trim(), url: url.value.trim() });
      links.append(row);
    };
    (c.links || []).forEach(addLink);
    const more = el('button', { class: 'ft-btn ft-btn-sm', type: 'button', text: P.addLink });
    more.addEventListener('click', () => { if (links.children.length < 6) addLink(); });
    const status = el('p', { class: 'order-error', role: 'status' });
    const view = el('p', {});
    const paintView = (p) => {
      view.replaceChildren();
      if (p && p.slug) {
        const href = `https://fonotap.com/n/${p.slug}`;
        view.append(el('a', { href, target: '_blank', rel: 'noopener', text: `${P.viewPage}: fonotap.com/n/${p.slug}` }),
          el('small', { class: 'ft-hint', text: ` · ${P.views(p.views || 0)}` }), el('br'), el('small', { class: 'ft-hint', text: P.pageHint }));
      }
    };
    paintView(page.slug ? page : null);
    const save = el('button', { class: 'ft-btn ft-btn-primary', type: 'submit', text: P.savePage });
    const form = el('form', { class: 'form card account-edit', novalidate: '' },
      el('label', {}, P.f.slug, el('span', { class: 'pro-slug' }, el('span', { text: 'fonotap.com/n/' }), slug)),
      nameField, field('tagline'), field('hours', 'textarea'), field('address'), field('phone', 'tel'), field('whatsapp', 'tel'), field('email', 'email'),
      reviewField, field('booking_url', 'url'), field('menu_url', 'url'), field('instagram_url', 'url'),
      el('div', { class: 'order-subhead' }, el('h3', { text: P.f.links })), links, more,
      el('label', {}, P.f.lang, langSel), el('label', { class: 'pro-check' }, published, P.f.published), status, save, view);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      save.disabled = true; status.className = 'order-error'; status.textContent = '';
      const content = Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value.trim()]));
      content.links = [...links.children].map((row) => row.read()).filter((l) => l.label || l.url);
      content.lang = langSel.value;
      const res = await api('/api/pro', { action: 'page_set', slug: slug.value.trim().toLowerCase(), published: published.checked, content });
      save.disabled = false;
      if (!res.ok) { status.textContent = errText(res.data.error); return; }
      Object.assign(page, res.data.page);
      status.className = 'account-ok'; status.textContent = P.savedPage;
      paintView(res.data.page);
    });
    show(back, el('h1', { class: 'ft-h1', text: P.pageTitle }), el('p', { class: 'ft-lead', text: P.pageLead }), form);
  }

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
    if (c.use === 'factura') return [d.employee, d.reference, d.company].filter(Boolean).join(' · ') + (d.off === 'si' ? ` (${T.invoice.off})` : '');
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
    const hasPage = account.cards.some((c) => c.use === 'visita' && c.editable);
    const contactsLink = hasPage ? el('div', { class: 'account-cards' }, el('a', { class: 'account-card', href: '#contactos' },
      el('b', { text: T.contacts.link }), el('span', { class: 'account-card-dest', text: T.contacts.linkHint }))) : null;
    show(head, proBox(),
      el('h2', { class: 'ft-h2 account-h2', text: T.cardsTitle }), el('p', { class: 'ft-lead', text: T.cardsLead }), cards, contactsLink,
      orders && el('h2', { class: 'ft-h2 account-h2', text: T.ordersTitle }), orders);
  }

  function cardView(c) {
    const back = el('a', { class: 'ft-btn-link', href: '#', text: T.back });
    const info = el('div', { class: 'card account-detail' },
      el('p', { class: 'ft-eyebrow', text: `${T.fromOrder} ${c.order_number}${c.quantity > 1 ? ' · ' + T.units(c.quantity) : ''}` }),
      el('h1', { class: 'ft-h1', text: T.uses[c.use] || c.use }));
    if (c.editable) {
      const destText = c.use === 'visita' ? T.ownPage : c.use === 'factura' ? T.invoice.view : (c.destination ? host(c.destination) : '—');
      info.append(
        el('p', {}, el('b', { text: `${T.opens}: ` }), c.destination ? el('a', { href: c.destination, target: '_blank', rel: 'noopener', text: destText }) : '—'),
        el('p', { class: 'ft-hint', text: [T.scans(c.scans), c.last_scan_at ? day(c.last_scan_at) : null].filter(Boolean).join(' · ') }));
    } else {
      info.append(el('p', { text: T.fixed[c.use] || '' }), el('p', {}, el('a', { href: T.guideHref, text: T.guide })));
      if (c.data && c.data.ssid) info.append(el('p', { class: 'ft-hint', text: `Wi‑Fi: ${c.data.ssid}` }));
    }
    if (c.use === 'visita' && c.editable) info.append(el('p', {}, el('a', { href: '#contactos', text: T.contacts.link + ' →' })));
    const parts = [back, info];
    if (c.editable && FIELDS[c.use]) parts.push(editForm(c));
    if (c.editable && !['visita', 'wifi', 'factura'].includes(c.use)) parts.push(scheduleEditor(c));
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
      if (type === 'check') {
        input = el('input', { name, type: 'checkbox', checked: (name === 'on' ? d.off === 'si' : d[name] === 'no') ? false : '' });
        inputs[name] = input;
        return el('label', { class: 'check-row' }, input, el('span', { text: T.fields[name] }));
      }
      if (type === 'select') {
        input = el('select', { name });
        if (name === 'tax_country') Object.entries(T.invoice.countries).forEach(([v, t]) => input.append(el('option', { value: v, text: t, selected: d[name] === v ? '' : false })));
        else NETWORKS.forEach((n) => input.append(el('option', { value: n, text: n === 'Otra' && lang === 'fr' ? 'Autre' : n, selected: d[name] === n ? '' : false })));
      } else {
        input = el('input', { name, type, maxlength: '300', required: req ? '' : false, value: d[name] || '' });
      }
      inputs[name] = input;
      const label = (name === 'url' && T.urlFor[c.use]) || (name === 'name' && T.nameFor[c.use]) || T.fields[labelKey || name];
      return el('label', {}, label, input);
    });
    // Facturación: los datos de la empresa se pueden llevar a las demás tarjetas del mismo NIF o SIREN.
    const isInvoice = c.use === 'factura';
    const siblings = isInvoice ? account.cards.filter((x) => x.use === 'factura' && x.code !== c.code && x.editable && x.data && x.data.tax_id === d.tax_id) : [];
    const all = siblings.length ? el('input', { type: 'checkbox', name: 'all', checked: '' }) : null;
    const status = el('p', { class: 'order-error', role: 'status' });
    const btn = el('button', { class: 'ft-btn ft-btn-primary', type: 'submit', text: T.save });
    const form = el('form', { class: 'form card account-edit', novalidate: '' },
      el('h2', { class: 'ft-h3', text: c.use === 'visita' ? T.editTitleVisita : isInvoice ? T.invoice.title : T.editTitle }),
      c.use === 'visita' ? el('p', { class: 'ft-hint', text: T.visitaHint }) : null, rows,
      T.printed[c.use] ? el('p', { class: 'ft-hint', text: T.printed[c.use] }) : null,
      isInvoice ? el('p', { class: 'ft-hint', text: T.invoice.printed }) : null,
      all ? el('label', { class: 'check-row' }, all, el('span', { text: T.invoice.all(siblings.length) })) : null, status, btn);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const data = { ...d };
      let missing = false;
      for (const [name, type, req] of fields) {
        if (type === 'photo' || type === 'heading') continue;
        if (name === 'on') { if (inputs.on.checked) delete data.off; else data.off = 'si'; continue; }
        if (type === 'check') { if (inputs[name].checked) delete data[name]; else data[name] = 'no'; continue; }
        const v = inputs[name].value.trim();
        if (v) data[name] = v; else delete data[name];
        inputs[name].removeAttribute('aria-invalid');
        if (req && !v) { missing = true; inputs[name].setAttribute('aria-invalid', 'true'); }
      }
      if (missing) { status.className = 'order-error'; status.textContent = T.invalid.missing; return; }
      btn.disabled = true; btn.textContent = T.saving; status.textContent = '';
      delete data.photo; // la foto va aparte y la URL la pone el servidor
      const r = await api('/api/account', { code: c.code, use: c.use, data, ...(photo !== undefined ? { photo } : {}), ...(all && all.checked ? { all: true } : {}) });
      btn.disabled = false; btn.textContent = T.save;
      if (r.status === 401) { loginView(); return; }
      if (!r.ok) {
        status.className = 'order-error';
        const code = String(r.data.error || '');
        const socialCode = /^invalid_(linkedin|x|instagram|facebook|tiktok|youtube)$/.test(code);
        status.textContent = T.invalid[code] || (socialCode ? T.invalid.social : null) || (code === 'invalid_booking_url' || code === 'invalid_website' ? T.invalid.invalid_url : null)
          || (/photo/.test(code) ? T.invalid.photo : null)
          || (code.startsWith('missing_') ? T.invalid.missing : T.error);
        return;
      }
      Object.assign(c, { data: r.data.data, destination: r.data.destination, updated_at: r.data.updated_at });
      const others = r.data.others;
      if (others) {
        const company = ['tax_country', 'company', 'tax_id', 'siret', 'vat', 'einvoice', 'address', 'postal_code', 'city', 'email'];
        account.cards.filter((x) => others.updated.includes(x.code)).forEach((x) => {
          x.data = { ...x.data };
          company.forEach((k) => { if (c.data[k]) x.data[k] = c.data[k]; else delete x.data[k]; });
        });
      }
      cardView(c);
      const ok = root.querySelector('.account-edit [role=status]');
      if (ok) { const partial = others && others.updated.length < others.expected;
        ok.className = partial ? 'order-error' : 'account-ok';
        ok.textContent = partial ? T.invoice.partial : c.use === 'visita' ? T.savedVisita : isInvoice ? T.invoice.saved : T.saved; }
    });
    return form;
  }

  // Contactos recibidos con «Enviar mis datos» (api/account.js?contactos=…).
  async function contactsView() {
    const C = T.contacts;
    const back = el('a', { class: 'ft-btn-link', href: '#', text: C.back });
    show(back, el('h1', { class: 'ft-h1', text: C.title }), el('p', { class: 'ft-hint', text: C.loading }));
    const r = await api('/api/account?contactos=json');
    if (r.status === 401) { loginView(); return; }
    if (!r.ok) { show(back, el('p', { class: 'order-error', role: 'alert', text: T.error })); return; }
    const list = r.data.contacts || [];
    const head = [back, el('h1', { class: 'ft-h1', text: C.title }), el('p', { class: 'ft-lead', text: C.lead })];
    if (!list.length) { show(...head, el('p', { class: 'note', text: C.none })); return; }
    const q = `&lang=${lang}`;
    const tools = el('div', { class: 'contacts-tools' },
      el('a', { class: 'ft-btn ft-btn-sm', href: `/api/account?contactos=csv${q}`, download: '', text: C.csv }),
      el('a', { class: 'ft-btn ft-btn-sm', href: `/api/account?contactos=vcf${q}`, download: '', text: C.vcf }));
    const items = list.map((e) => {
      const name = [e.first_name, e.last_name].filter(Boolean).join(' ') || e.email || e.phone;
      const del = el('button', { class: 'ft-btn-link contacts-del', type: 'button', text: C.del });
      const item = el('article', { class: 'card contact-item' },
        el('div', { class: 'contact-top' }, el('b', { text: name }), el('small', { class: 'ft-hint', text: `${day(e.created_at)} · ${C.via} ${e.card}` })),
        (e.role || e.company) ? el('p', { class: 'ft-hint', text: [e.role, e.company].filter(Boolean).join(' · ') }) : null,
        el('p', { class: 'contact-links' },
          e.email ? el('a', { href: `mailto:${e.email}`, text: e.email }) : null,
          e.phone ? el('a', { href: `tel:${e.phone.replace(/[^\d+]/g, '')}`, text: e.phone }) : null),
        e.message ? el('blockquote', { class: 'contact-msg', text: e.message }) : null,
        el('div', { class: 'contact-actions' },
          el('a', { class: 'ft-btn ft-btn-sm', href: `/api/account?contactos=vcf&id=${e.id}${q}`, download: '', text: C.save }), del));
      del.addEventListener('click', async () => {
        if (!window.confirm(C.confirm)) return;
        del.disabled = true;
        const d = await api('/api/account', { delete_exchange: e.id });
        if (d.status === 401) { loginView(); return; }
        if (d.ok) item.remove(); else { del.disabled = false; window.alert(T.error); }
      });
      return item;
    });
    show(...head, tools, el('div', { class: 'contacts-list' }, items));
  }

  function logoutButton() {
    const b = el('button', { class: 'ft-btn ft-btn-sm', type: 'button', text: T.logout });
    b.addEventListener('click', async () => { await api('/api/auth/logout', {}); account = null; history.replaceState(null, '', location.pathname); loginView(); });
    return b;
  }

  function route() {
    if (!account) return;
    if (location.hash === '#pro') { statsView(); return; }
    if (location.hash === '#pagina') { pageView(); return; }
    if (location.hash === '#contactos') { contactsView(); return; }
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
    await loadPro();
    route();
    // Vuelta del pago de Stripe: el webhook puede tardar unos segundos en activar Pro.
    if (new URLSearchParams(location.search).get('pro') === 'ok') {
      history.replaceState(null, '', location.pathname + location.hash);
      const note = el('p', { class: 'account-ok', role: 'status', text: P.thanks });
      root.prepend(note);
      for (let i = 0; i < 5 && !(pro && pro.status.status === 'active'); i++) { await new Promise((ok) => setTimeout(ok, 2000)); await loadPro(); }
      route(); root.prepend(note);
    }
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
