# Fonotap — sitio web (borrador)

Sitio estático (HTML + CSS) de Fonotap: tarjetas NFC + QR configuradas y listas en 24 h.

- Despliegue: Vercel, sin comando de build (Framework Preset: Other).
- El código fuente del generador está en `build/build.py` en el workspace de Claude; las páginas se editan directamente aquí.

## Caché

- `css/` e `img/` se guardan en caché 1 hora (`vercel.json`).
- La hoja de estilos y los logos se cargan con `?v=AAAAMMDD`. Al cambiar `css/site.css` o un logo, actualizar ese número en todas las páginas para que los navegadores bajen la versión nueva.
