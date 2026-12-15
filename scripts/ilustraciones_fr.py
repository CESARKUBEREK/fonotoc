#!/usr/bin/env python3
"""Ilustraciones en francés de «carte-avis-google-moins-chere»: portada, 5 preguntas e imagen para redes.

Usa el precio del catálogo: volver a ejecutarlo si cambia, y después `npm run generar`.
Uso: python3 scripts/ilustraciones_fr.py --fonts <…/node_modules/@fontsource> [--chrome /ruta/a/chrome]
"""
import argparse
import base64
import io

from PIL import Image
from playwright.sync_api import sync_playwright

from og_cover import ROOT, data_uri, precio_tarjeta

ap = argparse.ArgumentParser()
ap.add_argument("--fonts", required=True)
ap.add_argument("--chrome")
args = ap.parse_args()


def fuente(fam, f, w):
    return f"@font-face{{font-family:'{fam}';font-weight:{w};src:url({data_uri(args.fonts + '/' + f, 'font/woff2')}) format('woff2')}}"


tarjeta = Image.open(ROOT / "img/tarjetas/resena-horizontal-fr.webp").convert("RGB")
b = io.BytesIO()
tarjeta.crop((835, 104, 1167, 449)).save(b, "PNG")
QR = "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()
CARTA = data_uri(ROOT / "img/tarjetas/resena-horizontal-fr.webp", "image/webp")
LOGO = data_uri(ROOT / "img/logo.svg", "image/svg+xml")
PRECIO = precio_tarjeta()
ONDAS = '<svg viewBox="0 0 40 40" fill="none" stroke="#8B8378" stroke-width="4" stroke-linecap="round"><path d="M8 14a9 9 0 0 1 0 12M16 9a17 17 0 0 1 0 22M24 4a26 26 0 0 1 0 32"/></svg>'
CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
CSS = (fuente("Bricolage Grotesque", "bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff2", 700)
       + fuente("DM Sans", "dm-sans/files/dm-sans-latin-500-normal.woff2", 500) + """
*{box-sizing:border-box;margin:0}body{font-family:'DM Sans',sans-serif;font-weight:500;color:#1A1714;position:relative;overflow:hidden}
h1,h2,.p{font-family:'Bricolage Grotesque',sans-serif;font-weight:700;letter-spacing:-.02em}
.o{position:absolute}.papel{background:#FFFDF8;width:180px;height:250px;transform:rotate(-4deg);box-shadow:0 14px 26px rgba(60,40,20,.18);padding:26px 24px;text-align:center;font-size:16px}
.papel:before{content:'';position:absolute;left:45px;top:-14px;width:90px;height:28px;background:#FFC23D;opacity:.8;transform:rotate(-3deg)}
.papel i{display:block;font-style:normal;color:#A97900;letter-spacing:3px;font-size:18px}.papel img{width:118px;margin-top:12px}
.blanca{background:#fff;width:262px;height:165px;border-radius:16px;transform:rotate(3deg);box-shadow:0 16px 30px rgba(60,40,20,.2);color:#8B8378;font-size:16px}
.blanca svg{position:absolute;left:30px;top:28px;width:40px}.blanca span{position:absolute;left:26px;bottom:20px}
.ft{width:276px;height:174px;border-radius:14px;background:#fff url("%s") center/104%%;transform:rotate(-3deg);box-shadow:0 18px 34px rgba(60,40,20,.28)}
.b{width:56px;height:56px;border-radius:50%%;display:grid;place-items:center;font:700 28px 'Bricolage Grotesque';background:#fff;color:#6B6258;box-shadow:0 6px 14px rgba(60,40,20,.2)}.b svg{width:30px}
""" % CARTA)

opciones = f"""<style>{CSS}body{{width:1200px;height:675px;background:linear-gradient(#F1E8DA 0 400px,#E6DAC7 400px,#DED1BC)}}
.c{{position:absolute;top:468px;width:380px;text-align:center}}.p{{font-size:52px;line-height:60px}}.c b{{display:block;font-size:22px;font-weight:500;margin-top:8px}}.c small{{display:block;font-size:17px;color:#6B6258;margin-top:6px}}</style>
<div class="o papel" style="left:110px;top:118px"><i>★★★★★</i>Avis<img src="{QR}"></div>
<div class="o blanca" style="left:469px;top:170px">{ONDAS}<span>NFC</span></div><div class="o b" style="left:700px;top:140px">?</div>
<div class="o ft" style="left:862px;top:164px"></div><div class="o b" style="left:1102px;top:136px;background:#2E7D55">{CHECK}</div>
<div class="c" style="left:10px"><div class="p">0 €</div><b>QR gratuit de Google</b><small>Imprimé sur papier</small></div>
<div class="c" style="left:410px"><div class="p">2–20 €</div><b>Carte NFC générique</b><small>À encoder et à tester soi-même</small></div>
<div class="c" style="left:810px"><div class="p" style="color:#D53A1F">{PRECIO}</div><b>Carte configurée</b><small>NFC + QR, testée, livraison incluse</small></div>"""

P = ["Ouvre-t-elle la fenêtre d’avis ou seulement la fiche ?", "A-t-elle le NFC et le QR sur la même carte ?", "Est-elle testée avant l’envoi ?",
     "Peut-on changer le lien sans changer de carte ?", "Y a-t-il un abonnement mensuel ?"]
preguntas = f"""<style>{CSS}body{{width:1200px;height:900px;background:#F1E8DA}}.k{{position:absolute;left:150px;top:150px;width:900px;height:640px;background:#fff;border-radius:28px;padding:54px 64px;box-shadow:0 24px 50px rgba(60,40,20,.2)}}
.e{{color:#B5301A;font-size:16px;letter-spacing:1.5px}}h2{{font-size:46px;line-height:52px;margin:12px 0 34px}}.q{{display:flex;gap:22px;align-items:center;height:79px;border-top:1px solid #DDD3C4;font-size:25px}}.q span{{width:44px;height:44px;border-radius:12px;background:#D53A1F;display:grid;place-items:center}}.q svg{{width:26px}}</style>
<svg class="o" style="right:40px;top:-10px" width="180" height="260" viewBox="0 0 180 260" fill="none" stroke="#D53A1F" stroke-width="18" stroke-linecap="round"><path d="M20 65a64 64 0 0 1 0 90M65 20a128 128 0 0 1 0 180M110-25a192 192 0 0 1 0 270"/></svg>
<div class="k"><p class="e">AVANT D’ACHETER</p><h2>5 questions pour n’importe quelle carte avis</h2>{''.join(f'<div class="q"><span>{CHECK}</span>{q}</div>' for q in P)}</div>"""

redes = f"""<style>{CSS}body{{width:1200px;height:630px;background:#FBF6EE}}h1{{position:absolute;left:72px;top:72px;width:560px;font-size:62px;line-height:66px}}p{{position:absolute;left:72px;top:366px;width:540px;font-size:24px;line-height:34px;color:#6B6258}}
.f{{position:absolute;left:690px;top:40px;width:470px;height:550px;border-radius:32px;background:#F1E8DA}}.t{{position:absolute;background:#fff;border-radius:22px;padding:7px 17px;font:700 20px/28px 'Bricolage Grotesque';box-shadow:0 5px 12px rgba(60,40,20,.2)}}</style>
<h1>Peut-on trouver une carte avis moins chère&nbsp;?</h1><p>QR gratuit, carte générique ou carte configurée&nbsp;: ce que l’on paie en plus et quand c’est sans importance.</p><img class="o" style="left:70px;top:526px;width:196px" src="{LOGO}">
<div class="f"></div><div class="o papel" style="left:730px;top:90px"><i>★★★★★</i>Avis<img src="{QR}"></div><div class="o blanca" style="left:884px;top:128px;width:240px;height:150px">{ONDAS}<span>NFC</span></div>
<div class="o ft" style="left:800px;top:360px;width:310px;height:196px"></div><div class="t" style="left:712px;top:306px">0 €</div><div class="t" style="left:1030px;top:100px">2–20 €</div><div class="t" style="left:1000px;top:532px;background:#FFC23D">{PRECIO}</div>"""

with sync_playwright() as p:
    nav = p.chromium.launch(executable_path=args.chrome) if args.chrome else p.chromium.launch()
    for html, w, h, out, kw in [(opciones, 1200, 675, "img/blog/portada-mas-barata-fr.webp", dict(format="WEBP", quality=86, method=6)),
                                (preguntas, 1200, 900, "img/blog/mas-barata-preguntas-fr.webp", dict(format="WEBP", quality=86, method=6)),
                                (redes, 1200, 630, "img/og/blog-mas-barata-fr.jpg", dict(format="JPEG", quality=86, optimize=True, progressive=True))]:
        pg = nav.new_page(viewport={"width": w, "height": h})
        pg.set_content('<!doctype html><html lang="fr"><meta charset="utf-8"><body>' + html, wait_until="load")
        pg.evaluate("document.fonts.ready")
        Image.open(io.BytesIO(pg.screenshot())).convert("RGB").save(ROOT / out, **kw)
        print(out)
    nav.close()
