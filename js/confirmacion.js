// Página de confirmación: consulta el estado del pedido por el id de la sesión de pago.
(() => {
  const root = document.getElementById('confirmacion');
  if (!root) return;
  const fr = root.dataset.lang === 'fr';
  const T = fr ? {
    paid: ['Merci ! Votre commande est confirmée.', 'Nous préparons votre commande. Vous recevrez un e-mail à chaque étape.'],
    processing: ['Paiement en cours de validation', 'Votre moyen de paiement confirme l’opération. Nous vous écrirons dès qu’elle sera validée.'],
    failed: ['Le paiement n’a pas abouti', 'Aucun montant n’a été débité. Vous pouvez réessayer depuis la page de commande.'],
    unknown: ['Nous ne trouvons pas cette commande', 'Si vous avez payé, écrivez-nous : nous la retrouverons avec votre e-mail.'],
  } : {
    paid: ['¡Gracias! Su pedido está confirmado.', 'Ya lo estamos preparando. Le escribiremos por email en cada paso.'],
    processing: ['Pago en proceso de validación', 'Su medio de pago está confirmando la operación. Le escribiremos en cuanto se valide.'],
    failed: ['El pago no se ha completado', 'No se ha cobrado nada. Puede intentarlo de nuevo desde la página de pedido.'],
    unknown: ['No encontramos este pedido', 'Si ha pagado, escríbanos: lo localizamos con su email.'],
  };
  const custom = ['perso1', 'perso3', 'eventos10', 'eventos25', 'eventos50'];
  const set = (key) => {
    root.querySelector('[data-title]').textContent = T[key][0];
    root.querySelector('[data-text]').textContent = T[key][1];
  };
  const id = new URLSearchParams(location.search).get('session_id');
  if (!id) { set('unknown'); return; }
  let tries = 0;
  const check = async () => {
    try {
      const r = await fetch('/api/order?session_id=' + encodeURIComponent(id), { cache: 'no-store' });
      if (!r.ok) throw new Error(String(r.status));
      const o = await r.json();
      root.querySelector('[data-number]').textContent = o.number || '';
      if (o.status === 'paid') {
        set('paid');
        // Analítica: una sola vez por pago (aunque se recargue la página).
        try {
          const key = 'ft-pagado-' + id.slice(-12);
          if (!sessionStorage.getItem(key)) {
            sessionStorage.setItem(key, '1');
            window.fonotapEvent?.('Pedido pagado', { producto: o.product || '', idioma: fr ? 'fr' : 'es' });
          }
        } catch { window.fonotapEvent?.('Pedido pagado', { producto: o.product || '', idioma: fr ? 'fr' : 'es' }); }
        root.querySelector('[data-steps]').hidden = false;
        root.querySelector('[data-custom]').hidden = !custom.includes(o.product);
      } else if (o.status === 'processing' || o.status === 'pending') {
        set('processing');
        if (++tries < 6) setTimeout(check, 3000);
      } else set('failed');
    } catch { set('unknown'); }
  };
  check();
})();
