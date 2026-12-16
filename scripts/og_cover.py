#!/usr/bin/env python3
"""Genera las imágenes para redes sociales (og:image) de fonotap.com: img/og-cover.jpg y img/og-cover-fr.jpg.

Usa las escenas de producto actuales (img/tarjetas/escena-pack-*.webp) y el precio del catálogo
(lib/catalogo-datos.js), así que basta con volver a ejecutarlo cuando cambie el diseño o el precio.

Requisitos (solo en el equipo que genera las imágenes):
    pip install playwright pillow && python -m playwright install chromium
    npm i --no-save --prefix /tmp/fonotap-fonts @fontsource/dm-sans @fontsource/bricolage-grotesque

Uso:
    python3 scripts/og_cover.py --fonts /tmp/fonotap-fonts/node_modules/@fontsource
    npm run generar    # para actualizar la huella ?v= de las imágenes en las páginas
"""
import argparse
import base64
import io
import json
import pathlib
import subprocess

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent

TEXT = {
    "es": {"title": "La tarjeta de reseñas que llega lista para usar", "sub": "NFC + QR · {precio} · envío incluido",
           "scene": "img/tarjetas/escena-pack-es.webp", "out": "img/og-cover.jpg"},
    "fr": {"title": "La carte d’avis qui arrive prête à l’emploi", "sub": "NFC + QR · {precio} · livraison incluse",
           "scene": "img/tarjetas/escena-pack-fr.webp", "out": "img/og-cover-fr.jpg"},
    # Portadas propias de las páginas de aplicaciones (15/12/2026).
    "visitas-es": {"title": "Cada visita le deja un contacto", "sub": "Visitas y puertas abiertas · {visita}",
           "scene": "img/tarjetas/escena-visitas-es.webp", "out": "img/og/visitas-es.jpg"},
    "visitas-fr": {"title": "Chaque visite vous laisse un contact", "sub": "Visites et portes ouvertes · {visita}",
           "scene": "img/tarjetas/escena-visitas-fr.webp", "out": "img/og/visitas-fr.jpg"},
    "vuelvo-es": {"title": "La hora de regreso, en su puerta", "sub": "Vuelvo enseguida · En preparación",
           "scene": "img/tarjetas/escena-vuelvo-es.webp", "out": "img/og/vuelvo-es.jpg"},
    "vuelvo-fr": {"title": "L’heure de retour, sur votre porte", "sub": "Je reviens · En préparation",
           "scene": "img/tarjetas/escena-vuelvo-fr.webp", "out": "img/og/vuelvo-fr.jpg"},
    "siempre-es": {"title": "Lo de siempre, con un toque", "sub": "Para clientes habituales · En preparación",
           "scene": "img/tarjetas/escena-siempre-es.webp", "out": "img/og/siempre-es.jpg"},
    "siempre-fr": {"title": "Comme d’habitude, en un geste", "sub": "Pour vos habitués · En préparation",
           "scene": "img/tarjetas/escena-siempre-fr.webp", "out": "img/og/siempre-fr.jpg"},
    "factura-es": {"title": "La factura, sin deletrear el NIF", "sub": "Tarjeta de facturación · {factura1}",
           "scene": "img/tarjetas/escena-factura-es.webp", "out": "img/og/factura-es.jpg"},
    "factura-fr": {"title": "La facture, sans épeler le SIREN", "sub": "Carte de facturation · {factura1}",
           "scene": "img/tarjetas/escena-factura-fr.webp", "out": "img/og/factura-fr.jpg"},
    "equipo-es": {"title": "Una tarjeta de reseñas para cada empleado", "sub": "Fonotap Equipo · 5 tarjetas, {equipo5}",
           "scene": "img/tarjetas/foto-badge-resenas-es.webp", "out": "img/og/equipo-es.jpg"},
    "equipo-fr": {"title": "Une carte d’avis pour chaque employé", "sub": "Fonotap Équipe · 5 cartes, {equipo5}",
           "scene": "img/tarjetas/foto-badge-avis-fr.webp", "out": "img/og/equipo-fr.jpg"},
    "argentina-es": {"title": "Próximamente en Argentina", "sub": "Tarjetas NFC + QR · En preparación",
           "scene": "img/tarjetas/escena-whatsapp-es.webp", "out": "img/og/argentina-es.jpg"},
}


def precio_tarjeta(codigo="1"):
    """Precio de un producto, leído de la única fuente de precios."""
    js = f"import('./lib/catalogo-datos.js').then(m => console.log(m.PRODUCTOS['{codigo}'].precio))"
    cents = int(subprocess.check_output(["node", "-e", js], cwd=ROOT, text=True).strip())
    whole, rest = divmod(cents, 100)
    return (f"{whole},{rest:02d}" if rest else str(whole)) + " €"


def data_uri(path, mime):
    return f"data:{mime};base64," + base64.b64encode(pathlib.Path(path).read_bytes()).decode()


def page_html(lang, fonts):
    t = TEXT[lang]
    f = pathlib.Path(fonts)
    face = lambda fam, file, w: (f"@font-face{{font-family:'{fam}';font-weight:{w};"
                                 f"src:url({data_uri(f / file, 'font/woff2')}) format('woff2')}}")
    css_fonts = "".join([
        face("Bricolage Grotesque", "bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff2", 700),
        face("DM Sans", "dm-sans/files/dm-sans-latin-500-normal.woff2", 500),
    ])
    logo = data_uri(ROOT / "img/logo.svg", "image/svg+xml")
    scene = data_uri(ROOT / t["scene"], "image/webp")
    sub = t["sub"].format(precio=precio_tarjeta(), visita=precio_tarjeta("visita"), factura1=precio_tarjeta("factura1"), equipo5=precio_tarjeta("equipo5"))
    return f"""<!doctype html><html lang="{lang[-2:]}"><head><meta charset="utf-8"><style>
{css_fonts}
*{{box-sizing:border-box;margin:0}}
body{{width:1200px;height:630px;overflow:hidden;background:#FBF6EE;font-family:'DM Sans',sans-serif;color:#1A1714}}
.left{{position:absolute;left:0;top:0;width:520px;height:630px;padding:64px 0 0 64px}}
.logo{{width:196px;display:block}}
h1{{font:700 62px/1.08 'Bricolage Grotesque',sans-serif;letter-spacing:-0.02em;margin-top:58px;max-width:430px}}
p{{font-size:24px;font-weight:500;color:#6B6258;margin-top:30px}}
.right{{position:absolute;left:520px;top:0;width:680px;height:630px;background:#F1E8DA;overflow:hidden}}
.scene{{position:absolute;left:-44px;top:0;width:768px;height:630px;object-fit:cover}}
</style></head><body>
<div class="left"><img class="logo" src="{logo}" alt=""><h1>{t['title']}</h1><p>{sub}</p></div>
<div class="right">
<img class="scene" src="{scene}" alt=""></div>
</body></html>"""


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--fonts", required=True, help="carpeta node_modules/@fontsource con dm-sans y bricolage-grotesque")
    ap.add_argument("--chrome", help="ruta a Chrome/Chromium si no se usa el de Playwright")
    args = ap.parse_args()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome) if args.chrome else p.chromium.launch()
        page = browser.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
        for lang, t in TEXT.items():
            page.set_content(page_html(lang, args.fonts), wait_until="load")
            page.evaluate("document.fonts.ready")
            png = page.screenshot(type="png")
            out = ROOT / t["out"]
            out.parent.mkdir(exist_ok=True)
            Image.open(io.BytesIO(png)).convert("RGB").save(out, "JPEG", quality=86, optimize=True, progressive=True)
            print(f"{t['out']}: {out.stat().st_size // 1024} KB")
        browser.close()


if __name__ == "__main__":
    main()
