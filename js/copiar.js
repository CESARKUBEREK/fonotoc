// Botones «Copiar» de la tarjeta de facturación (/t/<código>). Sin JavaScript, los datos se leen igual.
// api/t.js lo carga con ?v=N: subir ese número si cambia este archivo (se guarda en caché un año).
(() => {
  const status = document.querySelector('[data-copy-status]');
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* navegador antiguo o sin permiso */ }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    area.remove();
    return ok;
  }
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.hidden = false;
    const label = btn.textContent;
    let timer;
    btn.addEventListener('click', async () => {
      const ok = await copy(btn.dataset.copy);
      const text = ok ? status.dataset.ok : status.dataset.fail;
      btn.textContent = ok ? text : label;
      status.textContent = text;
      clearTimeout(timer);
      timer = setTimeout(() => { btn.textContent = label; status.textContent = ''; }, 2000);
    });
  });
})();
