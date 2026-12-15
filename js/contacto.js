// Formularios de contacto (contacto.html, fr/contact.html) y de presupuesto (para-empresas.html, fr/entreprises.html) → POST /api/contact.
(() => {
  const form = document.querySelector('form[data-contact]');
  if (!form) return;
  const lang = form.dataset.lang === 'fr' ? 'fr' : 'es';
  const T = {
    es: { sending: 'Enviando…', missing: 'Revise los campos marcados.', many: 'Ha enviado varios mensajes seguidos. Espere un rato o escríbanos a contact@fonotap.com.', error: 'No hemos podido enviar el mensaje. Escríbanos directamente a contact@fonotap.com.' },
    fr: { sending: 'Envoi…', missing: 'Vérifiez les champs signalés.', many: 'Vous avez envoyé plusieurs messages d’affilée. Patientez un moment ou écrivez-nous à contact@fonotap.com.', error: 'Nous n’avons pas pu envoyer le message. Écrivez-nous directement à contact@fonotap.com.' },
  }[lang];
  const errorBox = form.querySelector('[data-error]');
  const btn = form.querySelector('[data-send]');
  const sent = document.querySelector('[data-sent]');

  // contacto.html?pack=equipo (enlaces «Pedir presupuesto») o ?pack=eventos… → asunto preseleccionado.
  const pack = new URLSearchParams(location.search).get('pack') || '';
  const topic = pack === 'equipo' ? 'equipo' : pack.startsWith('eventos') ? 'eventos' : null;
  if (topic && form.elements.asunto) form.elements.asunto.value = topic;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.hidden = true;
    if (!form.reportValidity()) { errorBox.textContent = T.missing; errorBox.hidden = false; return; }
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = T.sending;
    const body = { lang };
    for (const name of ['nombre', 'email', 'negocio', 'telefono', 'asunto', 'mensaje', 'web']) if (form.elements[name]) body[name] = form.elements[name].value;
    // Formulario de presupuesto (para-empresas.html): tramo, usos y logo.
    if (form.elements.cantidad) {
      body.cantidad = form.elements.cantidad.value;
      body.usos = [...form.querySelectorAll('input[name="usos"]:checked')].map((i) => i.value);
      body.logo = !!form.elements.logo?.checked;
      body.asunto = 'equipo';
    }
    // Páginas de productos en preparación: qué producto interesa.
    if (form.elements.producto) { body.producto = form.elements.producto.value; body.asunto = 'interes'; }
    try {
      const res = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error(res.status === 429 ? 'many' : 'error');
      window.fonotapEvent?.(body.producto ? 'Aviso de lanzamiento' : body.cantidad ? 'Presupuesto de empresa' : 'Mensaje de contacto', body.producto ? { producto: body.producto, idioma: lang } : body.cantidad ? { cantidad: body.cantidad, idioma: lang } : { asunto: body.asunto, idioma: lang });
      form.hidden = true;
      sent.hidden = false;
      sent.focus();
    } catch (err) {
      errorBox.textContent = err.message === 'many' ? T.many : T.error;
      errorBox.hidden = false;
      btn.disabled = false; btn.textContent = label;
    }
  });
})();
