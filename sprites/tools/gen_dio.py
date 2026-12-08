"""Draws the pixel-art animations of "Dio" at the same scale as Jona:
128x128 frames, feet at (56, 116), ~78 px tall, 3/4 view facing right.

Usage: python3 sprites/tools/gen_dio.py [output_dir]
Every frame is a pose (lean, leg/arm angles, coat, scarf...). Each body part is a
shape that gets cel-shaded (light top-left, dark bottom-right) and outlined.
"""
import json
import math
import os
import random
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

C = 128
GROUND = 116
ANCHOR_X = 56
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'dio')

OUTLINE = (11, 6, 16)
# material: (light, base, dark, darkest)
MAT = {
    'skin': ((252, 218, 172), (243, 196, 144), (210, 152, 110), (170, 112, 82)),
    'hair': ((255, 242, 160), (246, 204, 86), (206, 148, 48), (150, 96, 36)),
    'coat': ((132, 110, 196), (90, 68, 152), (62, 44, 108), (42, 28, 74)),
    'lining': ((70, 50, 120), (50, 34, 90), (38, 24, 68), (28, 16, 50)),
    'gold': ((255, 232, 140), (228, 178, 72), (166, 112, 40), (120, 76, 30)),
    'sleeve': ((246, 208, 112), (218, 164, 66), (168, 114, 42), (124, 80, 34)),
    'vest': ((166, 106, 76), (118, 74, 54), (84, 52, 42), (58, 34, 32)),
    'cravat': ((255, 252, 244), (232, 226, 216), (178, 170, 176), (130, 122, 136)),
    'pants': ((72, 68, 82), (48, 46, 58), (34, 32, 42), (24, 22, 32)),
    'boot': ((166, 104, 76), (116, 72, 52), (82, 50, 42), (56, 31, 30)),
    'glove': ((142, 90, 62), (98, 60, 44), (68, 40, 36), (46, 24, 26)),
    'scarf': ((255, 230, 126), (242, 192, 62), (194, 138, 40), (146, 96, 32)),
    'scarf2': ((236, 186, 70), (194, 138, 40), (150, 100, 34), (120, 76, 30)),
    'blade': ((252, 254, 255), (206, 214, 230), (132, 142, 164), (90, 98, 120)),
    'grip': ((130, 96, 180), (90, 60, 130), (60, 40, 92), (40, 26, 64)),
}
EYE = OUTLINE
IRIS = (170, 36, 48)
WHITE = (246, 238, 224)
MOUTH = (112, 30, 38)
GEM = (210, 28, 52)
GEM_L = (255, 140, 140)


def dd(theta):
    """Unit vector at an angle from 'down', positive = forward (right)."""
    r = math.radians(theta)
    return (math.sin(r), math.cos(r))


def add(p, v, k=1.0):
    return (p[0] + v[0] * k, p[1] + v[1] * k)


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


class Shape:
    """A binary mask built from simple primitives."""

    def __init__(self, size=C):
        self.im = Image.new('L', (size, size), 0)
        self.d = ImageDraw.Draw(self.im)

    def capsule(self, a, b, r, r2=None):
        r2 = r if r2 is None else r2
        n = int(max(abs(b[0] - a[0]), abs(b[1] - a[1]))) + 1
        for i in range(n + 1):
            t = i / n
            x, y = lerp(a, b, t)
            rr = r + (r2 - r) * t
            self.d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=255)
        return self

    def poly(self, pts):
        self.d.polygon([(round(x), round(y)) for x, y in pts], fill=255)
        return self

    def ellipse(self, cx, cy, rx, ry):
        self.d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
        return self

    def mask(self):
        return np.asarray(self.im) > 127


def shift(m, dx, dy):
    out = np.zeros_like(m)
    h, w = m.shape
    xs0, xs1 = max(0, dx), min(w, w + dx)
    ys0, ys1 = max(0, dy), min(h, h + dy)
    out[ys0:ys1, xs0:xs1] = m[ys0 - dy:ys1 - dy, xs0 - dx:xs1 - dx]
    return out


class Canvas:
    def __init__(self, size=C):
        self.size = size
        self.a = np.zeros((size, size, 4), np.uint8)

    def put(self, m, mat, outline=True, band=2, light=True):
        if not m.any():
            return
        L, B, D, DD = MAT[mat]
        if outline:
            ring = ndimage.binary_dilation(m) & ~m
            self.a[ring] = OUTLINE + (255,)
        col = np.zeros(m.shape + (3,), np.uint8)
        col[:] = B
        dark = m & (~shift(m, -band, 0) | ~shift(m, 0, -band))      # near the right/bottom edge
        darkest = m & ~shift(m, -1, -1) & dark
        lit = m & (~shift(m, 1, 0) | ~shift(m, 0, 1)) & ~dark          # top/left rim
        col[dark] = D
        col[darkest] = DD
        if light:
            col[lit] = L
        self.a[m, :3] = col[m]
        self.a[m, 3] = 255

    def px(self, x, y, c, a=255):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < self.size and 0 <= y < self.size:
            self.a[y, x] = tuple(c) + (a,)

    def line(self, p0, p1, c):
        n = int(max(abs(p1[0] - p0[0]), abs(p1[1] - p0[1]))) + 1
        for i in range(n + 1):
            x, y = lerp(p0, p1, i / n)
            self.px(x, y, c)

    def image(self):
        return Image.fromarray(self.a, 'RGBA')


# ---------------------------------------------------------------- head ----
def head_image(expr):
    """34x34 head, facing right in 3/4. The neck attaches at (16, 30)."""
    S = 34
    cv = Canvas(S)
    back = Shape(S).ellipse(14, 13, 10, 9)
    for t in ([(6, 8), (9, 4), (1, 3)], [(4, 12), (6, 7), (-1, 9)], [(4, 16), (5, 11), (0, 19)],
              [(6, 19), (8, 14), (3, 24)], [(9, 6), (14, 3), (4, 1)], [(13, 4), (19, 3), (11, 0)],
              [(18, 4), (23, 6), (20, 0)], [(9, 20), (12, 17), (9, 26)]):
        back.poly(t)
    cv.put(back.mask(), 'hair')
    face = Shape(S).ellipse(19, 17, 7, 8).poly([(13, 19), (26, 18), (24, 25), (18, 27), (14, 23)])
    face.ellipse(12, 18, 2.5, 3)
    cv.put(face.mask(), 'skin', band=1)
    cv.px(12, 18, MAT['skin'][3]); cv.px(12, 19, MAT['skin'][2])
    bangs = Shape(S)
    for t in ([(11, 8), (18, 7), (14, 16)], [(15, 7), (23, 8), (19, 14)], [(20, 7), (27, 10), (25, 15)],
              [(9, 9), (14, 10), (11, 21)], [(12, 6), (26, 6), (26, 10), (12, 11)]):
        bangs.poly(t)
    cv.put(bangs.mask(), 'hair', outline=False, band=1)
    for x, y in ((14, 6), (15, 5), (19, 5), (20, 4), (9, 8), (7, 12)):
        cv.px(x, y, MAT['hair'][0])
    for x, y in ((14, 14), (19, 12), (25, 13), (11, 19)):
        cv.px(x, y, MAT['hair'][3])
    for x in range(15, 26):
        if cv.a[15, x, :3].tolist() == list(MAT['skin'][1]):
            cv.px(x, 15, MAT['skin'][2])
    if expr == 'hurt':
        for x in (16, 17, 18): cv.px(x, 18, EYE)
        for x in (22, 23): cv.px(x, 18, EYE)
        cv.px(16, 16, MAT['hair'][3]); cv.px(17, 15, MAT['hair'][3]); cv.px(23, 15, MAT['hair'][3])
    else:
        for x in (16, 17, 18): cv.px(x, 17, EYE)
        cv.px(16, 18, WHITE); cv.px(17, 18, IRIS); cv.px(18, 18, EYE)
        cv.px(22, 17, EYE); cv.px(23, 17, EYE); cv.px(22, 18, IRIS); cv.px(23, 18, EYE)
        for x, y in ((15, 15), (16, 15), (17, 16), (18, 16)): cv.px(x, y, MAT['hair'][3])
        for x, y in ((21, 16), (22, 15), (23, 15)): cv.px(x, y, MAT['hair'][3])
    cv.px(24, 20, MAT['skin'][2]); cv.px(25, 21, MAT['skin'][2]); cv.px(26, 20, MAT['skin'][1])
    if expr == 'shout':
        for x, y in ((20, 23), (21, 23), (22, 23), (20, 24), (21, 24), (22, 24), (21, 25)):
            cv.px(x, y, MOUTH)
        cv.px(20, 23, WHITE); cv.px(21, 23, WHITE)
    elif expr == 'hurt':
        for x, y in ((20, 24), (21, 23), (22, 24), (23, 24)): cv.px(x, y, MOUTH)
    else:  # confident smirk
        for x, y in ((20, 24), (21, 24), (22, 24), (23, 23)): cv.px(x, y, MOUTH)
    return cv.image()


HEADS = {e: head_image(e) for e in ('normal', 'shout', 'hurt')}

# ---------------------------------------------------------------- body ----
DEFAULT = dict(x=ANCHOR_X, lean=2, bob=0, hip_y=80, ground=True,
               bl=(-10, -4), fl=(10, 4), ba=(15, 20), fa=(-15, -20), fore_b=10, fore_f=10,
               behind=(), arm_order=('b', 'f'), coat=10, sc_phase=0.0, sc_amp=2.0, sc_up=0.0, sc_len=1.0,
               expr='normal', knife=None, flash=False, spread=4)


def geometry(p, hx, hy):
    L = p['lean']
    H = (hx, hy)
    spine = 18 - p['bob']
    N = (hx + math.sin(math.radians(L)) * spine, hy - math.cos(math.radians(L)) * spine)
    fwd = (math.cos(math.radians(L)), math.sin(math.radians(L)))
    dn = (-fwd[1], fwd[0])
    g = dict(H=H, N=N, fwd=fwd, dn=dn, L=L)
    for side, key, off in (('b', 'bl', -p['spread']), ('f', 'fl', p['spread'])):
        th, sh = p[key]
        hip = add(H, fwd, off)
        K = add(hip, dd(th - L), 16)
        A = add(K, dd(sh - L), 15)
        foot = add(A, dd(sh - L + 90), 6)
        g['leg' + side] = (hip, K, A, foot)
    for side, key, off, fore in (('b', 'ba', -11, 'fore_b'), ('f', 'fa', 10, 'fore_f')):
        ua, fa = p[key]
        Sh = add(add(N, dn, 4), fwd, off)
        E = add(Sh, dd(ua - L), 11)
        W = add(E, dd(fa - L), p[fore])
        g['arm' + side] = (Sh, E, W)
    return g


def draw_scarf(cv, g, p):
    N, fwd, dn = g['N'], g['fwd'], g['dn']
    base = add(add(N, fwd, -5), dn, 2)
    for tail, (length, ph, r0) in enumerate(((20, 1.1, 2.4), (26, 0.0, 3.0))):
        n = int(length * p['sc_len'])
        pts = []
        up = p['sc_up']
        for i in range(n + 1):
            k = i / n
            x = base[0] - i * (1.0 if up >= 0 else 0.45)
            y = base[1] + tail * 2 + p['sc_amp'] * 1.6 * k * math.sin(p['sc_phase'] + ph - i * 0.32)
            y += i * (0.45 - 0.75 * up) if up >= 0 else -up * i * 0.9
            pts.append((x, y))
        sh = Shape()
        for i in range(n):
            sh.capsule(pts[i], pts[i + 1], r0 - (r0 - 1.2) * i / n)
        cv.put(sh.mask(), 'scarf' if tail else 'scarf2')


def draw_leg(cv, leg):
    hip, K, A, foot = leg
    cv.put(Shape().capsule(hip, K, 4.4, 3.6).capsule(K, lerp(K, A, 0.3), 3.6, 3.4).mask(), 'pants')
    cv.put(Shape().capsule(lerp(K, A, 0.18), A, 3.8, 3.4).capsule(A, foot, 3.4, 2.8).mask(), 'boot')
    # boot top: a light fold across the shin instead of a round cuff
    sd = (A[0] - K[0], A[1] - K[1]); ln = math.hypot(*sd) or 1
    perp = (-sd[1] / ln, sd[0] / ln)
    top = lerp(K, A, 0.22)
    cv.line(add(top, perp, -3), add(top, perp, 3), MAT['boot'][0])
    cv.line(add(add(top, perp, -3), sd, 1 / ln), add(add(top, perp, 3), sd, 1 / ln), MAT['boot'][2])
    down = (A[0] - K[0], A[1] - K[1])
    cv.line(add(A, down, 0.22), add(foot, down, 0.18), MAT['boot'][3])


def draw_knife(cv, W, ang):
    a = math.radians(ang)
    u, v = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
    cv.put(Shape().capsule(add(W, u, -4), add(W, u, 1), 1.6).mask(), 'grip')
    blade = Shape().poly([add(add(W, u, 4), v, 1.6), add(add(W, u, 4), v, -1.6),
                          add(add(W, u, 15), v, -0.8), add(W, u, 18), add(add(W, u, 15), v, 1.2)])
    cv.put(blade.mask(), 'blade', band=1)
    cv.line(add(add(W, u, 5), v, 0.5), add(add(W, u, 15), v, 0.3), MAT['blade'][0])
    cv.put(Shape().capsule(add(add(W, u, 3), v, 4), add(add(W, u, 3), v, -4), 1.2).mask(), 'gold', band=1)
    cv.put(Shape().ellipse(*add(W, u, -5), 1.6, 1.6).mask(), 'gold', band=1)


def draw_arm(cv, arm, knife=None):
    Sh, E, W = arm
    cv.put(Shape().capsule(Sh, E, 3.4, 3.0).mask(), 'sleeve')
    cv.put(Shape().capsule(E, lerp(E, W, 0.55), 3.0).mask(), 'sleeve')
    if knife is not None:
        draw_knife(cv, W, knife)
    cv.put(Shape().capsule(lerp(E, W, 0.5), W, 3.4, 3.2).mask(), 'glove')
    cv.put(Shape().capsule(lerp(E, W, 0.45), lerp(E, W, 0.55), 3.9).mask(), 'glove', band=1)
    cv.put(Shape().ellipse(W[0], W[1], 3.7, 3.5).mask(), 'glove')
    cv.px(W[0] + 1, W[1] - 1, MAT['glove'][0])


def draw_coat_back(cv, g, p):
    H, fwd, dn, L = g['H'], g['fwd'], g['dn'], g['L']
    c = p['coat']
    a, b = add(add(H, fwd, -8), dn, -2), add(add(H, fwd, 5), dn, -2)
    bb = add(a, dd(-L - c - 6), 30)
    bm = add(lerp(a, b, 0.5), dd(-L - c * 0.8), 29)
    bf = add(b, dd(-L - c * 0.55), 25)
    cv.put(Shape().poly([a, b, bf, bm, bb]).mask(), 'coat')
    inner = Shape().poly([add(a, fwd, 3), b, add(bf, fwd, -2), add(bm, dn, -2), add(add(bb, fwd, 3), dn, -3)])
    cv.put(inner.mask(), 'lining', outline=False)
    cv.put(Shape().capsule(bb, bm, 1.3).capsule(bm, bf, 1.3).mask(), 'gold', outline=False, band=1)


def draw_coat_front(cv, g, p):
    H, fwd, dn, L = g['H'], g['fwd'], g['dn'], g['L']
    c = p['coat']
    if c > 25:
        return
    a, b = add(add(H, fwd, -10), dn, -1), add(add(H, fwd, -6), dn, -1)
    ba = add(a, dd(-L - c * 0.9 - 8), 22)
    bb = add(b, dd(-L - c * 0.6 - 4), 20)
    cv.put(Shape().poly([a, b, bb, ba]).mask(), 'coat')
    cv.put(Shape().capsule(b, bb, 1.0).capsule(bb, ba, 1.1).mask(), 'gold', outline=False, band=1)


def draw_torso(cv, g, p):
    H, N, fwd, dn = g['H'], g['N'], g['fwd'], g['dn']
    P = lambda base, f, d: add(add(base, fwd, f), dn, d)
    cv.put(Shape().poly([P(N, -11, 3), P(N, 10, 3), P(N, 11, 8), P(H, 8, -1), P(H, -8, -1), P(N, -12, 8)]).mask(), 'coat')
    cv.put(Shape().poly([P(N, -3, 5), P(N, 6, 5), P(H, 5, -2), P(H, -3, -2)]).mask(), 'vest', outline=False)
    for f0, f1 in ((-3.5, -3.5), (6.5, 5.5)):
        cv.put(Shape().capsule(P(N, f0, 5), P(H, f1, -2), 0.9).mask(), 'gold', outline=False, band=1)
    for k in (0.35, 0.55, 0.75):
        q = lerp(P(N, 1.5, 7), P(H, 1, -3), k)
        cv.px(q[0], q[1], MAT['gold'][1]); cv.px(q[0] + 1, q[1], MAT['gold'][2])
    cv.put(Shape().capsule(P(H, -8, -3), P(H, 8, -3), 1.6).mask(), 'vest', outline=False, band=1)
    cv.put(Shape().poly([P(H, 0, -5), P(H, 3.5, -5), P(H, 3.5, -1), P(H, 0, -1)]).mask(), 'gold', band=1)
    for off in (-11, 10):
        sp = P(N, off, 4.5)
        cv.put(Shape().ellipse(sp[0], sp[1], 4.2, 3.8).mask(), 'sleeve')
    cv.put(Shape().poly([P(N, -8, 4), P(N, -6, -5), P(N, 0, -4), P(N, 3, 3)]).mask(), 'coat')
    cv.put(Shape().capsule(P(N, -6, -5), P(N, 0, -4), 0.9).mask(), 'gold', outline=False, band=1)
    cr = Shape().ellipse(*P(N, 1.5, 4.5), 3.6, 3.4).poly([P(N, -1, 6), P(N, 4, 6), P(N, 2.5, 12), P(N, 0.5, 12)])
    cv.put(cr.mask(), 'cravat', band=1)
    gp = P(N, 1.5, 4)
    cv.px(gp[0], gp[1], GEM); cv.px(gp[0] + 1, gp[1], GEM); cv.px(gp[0], gp[1] + 1, GEM)
    cv.px(gp[0] + 1, gp[1] + 1, (140, 20, 36)); cv.px(gp[0], gp[1], GEM_L)


def render_char(pose):
    p = dict(DEFAULT); p.update(pose)
    g = geometry(p, p['x'], p['hip_y'])
    if p['ground']:
        low = max(g['legb'][2][1], g['legb'][3][1], g['legf'][2][1], g['legf'][3][1])
        g = geometry(p, p['x'], p['hip_y'] + (GROUND - 4 - low))
    cv = Canvas()
    draw_scarf(cv, g, p)
    for k in p['arm_order']:
        if k in p['behind']:
            draw_arm(cv, g['arm' + k], p['knife'] if k == 'f' else None)
    draw_coat_back(cv, g, p)
    for k in sorted(('b', 'f'), key=lambda k: g['leg' + k][3][0]):  # the leg further back first
        draw_leg(cv, g['leg' + k])
    draw_coat_front(cv, g, p)
    draw_torso(cv, g, p)
    head = HEADS[p['expr']]
    N = g['N']
    hx, hy = int(round(N[0] - 15 + p['lean'] * 0.08)), int(round(N[1] - 27))
    im = cv.image()
    im.paste(head, (hx, hy), head)
    cv.a = np.array(im)
    for k in p['arm_order']:
        if k not in p['behind']:
            draw_arm(cv, g['arm' + k], p['knife'] if k == 'f' else None)
    a = cv.a
    if p['flash']:
        body = (a[..., 3] > 0) & ~np.all(a[..., :3] == OUTLINE, axis=2)
        a[body, :3] = 255
    return Image.fromarray(a, 'RGBA'), g


# ------------------------------------------------------------- effects ----
def shadow(cx, rx=15, alpha=90):
    im = Image.new('RGBA', (C, C), (0, 0, 0, 0))
    ImageDraw.Draw(im).ellipse([cx - rx, GROUND - 3, cx + rx, GROUND + 2], fill=(8, 4, 16, alpha))
    return im


def sparkle(im, x, y, size=3, c=(255, 236, 160)):
    d = ImageDraw.Draw(im)
    for k in range(1, size + 1):
        a = 255 if k < size else 140
        for qx, qy in ((x + k, y), (x - k, y), (x, y + k), (x, y - k)):
            d.point((qx, qy), fill=c + (a,))
    d.point((x, y), fill=(255, 255, 255, 255))


def arc(center, r0, r1, a0, a1, alpha=230):
    im = Image.new('RGBA', (C, C), (0, 0, 0, 0))
    pix = im.load()
    for x in range(C):
        for y in range(C):
            dx, dy = x - center[0], y - center[1]
            d = math.hypot(dx, dy)
            ang = math.degrees(math.atan2(dy, dx))
            if r0 <= d <= r1 and a0 <= ang <= a1:
                t = (ang - a0) / (a1 - a0)
                c = (255, 252, 226) if d > r1 - 2 else (255, 204, 86)
                pix[x, y] = c + (int(alpha * (0.2 + 0.8 * t)),)
    return im


def aura(char, seed):
    rnd = random.Random(seed)
    mask = np.asarray(char)[..., 3] > 0
    back = Image.new('RGBA', (C, C), (0, 0, 0, 0))
    d = ImageDraw.Draw(back)
    cols = np.where(mask.any(0))[0]
    for _ in range(12):
        x = int(rnd.choice(cols))
        top = int(np.where(mask[:, x])[0].min())
        h = rnd.randint(10, 24); w = rnd.randint(3, 6)
        d.polygon([(x - w, top + 10), (x + w, top + 10), (x + rnd.randint(-3, 3), top - h)], fill=(140, 80, 220, 140))
        d.polygon([(x - 1, top + 8), (x + 1, top + 8), (x, top - h + 7)], fill=(255, 214, 110, 190))
    g3 = ndimage.binary_dilation(mask, iterations=3); g1 = ndimage.binary_dilation(mask, iterations=1)
    arr = np.array(back)
    arr[g3 & ~mask] = (150, 90, 230, 110)
    arr[g1 & ~mask] = (255, 214, 100, 200)
    back = Image.fromarray(arr, 'RGBA')
    ImageDraw.Draw(back).ellipse([ANCHOR_X - 26, GROUND - 3, ANCHOR_X + 26, GROUND + 3], fill=(150, 90, 230, 80))
    front = Image.new('RGBA', (C, C), (0, 0, 0, 0))
    for _ in range(4):
        sparkle(front, rnd.randint(24, 92), rnd.randint(30, 100), rnd.randint(2, 3))
    return back, front


def compose(*layers):
    im = Image.new('RGBA', (C, C), (0, 0, 0, 0))
    for l in layers:
        if l is not None:
            im.alpha_composite(l)
    return im


def frame(pose, fx_back=None, fx_front=None, srx=15, sx=None):
    ch, g = render_char(pose)
    sx = sx if sx is not None else round((g['legb'][3][0] + g['legf'][3][0]) / 2) - 2
    return compose(shadow(sx, srx) if srx else None, fx_back, ch, fx_front), ch, g


def flying_knife(x, y, trail=14):
    im = Image.new('RGBA', (C, C), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.line([(x - trail - 8, y - 2), (x - 8, y - 2)], fill=(255, 214, 110, 120))
    d.line([(x - trail - 2, y + 2), (x - 8, y + 2)], fill=(255, 214, 110, 170))
    d.line([(x - trail // 2 - 8, y), (x - 8, y)], fill=(255, 250, 220, 210))
    cv = Canvas()
    draw_knife(cv, (x - 6, y), 0)
    im.alpha_composite(cv.image())
    return im


# ---------------------------------------------------------- animations ----
TAU = 2 * math.pi
anims = {}

# idle: arms crossed, breathing, scarf and coat in the wind
crossed = dict(ba=(25, 100), fore_b=13, fa=(-20, -100), fore_f=13, arm_order=('f', 'b'))
anims['idle'] = [frame(dict(crossed, lean=0, bob=b, bl=(-22, -8), fl=(22, 8), spread=6, coat=8 + 5 * math.sin(TAU * k / 4),
                            sc_phase=TAU * k / 4, sc_amp=2.2))[0]
                 for k, b in enumerate((0, 1, 1, 0))]

# run (4 frames, like Jona)
run_poses = [
    dict(fl=(48, 22), bl=(-42, -80), fa=(-50, 30), ba=(55, 110), behind=('f',)),
    dict(fl=(12, -95), bl=(-18, -12), fa=(-15, 75), ba=(20, 100), behind=('f',), bob=-1),
    dict(fl=(-42, -80), bl=(48, 22), fa=(55, 110), ba=(-50, 30), behind=('b',)),
    dict(fl=(-18, -12), bl=(12, -95), fa=(20, 100), ba=(-15, 75), behind=('b',), bob=-1),
]
anims['run'] = [frame(dict(ps, lean=15, spread=2, coat=40 + 8 * (k % 2), sc_phase=k * 1.6, sc_amp=3, sc_up=0.7,
                           sc_len=1.1), srx=13)[0] for k, ps in enumerate(run_poses)]

# attack: dagger slash (wind-up, slash, follow-through, recovery)
atk = [
    dict(lean=-6, bl=(-26, -14), fl=(24, 10), fa=(-150, -165), knife=-120, ba=(35, 75), coat=16),
    dict(lean=20, bl=(-40, -28), fl=(50, 14), fa=(80, 88), knife=-5, ba=(-40, -20), behind=('b',), coat=45,
         expr='shout', sc_amp=4, sc_up=0.7),
    dict(lean=22, bl=(-40, -28), fl=(50, 14), fa=(115, 120), knife=40, ba=(-35, -15), behind=('b',), coat=36,
         expr='shout', sc_amp=4, sc_up=0.6),
    dict(lean=6, bl=(-20, -10), fl=(22, 8), fa=(20, 70), knife=10, ba=(15, 50), coat=14),
]
attack = []
for i, ps in enumerate(atk):
    _, ch, g = frame(ps)
    sh = g['armf'][0]
    fx = arc(sh, 22, 29, -125, 35) if i == 1 else (arc(sh, 23, 29, -10, 70, 150) if i == 2 else None)
    fr, _, _ = frame(ps, fx_front=fx)
    if i == 1:
        sparkle(fr, int(sh[0] + 29), int(sh[1] + 6), 4)
    attack.append(fr)
anims['attack'] = attack

# throw: wind-up, release, follow-through, recovery (+ a separate flying-knife row)
thr = [
    dict(lean=-8, bob=1, bl=(-30, -18), fl=(28, 12), fa=(-120, -150), knife=-110, ba=(55, 95), coat=16, expr='shout'),
    dict(lean=18, bl=(-40, -30), fl=(48, 16), fa=(86, 90), ba=(-40, -20), behind=('b',), coat=42, expr='shout',
         sc_amp=4, sc_up=0.6),
    dict(lean=16, bl=(-36, -26), fl=(42, 14), fa=(92, 96), ba=(-30, -10), behind=('b',), coat=34),
    dict(lean=5, bl=(-20, -8), fl=(20, 8), fa=(20, 60), ba=(10, 40), coat=14),
]
throw = []
for i, ps in enumerate(thr):
    fr, ch, g = frame(ps)
    if i == 1:
        W = g['armf'][2]
        fr = compose(fr, flying_knife(int(W[0]) + 12, int(W[1]), 12))
        sparkle(fr, int(W[0]) + 32, int(W[1]) - 4, 3)
    throw.append(fr)
anims['throw'] = throw
anims['knife'] = []
for k in range(4):
    im = flying_knife(70, 64, [14, 20, 16, 22][k])
    sparkle(im, [74, 66, 60, 70][k], [58, 70, 57, 69][k], 2 + k % 2)
    anims['knife'].append(im)

# power-up: fists clenched, purple/gold aura
power = []
for k in range(4):
    ps = dict(lean=4, bob=1, fl=(34, -8), bl=(-30, -10), spread=5, fa=(20, 110), fore_f=9, ba=(35, 120), fore_b=9,
              coat=45 + 15 * math.sin(TAU * k / 4), sc_phase=TAU * k / 2, sc_amp=3, sc_up=1.0,
              expr='shout' if k % 2 else 'normal')
    ch, g = render_char(ps)
    b, f = aura(ch, 100 + k)
    power.append(compose(shadow(ANCHOR_X, 16), b, ch, f))
anims['power'] = power

# hurt (flash + recoil)
hurt_pose = dict(lean=-18, x=ANCHOR_X - 3, fa=(-40, -80), ba=(-70, -110), fl=(26, 12), bl=(-16, -6), expr='hurt',
                 coat=32, sc_amp=4)
anims['hurt'] = [frame(dict(hurt_pose, flash=True))[0], frame(dict(hurt_pose, x=ANCHOR_X - 4))[0]]


# defeat (4 frames, like Jona): stagger, drop to a knee, collapse, lying down
def fall(pose, rot, tx, ty, srx=16, sx=ANCHOR_X):
    ch, g = render_char(pose)
    r = ch.rotate(rot, resample=Image.NEAREST, center=(ANCHOR_X, GROUND - 4), translate=(tx, ty))
    return compose(shadow(sx, srx), r)


lie = dict(lean=0, fl=(14, 4), bl=(-4, 2), fa=(-150, -170), ba=(-110, -140), coat=6, sc_amp=1, expr='hurt')
anims['defeat'] = [
    frame(dict(hurt_pose, lean=-22))[0],
    frame(dict(lean=24, bob=1, fl=(70, -20), bl=(20, -95), fa=(60, 40), ba=(40, 10), coat=30, expr='hurt',
               sc_up=0.4, sc_amp=3))[0],
    fall(dict(hurt_pose, lean=-20, fl=(45, -10), bl=(55, -40), fa=(-60, -100), coat=44), 40, 8, -2, 18),
    fall(lie, 90, 30, -20, 26, ANCHOR_X + 4),
]

# -------------------------------------------------------------- export ----
fps = {'idle': 6, 'run': 10, 'attack': 12, 'throw': 12, 'knife': 12, 'power': 10, 'hurt': 10, 'defeat': 6}
loop = {'idle': True, 'run': True, 'attack': False, 'throw': False, 'knife': True, 'power': True,
        'hurt': False, 'defeat': False}
os.makedirs(os.path.join(OUT, 'gif'), exist_ok=True)
cols = max(len(v) for v in anims.values())
sheet = Image.new('RGBA', (cols * C, len(anims) * C), (0, 0, 0, 0))
meta = {'image': 'dio_spritesheet.png', 'frameWidth': C, 'frameHeight': C, 'facing': 'right',
        'anchor': {'x': ANCHOR_X, 'y': GROUND, 'note': 'feet on the ground, same as jona'}, 'animations': {}}
for r, (name, frames) in enumerate(anims.items()):
    for c, f in enumerate(frames):
        sheet.paste(f, (c * C, r * C))
    meta['animations'][name] = {'row': r, 'frames': len(frames), 'fps': fps[name], 'loop': loop[name]}
sheet.save(os.path.join(OUT, 'dio_spritesheet.png'))
with open(os.path.join(OUT, 'dio_spritesheet.json'), 'w') as fh:
    json.dump(meta, fh, indent=2)

BG = (40, 34, 52, 255)


def gif(frames_list, path, ms, hold_last=0, z=3):
    out = []
    for f in frames_list:
        bg = Image.new('RGBA', f.size, BG); bg.alpha_composite(f)
        out.append(bg.resize((f.width * z, f.height * z), Image.NEAREST).convert('P', palette=Image.ADAPTIVE))
    durs = [ms] * len(out)
    if hold_last:
        durs[-1] = hold_last
    out[0].save(path, save_all=True, append_images=out[1:], duration=durs, loop=0, disposal=2)


for name, frames in anims.items():
    gif(frames, os.path.join(OUT, 'gif', f'{name}.gif'), int(1000 / fps[name]), 0 if loop[name] else 700)

names = list(anims)
grid = []
for t in range(48):
    im = Image.new('RGBA', (4 * C, 2 * C), (0, 0, 0, 0))
    for i, n in enumerate(names):
        seq = anims[n]
        step = max(1, round(12 / fps[n]))
        idx = (t // step) % (len(seq) + (0 if loop[n] else 3))
        im.alpha_composite(seq[min(idx, len(seq) - 1)], ((i % 4) * C, (i // 4) * C))
    grid.append(im)
gif(grid, os.path.join(OUT, 'dio_preview.gif'), 83, z=2)
print('done', sheet.size, {k: len(v) for k, v in anims.items()})
