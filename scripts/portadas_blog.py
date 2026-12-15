#!/usr/bin/env python3
"""Portadas 16:9 de los artículos del blog: img/blog/portada-<nombre>.webp (1200 × 675)
y su versión para redes sociales: img/og/blog-<nombre>.jpg (1200 × 630).

Cada artículo tiene la suya y no se repiten (lo comprueba tests/blog-portadas.test.js).
Después hay que ejecutar `npm run generar`. Requisito: pip install pillow numpy
"""
import pathlib

import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
W, H = 1200, 675

# nombre: (imagen de origen, modo). Un número recorta a 16:9 con ese centro vertical (0 arriba, 1 abajo);
# «ampliar» conserva la escena entera y alarga el fondo liso a los lados.
PORTADAS = {
    "mas-resenas-es": ("foto-badge-resenas-es", 0.60),
    "comparativa-es": ("foto-resena-horizontal-es", 0.5),
    "wifi-es": ("foto-wifi-es", 0.55),
    "que-es-nfc-es": ("foto-tres-es", 0.5),
    "empresas-es": ("foto-personalizada-es", 0.5),
    "ventas-es": ("escena-contacto-es", "ampliar"),
    "inmobiliarias-es": ("escena-visitas-es", "ampliar"),
    "empresas-fr": ("foto-personnalisee-fr", 0.5),
    "ventas-fr": ("foto-contacto-fr", 0.45),
    "mas-resenas-fr": ("foto-badge-avis-fr", 0.60),
    "comparativa-fr": ("foto-avis-horizontal-fr", 0.62),
    "wifi-fr": ("escena-wifi-fr", "ampliar"),
    "que-es-nfc-fr": ("foto-tres-fr", 0.5),
    "inmobiliarias-fr": ("escena-visitas-fr", "ampliar"),
}


def recortar(im, centro):
    alto = round(im.width * H / W)
    y = min(max(round(im.height * centro - alto / 2), 0), im.height - alto)
    return im.crop((0, y, im.width, y + alto)).resize((W, H), Image.LANCZOS)


def ampliar(im):
    im = im.resize((round(im.width * H / im.height), H), Image.LANCZOS)
    a = np.asarray(im)
    izq = (W - im.width) // 2
    return Image.fromarray(np.pad(a, ((0, 0), (izq, W - im.width - izq), (0, 0)), mode="edge"))


for nombre, (origen, modo) in PORTADAS.items():
    im = Image.open(ROOT / f"img/tarjetas/{origen}.webp").convert("RGB")
    portada = ampliar(im) if modo == "ampliar" else recortar(im, modo)
    out = ROOT / f"img/blog/portada-{nombre}.webp"
    portada.save(out, "WEBP", quality=84, method=6)
    if not nombre.startswith("inmobiliarias"):  # estas ya tienen portada con texto (scripts/og_cover.py)
        portada.crop((0, 22, W, 652)).save(ROOT / f"img/og/blog-{nombre}.jpg", "JPEG", quality=86, optimize=True, progressive=True)
    print(out.name, out.stat().st_size // 1024, "KB")
