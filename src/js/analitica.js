// Analítica sin cookies: Vercel Web Analytics (https://vercel.com/docs/analytics).
// - Visitas de página: en todos los planes de Vercel.
// - Eventos (window.fonotapEvent): solo en los planes Pro y Enterprise; en Hobby se ignoran.
//   Aun así, en cualquier plan se mide la conversión comparando las visitas de
//   pedido.html / fr/commande.html con las de pedido-confirmado.html / fr/commande-confirmee.html.
// Requiere activar «Web Analytics» en el proyecto de Vercel y tener instalado @vercel/analytics.
import { inject } from '@vercel/analytics';

// No se envían los parámetros de la dirección (session_id de Stripe, acceso=… del espacio
// cliente, etc.), salvo los utm_* de campañas.
const beforeSend = (ev) => {
  try {
    const u = new URL(ev.url);
    for (const k of [...u.searchParams.keys()]) if (!k.startsWith('utm_')) u.searchParams.delete(k);
    u.hash = '';
    return { ...ev, url: u.toString() };
  } catch {
    return ev;
  }
};

// Inicializar Vercel Analytics con la configuración personalizada
inject({
  mode: 'auto',
  beforeSend,
});

// window.fonotapEvent('Continuar al pago', { producto: '3', idioma: 'es' }) — máximo 2 propiedades (plan Pro).
window.fonotapEvent = (name, data) => {
  try { 
    window.va('event', data ? { name, data } : { name }); 
  } catch { 
    /* la analítica nunca rompe la página */ 
  }
};
