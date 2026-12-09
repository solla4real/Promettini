# Fotogrammi di scatto e parata di Julius, ricavati dai suoi fotogrammi esistenti
# (assets/sprites/julius/) spostando righe di pixel, schiacciando e aggiungendo
# il disco solare della parata disegnato a pixel. Sono provvisori: si possono
# ridisegnare a mano tenendo tela (130x126), nomi e piedi (51,114).
#
#   python3 tools/julius-difesa.py      (dalla cartella roguelite-gotico)
#
# Scrive dash_0..5, parry_0..5, parryHit_0..5 in assets/sprites/julius/.
import math, os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(HERE, '..', 'assets', 'sprites', 'julius')
W, H = 130, 126
PX, PY = 51, 114          # piedi

def load(name):
    return Image.open(os.path.join(DIR, name + '.png')).convert('RGBA')

def save(im, name):
    im.save(os.path.join(DIR, name + '.png'))

def shear(im, amount):
    """Inclina: i piedi restano fermi, la testa si sposta di `amount` px (+ avanti)."""
    out = Image.new('RGBA', (W, H))
    src, dst = im.load(), out.load()
    for y in range(H):
        k = max(0.0, (PY - y) / 100.0)
        dx = int(round(amount * k))
        for x in range(W):
            sx = x - dx
            if 0 <= sx < W:
                dst[x, y] = src[sx, y]
    return out

def squash(im, sx, sy):
    """Schiaccia o allunga attorno ai piedi (pixel netti)."""
    out = Image.new('RGBA', (W, H))
    src, dst = im.load(), out.load()
    for y in range(H):
        for x in range(W):
            ox = PX + (x - PX) / sx
            oy = PY + (y - PY) / sy
            ix, iy = int(math.floor(ox + 0.5)), int(math.floor(oy + 0.5))
            if 0 <= ix < W and 0 <= iy < H:
                dst[x, y] = src[ix, iy]
    return out

def shift(im, dx, dy=0):
    out = Image.new('RGBA', (W, H))
    out.alpha_composite(im, (dx, dy)) if dx >= 0 and dy >= 0 else out.paste(im, (dx, dy), im)
    return out

def strip_fx(im):
    """Toglie le scintille dorate staccate dal corpo (pixel gialli chiari isolati)."""
    out = im.copy()
    p = out.load()
    for y in range(H):
        for x in range(W):
            r, g, b, a = p[x, y]
            if a and r > 200 and g > 150 and b < 140 and (x < 30 or x > 100):
                p[x, y] = (0, 0, 0, 0)
    return out

GOLD = [(255, 255, 255), (255, 246, 200), (255, 213, 107), (242, 193, 78), (224, 138, 30)]

def put(px, x, y, c, a=255):
    if 0 <= x < W and 0 <= y < H:
        r0, g0, b0, a0 = px[x, y]
        if a >= 255 or a0 == 0:
            px[x, y] = (c[0], c[1], c[2], max(a, a0) if a0 else a)
        else:
            t = a / 255
            px[x, y] = (int(r0 + (c[0] - r0) * t), int(g0 + (c[1] - g0) * t), int(b0 + (c[2] - b0) * t), 255)

def sun_disc(im, cx, cy, r, rays=8, ray_len=0, rot=0.0, fill=0.0, ring=2, broken=0.0, behind=False):
    """Disco solare a pixel: anello, raggi a triangolo, interno velato."""
    layer = Image.new('RGBA', (W, H))
    px = layer.load()
    R = r + ray_len + 3
    for y in range(cy - R, cy + R + 1):
        for x in range(cx - R, cx + R + 1):
            dx, dy = x - cx, (y - cy) * 1.15          # un po' schiacciato: è di taglio verso chi guarda
            d = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)
            if broken and (math.sin(ang * 5 + rot * 7) > 1 - broken * 2):
                continue
            if abs(d - r) <= ring / 2:
                put(px, x, y, GOLD[1] if d < r else GOLD[2])
            elif abs(d - r) <= ring / 2 + 1:
                put(px, x, y, GOLD[4])
            elif d < r - ring / 2 and fill > 0:
                # velo a retino (pixel pieni a scacchiera, più fitto al centro)
                dens = fill * (1.3 - d / r)
                lvl = 0 if dens > 0.75 else 1 if dens > 0.45 else 2 if dens > 0.2 else 3
                if lvl == 0 or (lvl == 1 and (x + y) % 2 == 0) or (lvl == 2 and x % 2 == 0 and y % 2 == 0):
                    put(px, x, y, GOLD[0] if d < r * 0.4 else GOLD[1])
            elif d > r + ring / 2 + 1 and ray_len > 0:
                a = (ang / (2 * math.pi) * rays + rot * rays)
                f = abs(a - round(a))
                out = d - r - ring / 2 - 1
                if out < ray_len and f < 0.16 * (1 - out / (ray_len + 1)):
                    put(px, x, y, GOLD[1] if out < ray_len * 0.4 else GOLD[3])
    res = Image.new('RGBA', (W, H))
    if behind:
        res.alpha_composite(layer); res.alpha_composite(im)
    else:
        res.alpha_composite(im); res.alpha_composite(layer)
    return res

def glow_edges(im, color=(255, 213, 107), side=1):
    """Contorno dorato sul lato davanti (energia del respiro)."""
    out = im.copy()
    src, dst = im.load(), out.load()
    for y in range(H):
        for x in range(W):
            if src[x, y][3] == 0:
                n = src[x - side, y] if 0 <= x - side < W else (0, 0, 0, 0)
                if n[3] > 0 and y < 80:
                    dst[x, y] = (*color, 200)
    return out

# ---------- scatto ----------
run = [load(f'run_{i}') for i in range(8)]
idle0 = load('idle_0')
dash = [
    shear(squash(run[0], 1.05, 0.9), -3),            # si abbassa, carica
    shear(squash(run[2], 1.1, 0.9), 14),             # parte: tutto in avanti
    shear(squash(run[3], 1.12, 0.88), 16),           # in volo
    shear(squash(run[4], 1.1, 0.9), 12),
    shear(squash(run[6], 1.04, 0.94), -5),           # frena
    squash(idle0, 1.04, 0.95),                       # si rimette
]
dash[1] = glow_edges(dash[1], side=1)
dash[2] = glow_edges(dash[2], side=1)
for i, im in enumerate(dash):
    save(im, f'dash_{i}')

# ---------- parata (guardia alzata) ----------
a4, a5 = strip_fx(load('attack_4')), strip_fx(load('attack_5'))
CX, CY = 88, 50           # davanti ai pugni
g0 = shear(squash(a4, 1.0, 0.97), -2)
g1 = shear(squash(a5, 1.02, 0.95), -3)
parry = [
    g0,
    sun_disc(g1, CX, CY, 7, ring=1, fill=0.3),
    sun_disc(g1, CX, CY, 12, ray_len=4, ring=2, fill=0.35, rot=0.0),
    sun_disc(g1, CX, CY, 13, ray_len=5, ring=2, fill=0.45, rot=0.06),
    sun_disc(g1, CX, CY, 12, ray_len=4, ring=2, fill=0.35, rot=0.12),
    shear(squash(a4, 1.0, 0.98), -1),
]
for i, im in enumerate(parry):
    save(im, f'parry_{i}')

# ---------- parata riuscita ----------
i2, i3 = load('idle_2'), load('idle_3')
hit = [
    sun_disc(shift(g1, -2), CX - 2, CY, 16, ray_len=10, ring=3, fill=1.0, rot=0.03),     # il colpo si infrange sul disco
    sun_disc(shear(shift(g1, -4), -5), CX - 1, CY, 19, ray_len=7, ring=2, fill=0.45, rot=0.1, broken=0.35),
    sun_disc(shift(i3, -2), CX + 3, CY, 21, ray_len=4, ring=1, rot=0.16, broken=0.6),   # grido, l'energia si apre
    i3,
    i2,
    a5,
]
for i, im in enumerate(hit):
    save(im, f'parryHit_{i}')
print('ok')
