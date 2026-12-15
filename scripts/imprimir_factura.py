#!/usr/bin/env python3
"""Tarjeta de facturación lista para imprimir: PDF de 85,6 × 54 mm, una página por tarjeta.

Uso:
  npm i @fontsource/dm-sans @fontsource/bricolage-grotesque   (en una carpeta aparte)
  python3 scripts/imprimir_factura.py tarjetas.json salida.pdf CARPETA/node_modules/@fontsource

tarjetas.json: lista de tarjetas. «code» es el código de fonotap.cards y «data», sus datos:
  [{"code": "abcd2345", "lang": "fr", "data": {"tax_country": "FR", "company": "…", "tax_id": "732829320",
    "vat": "FR44732829320", "employee": "Claire", "reference": "AE-04"}}]

Tarjeta blanca, una cara. El QR lleva ?q=1; el chip se graba con la misma dirección y ?n=1
(el programa las escribe al terminar). Necesita Playwright y segno.
"""
import base64, html, json, re, sys
from pathlib import Path
import segno
from playwright.sync_api import sync_playwright

T = {"es": ("Facture a mi empresa", "NIF", "IVA", "Acerque su teléfono", "o escanee el QR", "Facturación", "Ref."),
     "fr": ("Facturez mon entreprise", "SIREN", "TVA", "Approchez votre téléphone", "ou scannez le QR", "Facturation", "Réf.")}
TAP = ('<svg class="tap" viewBox="196 -6 206 90"><g transform="matrix(1.1 0 0 1.1 -20 -5.8)" fill="none" stroke="#D53A1F" stroke-width="9.545" stroke-linecap="round" stroke-linejoin="round">'
       '<path d="M213.25 12 V46 A12 12 0 0 0 225.25 58 H228.25 M205.25 24 H227.25"/><path d="M243.75 41 A17 17 0 1 0 277.75 41 A17 17 0 1 0 243.75 41 M277.75 24 V58"/>'
       '<path d="M299.25 41 A17 17 0 1 1 333.25 41 A17 17 0 1 1 299.25 41 M299.25 24 V74"/></g><g fill="none" stroke="#D53A1F" stroke-width="8.5" stroke-linecap="round">'
       '<path d="M355.61 18.73 A32 32 0 0 1 355.61 59.87"/><path d="M367.1 9.09 A47 47 0 0 1 367.1 69.51"/><path d="M378.59 -0.55 A62 62 0 0 1 378.59 79.15"/></g></svg>')
# 1 mm = 10 unidades, como en los lienzos de las demás tarjetas. Nada a menos de 3 mm del borde.
CSS = """@page{size:85.6mm 54mm;margin:0}*{box-sizing:border-box;margin:0}
body{font-family:'DM Sans';color:#1A1714;-webkit-print-color-adjust:exact}
.c{position:relative;width:85.6mm;height:54mm;background:#fff;overflow:hidden;break-after:page}.c:last-child{break-after:auto}
.l{position:absolute;left:5mm;top:4.8mm;width:45mm}
h1{font:700 5.2mm/5.3mm 'Bricolage Grotesque';letter-spacing:-.02em;width:34mm}
.co{font-weight:700;margin-top:1.8mm;overflow-wrap:anywhere}.d{font-size:3mm;line-height:3.9mm;white-space:nowrap}
.b{position:absolute;left:5mm;bottom:4.4mm}.tap{display:block;width:12mm;height:5.24mm;margin-left:-.3mm;margin-bottom:.8mm}
.b b{display:block;font-size:3mm;line-height:3.6mm}.b span{display:block;font-size:2.5mm;line-height:3.2mm;color:#6B635A}.u{position:absolute;right:5mm;width:28mm;bottom:4.4mm;text-align:center;font-size:2.4mm;line-height:3.2mm;color:#6B635A}
.q{position:absolute;right:5mm;top:5mm;width:28mm;border:.25mm solid #E1D8C8;border-radius:2mm;padding:2mm 2mm 1.6mm;text-align:center}
.q svg{display:block;width:100%;height:auto}.q b{display:block;font-size:2.7mm;line-height:3.4mm;margin-top:1.2mm}.q span{font-size:2.4mm;line-height:2.8mm;color:#6B635A}"""


def fuentes(carpeta):
    """Fuentes dentro del documento: el PDF sale igual en cualquier ordenador."""
    css = ""
    for familia, archivo, peso in (("DM Sans", "dm-sans", 400), ("DM Sans", "dm-sans", 700), ("Bricolage Grotesque", "bricolage-grotesque", 700)):
        for grupo, rango in (("latin-ext", "U+0100-02BA,U+1E00-1E9F"), ("latin", "U+0000-00FF,U+0152-0153,U+2000-206F,U+20AC")):
            datos = (Path(carpeta) / archivo / "files" / f"{archivo}-{grupo}-{peso}-normal.woff2").read_bytes()
            css += (f"@font-face{{font-family:'{familia}';font-weight:{peso};unicode-range:{rango};"
                    f"src:url(data:font/woff2;base64,{base64.b64encode(datos).decode()}) format('woff2')}}")
    return css


def url(code, canal):
    if not re.fullmatch(r"[a-z2-9]{8}", code):
        raise SystemExit(f"Código no válido: {code!r}")
    return f"https://fonotap.com/t/{code}?{canal}=1"


def tarjeta(t, ref):
    d, e = t["data"], html.escape
    titulo, nif, iva, acerque, escanee, uso, abrev = T["fr" if t.get("lang") == "fr" else "es"]
    francia = d["tax_country"] == "FR"
    num = re.sub(r"(\d{3})(?=\d)", r"\1 ", d["tax_id"]) if francia else d["tax_id"]
    lineas = [f"{'SIREN' if francia else 'NIF'} {num}"]
    if d.get("vat"):
        lineas.append(f"{iva} {d['vat']}")
    # Si no caben los dos, se acorta el nombre y se conserva la referencia, que va en la factura.
    nombre, refer = d.get("employee", ""), d.get("reference", "")
    if nombre and refer and len(nombre) + len(refer) > 24 and len(refer) <= 16:
        nombre = nombre[:max(6, 23 - len(refer))].rstrip(" -") + "…"
    if nombre or refer:
        lineas.append(" · ".join(x for x in (nombre, refer) if x))
    n = len(d["company"])
    cuerpo = 3.4 if n <= 24 else 2.9 if n <= 52 else 2.4
    qr = segno.make(url(t["code"], "q"), error="m", boost_error=False).svg_inline(border=2, omitsize=True)
    return (f'<div class="c"><div class="l"><h1>{e(titulo)}</h1><p class="co" style="font-size:{cuerpo}mm;line-height:{cuerpo * 1.2:.2f}mm">{e(d["company"])}</p>'
            + "".join(f'<p class="d">{e(x)}</p>' for x in lineas)
            + f'</div><div class="b">{TAP}<b>{e(acerque)}</b><span>{e(escanee)}</span></div><span class="u">fonotap.com</span>'
            f'<div class="q">{qr}<b>{e(uso)}</b><span>{abrev} {e(ref)}</span></div></div>')


def main():
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    tarjetas = json.load(open(sys.argv[1], encoding="utf-8"))
    # La referencia impresa son los 4 primeros caracteres del código: sirve para reconocer la tarjeta.
    cuerpo = "".join(tarjeta(t, t["code"][:4].upper()) for t in tarjetas)
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page()
        pg.set_content(f"<!doctype html><meta charset=utf-8><style>{fuentes(sys.argv[3])}{CSS}</style>{cuerpo}")
        pg.evaluate("document.fonts.ready.then(() => 1)")
        malas = pg.evaluate("""[...document.querySelectorAll('.c')].flatMap((c, i) => {
          const l = c.querySelector('.l').getBoundingClientRect(), b = c.querySelector('.b').getBoundingClientRect(), q = c.querySelector('.q').getBoundingClientRect();
          const ancho = Math.max(...[...c.querySelectorAll('.d,.co')].map((n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().right; }));
          return l.bottom > b.top || ancho > q.left ? [i + 1] : []; })""")
        if malas:
            raise SystemExit(f"El texto no cabe en las tarjetas {malas}: acorte la razón social, el nombre o la referencia.")
        pg.pdf(path=sys.argv[2], prefer_css_page_size=True, print_background=True)
        b.close()
    for t in tarjetas:
        print(f"{t['code']}  chip: {url(t['code'], 'n')}")


if __name__ == "__main__":
    main()
