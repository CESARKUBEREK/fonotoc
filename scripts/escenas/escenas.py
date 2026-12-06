"""Genera las imágenes de tarjetas del sitio (img/tarjetas/) desde los lienzos de diseño.

Uso:
  python3 scripts/escenas/escenas.py LIENZOS ASSETS

LIENZOS: carpeta con una subcarpeta por lienzo, cada una con su project/*.dc.html
  wifi/       https://claude.ai/artifact/LsVbTLpnwJnGeWSi5zRC9o
  contacto/   https://claude.ai/artifact/Wxt3gE4bMNm9pKuE77Toao
  resenas/    https://claude.ai/artifact/KewBtJBJFQWLbq5CW6Ffte
  social/     https://claude.ai/artifact/2bD3AyBvrcJPygnmdKSi8r  (Instagram, WhatsApp, Reservas, Citas)
  propinas/   https://claude.ai/artifact/H37w3BX5bQg8TnMVnUx332  (Propinas, Eventos, Personalizadas)
ASSETS: ig-color.png, ig-white.svg, wa-color.svg, wa-white.svg (subidas de los lienzos) y
  fonts/ con bricolage-grotesque-latin(-ext)-opsz-normal.woff2 y DMSans.ttf.

Necesita Playwright con Chrome (/usr/bin/google-chrome), Pillow y numpy.
"""
import re, os, sys, tempfile
import numpy as np
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
T = os.path.join(ROOT, 'img', 'tarjetas')
BG = (240, 232, 220)

BLOBS = {'/_blob/8ba2d69dd7f821d313900607f6c5f7b8': 'ig-color.png', '/_blob/b60ef1aaaafaf784db0b9e44373afb82': 'ig-white.svg',
         '/_blob/6a431a3d4bd29ac9eb084fa5e62f3865': 'wa-color.svg', '/_blob/e25a34b2be2a35fcdc4e0c51b38d388f': 'wa-white.svg'}
CARDS = {
    'wifi-es-n': 'wifi/es-negro', 'wifi-es-b': 'wifi/es-blanco', 'wifi-fr-n': 'wifi/Main', 'wifi-fr-b': 'wifi/fr-blanco',
    'contacto-es-n': 'contacto/es-negro', 'contacto-es-b': 'contacto/es-blanco', 'contacto-fr-n': 'contacto/Main', 'contacto-fr-b': 'contacto/fr-blanco',
    'instagram-es-n': 'social/ig-es-negro', 'instagram-es-b': 'social/ig-es-blanco', 'instagram-fr-n': 'social/Main', 'instagram-fr-b': 'social/ig-fr-blanco',
    'whatsapp-es-n': 'social/wa-es-negro', 'whatsapp-es-b': 'social/wa-es-blanco', 'whatsapp-fr-n': 'social/wa-fr-negro', 'whatsapp-fr-b': 'social/wa-fr-blanco',
    'reservas-es-n': 'social/rv-es-negro', 'reservas-es-b': 'social/rv-es-blanco', 'reservas-fr-n': 'social/rv-fr-negro', 'reservas-fr-b': 'social/rv-fr-blanco',
    'citas-es-n': 'social/tu-es-negro', 'citas-es-b': 'social/tu-es-blanco', 'citas-fr-n': 'social/tu-fr-negro', 'citas-fr-b': 'social/tu-fr-blanco',
    'resena-h-fr': 'resenas/Main', 'resena-h-es': 'resenas/es-recto', 'resena-v-fr': 'resenas/fr-vertical', 'resena-v-es': 'resenas/es-vertical',
    'tip-es-n': 'propinas/tip-es-negro', 'tip-es-b': 'propinas/tip-es-blanco', 'tip-fr-n': 'propinas/Main', 'tip-fr-b': 'propinas/tip-fr-blanco',
}
for k in ['ev-boda', 'ev-congreso', 'pz-olivo', 'pz-marea']:
    for l in ['es', 'fr']:
        CARDS[f'{k}-{l}'] = f'propinas/{k}-{l}'


def fonts_css(A):
    f = f'file://{A}/fonts'
    return ("<style>"
            f"@font-face{{font-family:'Bricolage Grotesque';font-weight:200 800;src:url({f}/bricolage-grotesque-latin-opsz-normal.woff2) format('woff2');"
            "unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}"
            f"@font-face{{font-family:'Bricolage Grotesque';font-weight:200 800;src:url({f}/bricolage-grotesque-latin-ext-opsz-normal.woff2) format('woff2');"
            "unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}"
            f"@font-face{{font-family:'DM Sans';font-weight:100 1000;src:url({f}/DMSans.ttf) format('truetype')}}"
            "html,body{background:transparent}</style>")


def render(L, A, out):
    """Dibuja cada tarjeta del lienzo a 2x, con esquinas redondeadas y fondo transparente."""
    os.makedirs(out, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = b.new_page(viewport={'width': 900, 'height': 1400}, device_scale_factor=2)
        for name, src in CARDS.items():
            g, f = src.split('/')
            s = open(f'{L}/{g}/project/{f}.dc.html').read()
            m = re.search(r'<helmet>(.*?)</helmet>\s*(.*?)</x-dc>', s, re.S)
            head = re.sub(r'<link[^>]*>', '', m.group(1))  # fuentes locales en vez de Google Fonts
            body = m.group(2)
            for k, v in BLOBS.items():
                body = body.replace(k, f'file://{A}/{v}')
            body = body.replace('box-sizing: border-box;', 'box-sizing: border-box; border-radius: 30px; overflow: hidden;', 1)
            html = '<html><head><meta charset="utf-8">' + head + fonts_css(A) + '</head><body style="margin:0">' + body + '</body></html>'
            path = f'{out}/{name}.html'
            open(path, 'w').write(html)
            pg.goto('file://' + path)
            pg.wait_for_load_state('networkidle')
            pg.evaluate('document.fonts.ready')
            pg.wait_for_timeout(200)
            pg.query_selector('body > div').screenshot(path=f'{out}/{name}.png', omit_background=True)
        b.close()


def backdrop(size=(1400, 1148), base=BG):
    w, h = size
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.sqrt(((xx - w * 0.35) / w) ** 2 + ((yy - h * 0.25) / h) ** 2)
    f = 1.03 - 0.16 * d
    g = np.random.default_rng(3).normal(0, 1.6, (h, w))
    arr = np.stack([np.clip(base[i] * f + g, 0, 255) for i in range(3)] + [np.full((h, w), 255.0)], -1)
    return Image.fromarray(arr.astype('uint8'), 'RGBA')


def matte(card):
    a = np.asarray(card.convert('RGBA')).astype(np.float32)
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    light = 1.035 - 0.075 * ((xx / w) * 0.6 + (yy / h) * 0.4)  # luz desde arriba a la izquierda
    grain = np.random.default_rng(7).normal(0, 2.2, (h, w))   # grano mate
    for c in range(3):
        a[..., c] = np.clip(a[..., c] * light + grain, 0, 255)
    return Image.fromarray(a.astype('uint8'), 'RGBA')


def place(canvas, card, width, angle, cx, cy, shadow=True, thick=9):
    c = card.resize((width, round(card.height * width / card.width)), Image.LANCZOS)
    c = matte(c)
    r = c.rotate(angle, resample=Image.BICUBIC, expand=True)
    x = round(cx - r.width / 2); y = round(cy - r.height / 2)
    a = r.split()[3]
    if shadow:  # ambiente, media y de contacto
        pad = 120
        for blur, op, dx, dy in [(46, 0.20, 14, 40), (14, 0.22, 4, 14), (3, 0.30, 1, thick + 2)]:
            sh = Image.new('RGBA', r.size, (45, 32, 20, 0)); sh.putalpha(a.point(lambda v, op=op: int(v * op)))
            big = Image.new('RGBA', (r.width + 2 * pad, r.height + 2 * pad), (0, 0, 0, 0)); big.paste(sh, (pad, pad), sh)
            big = big.filter(ImageFilter.GaussianBlur(blur)); canvas.alpha_composite(big, (x - pad + dx, y - pad + dy))
    if thick:  # canto de PVC
        px = r.convert('RGB').resize((1, 1), Image.BOX).getpixel((0, 0))
        lum = sum(px) / 3
        base = (int(px[0] * 0.80), int(px[1] * 0.77), int(px[2] * 0.73)) if lum > 60 else tuple(min(255, int(c + 48)) for c in px)
        for i in range(thick, 0, -1):
            k = i / thick
            col = tuple(int(b * (0.78 + 0.22 * (1 - k))) for b in base)
            layer = Image.new('RGBA', r.size, col + (255,)); layer.putalpha(a)
            canvas.alpha_composite(layer, (x + round(i * 0.35), y + i))
    canvas.alpha_composite(r, (x, y))


def save(S, out):
    S.convert('RGB').save(out, 'WEBP', quality=88)


def scene(dark, white, out):
    S = backdrop()
    place(S, Image.open(dark), 800, 5, 470, 390)
    place(S, Image.open(white), 800, -3, 925, 760)
    save(S, out)


def pack(C, lang, out):
    S = backdrop()
    d = ImageDraw.Draw(S); d.rectangle([0, 760, 1400, 1148], fill=(232, 220, 199, 255))
    v = Image.open(f'{C}/resena-v-{lang}.png'); h = Image.open(f'{C}/resena-h-{lang}.png')
    place(S, v, 392, 0, 345, 455)
    st = Image.new('RGBA', S.size, (0, 0, 0, 0)); sd = ImageDraw.Draw(st)  # soporte de acrílico
    sd.rounded_rectangle([112, 742, 582, 812], 8, fill=(255, 255, 255, 110), outline=(255, 255, 255, 200), width=3)
    S.alpha_composite(st)
    place(S, h, 650, -5, 965, 445)
    place(S, h, 660, 3, 920, 840)
    save(S, out)


def flat(card, size, out):
    Image.open(card).resize(size, Image.LANCZOS).save(out, 'WEBP', quality=90)


def tres(C, lang, out):
    S = backdrop()
    place(S, Image.open(f'{C}/contacto-{lang}-n.png'), 700, 10, 418, 335)
    place(S, Image.open(f'{C}/wifi-{lang}-b.png'), 700, 3, 697, 562)
    place(S, Image.open(f'{C}/whatsapp-{lang}-n.png'), 700, -7, 960, 800)
    save(S, out)


def main(L, A):
    C = tempfile.mkdtemp(prefix='tarjetas-')
    render(L, A, C)
    for lang in ['es', 'fr']:
        for kind in ['wifi', 'contacto', 'instagram', 'whatsapp', 'reservas', 'citas']:
            scene(f'{C}/{kind}-{lang}-n.png', f'{C}/{kind}-{lang}-b.png', f'{T}/escena-{kind}-{lang}.webp')
        scene(f'{C}/tip-{lang}-n.png', f'{C}/tip-{lang}-b.png', f'{T}/escena-propinas-{lang}.webp')
        S = backdrop()  # eventos: pila de invitaciones de boda + congreso
        boda = Image.open(f'{C}/ev-boda-{lang}.png')
        for dx, dy, a in [(-40, -60, 8), (-20, -30, 6.5)]:
            place(S, boda, 800, a, 470 + dx, 400 + dy)
        place(S, boda, 800, 5, 470, 400)
        place(S, Image.open(f'{C}/ev-congreso-{lang}.png'), 800, -3, 925, 770)
        save(S, f'{T}/escena-eventos-{lang}.webp')
        S = backdrop()
        place(S, Image.open(f'{C}/pz-olivo-{lang}.png'), 800, 5, 470, 390)
        place(S, Image.open(f'{C}/pz-marea-{lang}.png'), 800, -3, 925, 760)
        save(S, f'{T}/escena-personalizada-{lang}.webp')
        pack(C, lang, f'{T}/escena-pack-{lang}.webp')
        tres(C, lang, f'{T}/escena-tres-{lang}.webp')
        flat(f'{C}/resena-h-{lang}.png', (1284, 810), f'{T}/resena-horizontal-{lang}.webp')
        flat(f'{C}/resena-v-{lang}.png', (810, 1284), f'{T}/resena-vertical-{lang}.webp')
        flat(f'{C}/wifi-{lang}-b.png', (1284, 810), f'{T}/wifi-blanco-{lang}.webp')
        flat(f'{C}/wifi-{lang}-n.png', (1284, 810), f'{T}/wifi-negro-{lang}.webp')
    print('tarjetas en', C)


if __name__ == '__main__':
    main(os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2]))
