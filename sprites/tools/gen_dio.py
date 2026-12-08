"""Generates the pixel-art animations for the character "Dio" (64x64 frames).

Usage: python3 sprites/tools/gen_dio.py [output_dir]
Every frame is drawn from a pose (torso lean, leg/arm angles, coat, scarf...),
so new animations are just new lists of poses.
"""
import json
import math
import os
import random
import sys

from PIL import Image, ImageDraw

S = 64
GROUND = 57
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'dio')

PAL = {
    'out': (28, 20, 34), 'skin': (246, 204, 164), 'skinD': (214, 152, 120),
    'hair': (250, 208, 76), 'hairL': (255, 242, 160), 'hairD': (198, 136, 36),
    'coat': (86, 66, 148), 'coatD': (54, 38, 94), 'coatL': (120, 100, 184),
    'gold': (230, 184, 72), 'goldD': (164, 112, 40),
    'sleeve': (222, 168, 62), 'sleeveD': (168, 116, 42), 'sleeveL': (244, 204, 108),
    'vest': (146, 90, 50), 'vestD': (104, 62, 36),
    'cravat': (244, 240, 230), 'cravatD': (190, 184, 176), 'gem': (206, 30, 52),
    'belt': (92, 56, 36),
    'pants': (44, 40, 54), 'pantsD': (30, 26, 38),
    'boot': (138, 84, 46), 'bootD': (96, 56, 32), 'bootL': (176, 114, 66),
    'glove': (112, 70, 40), 'gloveD': (80, 48, 28),
    'scarf': (240, 194, 64), 'scarfD': (192, 140, 40),
    'blade': (232, 238, 246), 'bladeD': (150, 160, 182), 'grip': (90, 60, 130),
    'mouth': (120, 30, 40), 'eye': (40, 24, 30), 'white': (255, 255, 255),
}


def col(c, a=255):
    if isinstance(c, str):
        return PAL[c] + (a,)
    return c


def dd(theta):
    """Unit vector for an angle measured from 'down', positive = forward (right)."""
    r = math.radians(theta)
    return (math.sin(r), math.cos(r))


def add(p, v, k=1.0):
    return (p[0] + v[0] * k, p[1] + v[1] * k)


class Cv:
    def __init__(self):
        self.im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)

    def px(self, x, y, c, a=255):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < S and 0 <= y < S:
            self.im.putpixel((x, y), col(c, a))

    def disk(self, x, y, r, c):
        for ix in range(math.floor(x - r) - 1, math.ceil(x + r) + 2):
            for iy in range(math.floor(y - r) - 1, math.ceil(y + r) + 2):
                if (ix - x) ** 2 + (iy - y) ** 2 <= r * r + 0.3 and 0 <= ix < S and 0 <= iy < S:
                    self.im.putpixel((ix, iy), col(c))

    def seg(self, a, b, r, c):
        n = int(max(abs(b[0] - a[0]), abs(b[1] - a[1])) * 2) + 1
        for i in range(n + 1):
            t = i / n
            x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            if r < 0.6:
                self.px(x, y, c)
            else:
                self.disk(x, y, r, c)

    def oseg(self, a, b, r, c):
        self.seg(a, b, r + 1, 'out')
        self.seg(a, b, r, c)

    def poly(self, pts, c):
        self.d.polygon([(round(x), round(y)) for x, y in pts], fill=col(c))

    def ellipse(self, x0, y0, x1, y1, c):
        self.d.ellipse([x0, y0, x1, y1], fill=col(c))


DEFAULT = dict(x=30, lean=3, bob=0, bl=(-8, -3), fl=(8, 3), ba=(12, 30), fa=(14, 36),
               fore_b=6, fore_f=6, coat=10, sc_phase=0.0, sc_amp=2.0, sc_len=1.0, sc_up=0.0,
               expr='normal', knife=None, ground=True, hip_y=40, flash=False)


def geometry(p, hx, hy):
    L = p['lean']
    H = (hx, hy)
    spine = 12 - p['bob']
    N = (hx + math.sin(math.radians(L)) * spine, hy - math.cos(math.radians(L)) * spine)
    fwd = (math.cos(math.radians(L)), math.sin(math.radians(L)))
    dn = (-fwd[1], fwd[0])
    g = dict(H=H, N=N, fwd=fwd, dn=dn, L=L)
    for side, key, off in (('b', 'bl', -1.2), ('f', 'fl', 1.2)):
        th, sh = p[key]
        hip = add(H, fwd, off)
        K = add(hip, dd(th - L), 8)
        A = add(K, dd(sh - L), 7.5)
        foot = add(A, dd(sh - L + 90), 3.5)
        g['leg' + side] = (hip, K, A, foot)
    for side, key, off, fore in (('b', 'ba', -1.0, 'fore_b'), ('f', 'fa', 0.6, 'fore_f')):
        ua, fa = p[key]
        Sh = add(add(N, dn, 2.2), fwd, off)
        E = add(Sh, dd(ua - L), 6)
        W = add(E, dd(fa - L), p[fore])
        g['arm' + side] = (Sh, E, W, fa - L)
    return g


def draw_head(cv, N, expr):
    cx, cy = round(N[0] + 0.5), round(N[1] - 6.5)

    def tri(pts, c='hair'):
        cv.poly([(cx + a, cy + b) for a, b in pts], c)

    cv.ellipse(cx - 7, cy - 8, cx + 5, cy + 3, 'hair')
    spikes = ([(-6, -6), (-6, -1), (-11, -6)], [(-7, -3), (-6, 2), (-12, 0)],
              [(-6, 0), (-3, 3), (-10, 5)], [(-6, -5), (-1, -8), (-6, -11)],
              [(-2, -7), (3, -7), (1, -11)], [(2, -7), (6, -4), (7, -9)])
    for t in spikes:
        tri(t)
    for t in spikes[:3]:
        tri([t[1], ((t[0][0] + t[1][0]) / 2, (t[0][1] + t[1][1]) / 2), t[2]], 'hairD')
    cv.ellipse(cx - 1, cy - 4, cx + 6, cy + 5, 'skin')
    cv.px(cx + 7, cy + 1, 'skin')
    for x, y in ((cx, cy + 3), (cx + 1, cy + 4), (cx + 2, cy + 5), (cx, cy + 2)):
        cv.px(x, y, 'skinD')
    # bangs + sideburn
    tri([(1, -6), (7, -4), (8, 0)])
    tri([(3, -5), (6, -3), (5, 1)])
    tri([(-1, -4), (2, -4), (0, 3)])
    for x, y in ((cx - 6, cy + 1), (cx - 5, cy + 2), (cx - 4, cy + 2), (cx - 7, cy - 1), (cx + 1, cy - 1)):
        cv.px(x, y, 'hairD')
    for x, y in ((cx - 3, cy - 6), (cx - 2, cy - 6), (cx, cy - 7), (cx - 5, cy - 4), (cx + 3, cy - 5), (cx - 1, cy - 9)):
        cv.px(x, y, 'hairL')
    if expr == 'hurt':
        cv.px(cx + 3, cy + 1, 'eye'); cv.px(cx + 4, cy + 1, 'eye')
        cv.px(cx + 3, cy - 1, 'hairD'); cv.px(cx + 4, cy - 2, 'hairD')
        cv.px(cx + 4, cy + 3, 'mouth'); cv.px(cx + 5, cy + 3, 'mouth'); cv.px(cx + 5, cy + 4, 'mouth')
    else:
        cv.px(cx + 4, cy, 'eye'); cv.px(cx + 4, cy + 1, 'eye'); cv.px(cx + 5, cy, 'white')
        cv.px(cx + 2, cy - 2, 'hairD'); cv.px(cx + 3, cy - 2, 'hairD'); cv.px(cx + 4, cy - 1, 'hairD')
        if expr == 'shout':
            for x, y in ((cx + 4, cy + 3), (cx + 5, cy + 3), (cx + 5, cy + 4), (cx + 4, cy + 4)):
                cv.px(x, y, 'mouth')
            cv.px(cx + 5, cy + 3, 'white')
        else:  # smirk
            cv.px(cx + 4, cy + 3, 'skinD'); cv.px(cx + 5, cy + 3, 'mouth'); cv.px(cx + 6, cy + 2, 'skinD')


def draw_scarf(cv, g, p):
    N, fwd, dn = g['N'], g['fwd'], g['dn']
    base = add(add(N, fwd, -2), dn, 1)
    for tail, (length, ph, colr) in enumerate(((9, 0.0, 'scarfD'), (12, 1.3, 'scarf'))):
        n = int(length * p['sc_len'])
        pts = []
        for i in range(n + 1):
            k = i / max(n, 1)
            x = base[0] - i * 1.05
            y = base[1] + 1 + tail + 0.7 * p['sc_amp'] * k * math.sin(p['sc_phase'] + ph - i * 0.55)
            y += (1 - p['sc_up']) * i * 0.35 - p['sc_up'] * i * 0.25 if p['sc_up'] >= 0 else -p['sc_up'] * i * 0.75
            if p['sc_up'] < 0:
                x = base[0] - i * 0.45
            pts.append((x, y))
        for i in range(n):
            r = 1.4 - 0.7 * i / n
            cv.seg(pts[i], pts[i + 1], r, colr)


def draw_arm(cv, arm, back, knife=None):
    Sh, E, W, fw = arm
    c, cd = ('sleeveD', 'gloveD') if back else ('sleeve', 'glove')
    cv.oseg(Sh, E, 1.4, c)
    cv.oseg(E, W, 1.4, c)
    if not back:
        cv.seg(add(Sh, (0, -0.5)), add(E, (0, -0.5)), 0.4, 'sleeveL')
    if knife is not None:
        a = math.atan2(math.cos(math.radians(fw)), math.sin(math.radians(fw))) + math.radians(knife)
        u, v = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
        cv.oseg(add(W, u, 2.0), add(W, u, 9.5), 0.7, 'blade')
        cv.seg(add(add(W, u, 2.5), v, 0.8), add(add(W, u, 8.5), v, 0.8), 0.4, 'bladeD')
        cv.px(*add(W, u, 10.5), 'blade')
        cv.oseg(add(add(W, u, 1.6), v, 2.2), add(add(W, u, 1.6), v, -2.2), 0.5, 'gold')
        cv.px(*add(W, u, -2), 'gold')
    cuff = add(W, (E[0] - W[0], E[1] - W[1]), 0.3)
    cv.disk(cuff[0], cuff[1], 1.7, cd)
    cv.disk(W[0], W[1], 1.6, cd)


def draw_leg(cv, leg, back):
    hip, K, A, foot = leg
    pc, bc, bl = ('pantsD', 'bootD', 'boot') if back else ('pants', 'boot', 'bootL')
    cv.oseg(hip, K, 2.0, pc)
    cv.oseg(K, A, 1.8, bc)
    cv.oseg(A, foot, 1.5, bc)
    cuff = add(K, (A[0] - K[0], A[1] - K[1]), 0.15)
    cv.disk(cuff[0], cuff[1], 2.0, bl)


def draw_torso(cv, g, p):
    H, N, fwd, dn, L = g['H'], g['N'], g['fwd'], g['dn'], g['L']
    sh_b, sh_f = add(add(N, fwd, -4.5), dn, 1), add(add(N, fwd, 3.5), dn, 1)
    w_b, w_f = add(H, fwd, -3.8), add(H, fwd, 3.2)
    cv.poly([sh_b, sh_f, w_f, w_b], 'coat')
    cv.seg(add(sh_b, fwd, 0.5), add(w_b, fwd, 0.5), 0.6, 'coatD')
    vtop = add(add(N, fwd, 0.6), dn, 2)
    cv.poly([vtop, add(sh_f, dn, 1), w_f, add(H, fwd, 0.6)], 'vest')
    cv.seg(vtop, add(H, fwd, 0.4), 0.4, 'gold')
    for k in (0.35, 0.6, 0.85):
        cv.px(*add(add(vtop, (H[0] - vtop[0], H[1] - vtop[1]), k), fwd, 1.8), 'goldD')
    cv.seg(add(add(H, fwd, -3.8), dn, -1.5), add(add(H, fwd, 3.2), dn, -1.5), 0.8, 'belt')
    cv.px(*add(add(H, fwd, 2.2), dn, -1.5), 'gold')
    # collar
    c0, c1 = add(add(N, fwd, -3.5), dn, 1.5), add(add(N, fwd, -2.5), dn, -3)
    cv.poly([c0, c1, add(add(N, fwd, 0.5), dn, -2), add(add(N, fwd, 1), dn, 1)], 'coatL')
    cv.seg(c1, add(add(N, fwd, 0.5), dn, -2), 0.4, 'gold')
    # scarf knot, cravat, gem
    k = add(add(N, fwd, -1.5), dn, 0.5)
    cv.disk(k[0], k[1], 1.6, 'scarf')
    cr = add(add(N, fwd, 2.2), dn, 1.8)
    cv.disk(cr[0], cr[1], 1.7, 'cravat')
    cv.px(*add(cr, dn, 2.2), 'cravat'); cv.px(*add(add(cr, dn, 2.2), fwd, -1), 'cravatD')
    cv.px(*add(cr, dn, -0.5), 'gem')


def draw_coat_tails(cv, g, p, front):
    H, fwd, L = g['H'], g['fwd'], g['L']
    c = p['coat']
    if not front:
        a, b = add(H, fwd, -3.8), add(H, fwd, 1.5)
        bb = add(a, dd(-L - c), 14)
        bf = add(b, dd(-L - c * 0.6), 12)
        cv.poly([a, b, bf, bb], 'coat')
        cv.poly([add(a, fwd, 1.5), b, add(bf, fwd, -1), add(add(a, dd(-L - c * 0.85), 11), fwd, 1)], 'coatD')
        cv.seg(bb, bf, 0.6, 'gold')
    else:
        a, b = add(H, fwd, 1.0), add(H, fwd, 3.6)
        bb = add(a, dd(-L - c * 0.5), 11)
        bf = add(b, dd(-L - c * 0.35), 10)
        cv.poly([a, b, bf, bb], 'coat')
        cv.seg(b, bf, 0.4, 'gold')
        cv.seg(bb, bf, 0.4, 'gold')


def outline(im):
    src = im.copy()
    w, h = im.size
    sp = src.load()
    dp = im.load()
    for x in range(w):
        for y in range(h):
            if sp[x, y][3] == 0:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and sp[nx, ny][3] == 255:
                        dp[x, y] = col('out'); break
    return im


def render_char(pose):
    p = dict(DEFAULT); p.update(pose)
    g = geometry(p, p['x'], p['hip_y'])
    if p['ground']:
        low = max(max(g['legb'][2][1], g['legb'][3][1]), max(g['legf'][2][1], g['legf'][3][1]))
        g = geometry(p, p['x'], p['hip_y'] + (GROUND - 1 - low))
    cv = Cv()
    draw_scarf(cv, g, p)
    draw_arm(cv, g['armb'], True)
    draw_coat_tails(cv, g, p, False)
    draw_leg(cv, g['legb'], True)
    draw_coat_tails(cv, g, p, True)
    draw_torso(cv, g, p)
    draw_leg(cv, g['legf'], False)
    draw_head(cv, g['N'], p['expr'])
    draw_arm(cv, g['armf'], False, p['knife'])
    im = outline(cv.im)
    if p['flash']:
        pix = im.load()
        for x in range(S):
            for y in range(S):
                if pix[x, y][3] and pix[x, y][:3] != PAL['out']:
                    pix[x, y] = (255, 255, 255, 255)
    return im, g


# ---------- effects ----------
def shadow(cx, rx=11, alpha=80, cy=GROUND + 2):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(im).ellipse([cx - rx, cy - 2, cx + rx, cy + 1], fill=(10, 6, 20, alpha))
    return im


def arc(center, r0, r1, a0, a1, color, alpha):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    pix = im.load()
    for x in range(S):
        for y in range(S):
            dx, dy = x - center[0], y - center[1]
            d = math.hypot(dx, dy)
            ang = math.degrees(math.atan2(dy, dx))
            if r0 <= d <= r1 and a0 <= ang <= a1:
                t = (ang - a0) / (a1 - a0)  # brighter at the leading edge
                inner = d > r1 - 1.5
                c = (255, 250, 220) if inner else color
                pix[x, y] = c + (int(alpha * (0.25 + 0.75 * t)),)
    return im


def sparkle(im, x, y, size=2, c=(255, 240, 170)):
    d = ImageDraw.Draw(im)
    d.point((x, y), fill=(255, 255, 255, 255))
    for k in range(1, size + 1):
        a = 255 if k < size else 150
        for px, py in ((x + k, y), (x - k, y), (x, y + k), (x, y - k)):
            if 0 <= px < S and 0 <= py < S:
                d.point((px, py), fill=c + (a,))


def dilate(mask, n):
    m = mask
    for _ in range(n):
        src = m.load(); new = m.copy(); dst = new.load()
        for x in range(S):
            for y in range(S):
                if not src[x, y]:
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < S and 0 <= ny < S and src[nx, ny]:
                            dst[x, y] = 255; break
        m = new
    return m


def aura(char, seed):
    rnd = random.Random(seed)
    mask = char.getchannel('A').point(lambda a: 255 if a else 0)
    back = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(back)
    mp = mask.load()
    cols = [x for x in range(S) if any(mp[x, y] for y in range(S))]
    for _ in range(9):
        x = rnd.choice(cols)
        top = min(y for y in range(S) if mp[x, y])
        h = rnd.randint(6, 14)
        w = rnd.randint(2, 4)
        d.polygon([(x - w, top + 6), (x + w, top + 6), (x + rnd.randint(-2, 2), top - h)], fill=(140, 80, 220, 150))
        d.polygon([(x - 1, top + 5), (x + 1, top + 5), (x, top - h + 4)], fill=(255, 214, 110, 190))
    g2 = dilate(mask, 2); g1 = dilate(mask, 1)
    purple = Image.new('RGBA', (S, S), (150, 90, 230, 120))
    gold = Image.new('RGBA', (S, S), (255, 216, 100, 200))
    back.alpha_composite(Image.composite(purple, Image.new('RGBA', (S, S)), g2.point(lambda a: a)))
    back.alpha_composite(Image.composite(gold, Image.new('RGBA', (S, S)), g1))
    front = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    for _ in range(3):
        sparkle(front, rnd.randint(14, 50), rnd.randint(10, 50), rnd.randint(1, 2))
    ImageDraw.Draw(back).ellipse([12, GROUND - 1, 50, GROUND + 3], fill=(150, 90, 230, 90))
    return back, front


def compose(layers):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    for l in layers:
        if l is not None:
            im.alpha_composite(l)
    return im


def frame(pose, fx_back=None, fx_front=None, shadow_rx=11, shadow_x=None):
    ch, g = render_char(pose)
    sx = shadow_x if shadow_x is not None else round((g['legb'][3][0] + g['legf'][2][0]) / 2)
    return compose([shadow(sx, shadow_rx) if shadow_rx else None, fx_back, ch, fx_front]), ch, g


# ---------- animations ----------
anims = {}
TAU = 2 * math.pi

# idle: arms crossed, breathing, scarf in the wind
idle = []
for k in range(6):
    ph = TAU * k / 6
    idle.append(frame(dict(lean=0, bob=[0, 0, 1, 1, 1, 0][k], bl=(-10, -6), fl=(10, 4),
                           ba=(18, 105), fore_b=4, fa=(24, 98), fore_f=5,
                           coat=8 + 4 * math.sin(ph), sc_phase=ph, sc_amp=2.5))[0])
anims['idle'] = idle

# run
run = []
for k in range(8):
    ph = TAU * k / 8
    def legang(f):
        t = 40 * math.sin(f)
        return (t, t - (12 + 72 * max(0.0, -math.sin(f - 0.5))))
    run.append(frame(dict(lean=14, fl=legang(ph), bl=legang(ph + math.pi),
                          fa=(-48 * math.sin(ph), -48 * math.sin(ph) + 85),
                          ba=(48 * math.sin(ph), 48 * math.sin(ph) + 85),
                          coat=38 + 8 * math.sin(2 * ph), sc_phase=ph * 2, sc_amp=3.5,
                          sc_len=1.15, sc_up=0.6, expr='normal'), shadow_rx=10)[0])
anims['run'] = run

# attack: dagger slash
atk_poses = [
    dict(lean=-6, bl=(-24, -14), fl=(24, 8), fa=(-120, -150), ba=(30, 70), knife=0, coat=15, expr='normal'),
    dict(lean=-8, bob=1, bl=(-30, -18), fl=(30, 10), fa=(-160, -175), ba=(45, 80), knife=0, coat=18, expr='shout'),
    dict(lean=22, bl=(-42, -26), fl=(55, 12), fa=(80, 88), ba=(-45, -25), knife=12, coat=45, expr='shout', sc_amp=4, sc_up=0.7),
    dict(lean=24, bl=(-42, -26), fl=(55, 12), fa=(110, 115), ba=(-40, -20), knife=10, coat=38, expr='shout', sc_amp=4, sc_up=0.6),
    dict(lean=15, bl=(-36, -22), fl=(45, 12), fa=(70, 82), ba=(-20, 10), knife=8, coat=26),
    dict(lean=6, bl=(-20, -10), fl=(22, 8), fa=(30, 60), ba=(10, 40), knife=10, coat=14),
]
attack = []
for i, ps in enumerate(atk_poses):
    _, ch, g = frame(ps)
    sh = g['armf'][0]
    fxf = None
    if i == 2:
        fxf = arc(sh, 12, 17, -115, 30, (255, 206, 90), 230)
    elif i == 3:
        fxf = arc(sh, 13, 17, -20, 55, (255, 206, 90), 140)
    fr, _, _ = frame(ps, fx_front=fxf)
    if i == 2:
        sparkle(fr, round(sh[0] + 17), round(sh[1] + 4), 2)
    attack.append(fr)
anims['attack'] = attack

# throw: throwing knife (the knife itself is a separate projectile row)
thr_poses = [
    dict(lean=0, bl=(-20, -8), fl=(20, 8), fa=(-60, -100), ba=(30, 80), knife=0, coat=12),
    dict(lean=-10, bob=1, bl=(-30, -20), fl=(30, 14), fa=(-115, -150), ba=(60, 95), knife=0, coat=16, expr='shout'),
    dict(lean=18, bl=(-40, -30), fl=(50, 18), fa=(88, 92), ba=(-40, -20), coat=40, expr='shout', sc_amp=4, sc_up=0.6),
    dict(lean=20, bl=(-40, -30), fl=(50, 18), fa=(95, 96), ba=(-36, -16), coat=34, expr='normal'),
    dict(lean=12, bl=(-30, -20), fl=(38, 12), fa=(60, 80), ba=(-10, 20), coat=22),
    dict(lean=5, bl=(-18, -8), fl=(20, 8), fa=(25, 50), ba=(10, 35), coat=12),
]
throw = []
for i, ps in enumerate(thr_poses):
    fr, ch, g = frame(ps)
    if i in (2, 3):
        W = g['armf'][2]
        x0 = round(W[0]) + (3 if i == 2 else 10)
        y0 = round(W[1])
        d = ImageDraw.Draw(fr)
        for k, a in ((0, 200), (2, 120)):
            d.line([(x0 - 9 + k * 2, y0 - 2 + k * 2), (x0 - 2, y0 - 2 + k * 2)], fill=(255, 214, 110, a))
        if i == 2:
            kn = Cv()
            kn.oseg((x0, y0), (x0 + 7, y0), 0.7, 'blade'); kn.px(x0 + 8, y0, 'blade')
            kn.oseg((x0 - 1, y0 - 2), (x0 - 1, y0 + 2), 0.5, 'gold')
            kn.oseg((x0 - 4, y0), (x0 - 2, y0), 0.6, 'grip')
            fr.alpha_composite(kn.im)
            sparkle(fr, x0 + 9, y0 - 3, 2)
        else:
            sparkle(fr, min(x0 + 4, 61), y0 - 1, 1)
    throw.append(fr)
anims['throw'] = throw

# projectile: flying knife
proj = []
for k in range(4):
    kn = Cv()
    cy = 32
    kn.oseg((28, cy), (38, cy), 0.8, 'blade'); kn.seg((29, cy + 1), (37, cy + 1), 0.4, 'bladeD'); kn.px(39, cy, 'blade')
    kn.oseg((26, cy - 3), (26, cy + 3), 0.6, 'gold')
    kn.oseg((21, cy), (25, cy), 0.8, 'grip'); kn.px(20, cy, 'gold')
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    tl = [10, 14, 12, 16][k]
    d.line([(20 - tl, cy - 1), (19, cy - 1)], fill=(255, 214, 110, 110))
    d.line([(20 - tl + 4, cy + 1), (19, cy + 1)], fill=(255, 214, 110, 170))
    d.line([(20 - tl // 2, cy), (19, cy)], fill=(255, 250, 220, 200))
    im.alpha_composite(kn.im)
    sparkle(im, [40, 34, 30, 37][k], [28, 36, 27, 35][k], 1 + k % 2)
    proj.append(im)
anims['knife'] = proj

# power-up: aura, fists clenched
power = []
for k in range(6):
    ph = TAU * k / 6
    ps = dict(lean=4, bob=1, fl=(36, -6), bl=(-28, -12), fa=(30, 115), ba=(24, 105), fore_f=5, fore_b=5,
              coat=40 + 14 * math.sin(ph), sc_phase=ph * 2, sc_amp=3, sc_up=1.0, expr='shout' if k % 3 else 'normal')
    ch, g = render_char(ps)
    b, f = aura(ch, 100 + k)
    power.append(compose([shadow(31, 12), b, ch, f]))
anims['power'] = power

# jump: crouch, rise, peak, fall
jump = [
    frame(dict(lean=12, bob=2, fl=(55, -25), bl=(40, -40), fa=(-50, -40), ba=(-60, -50), coat=10))[0],
    frame(dict(ground=False, hip_y=30, lean=5, fl=(35, -45), bl=(-10, -30), fa=(150, 140), ba=(-150, -130),
               coat=0, sc_up=-1, sc_amp=1.5), shadow_rx=7, shadow_x=31)[0],
    frame(dict(ground=False, hip_y=28, lean=0, fl=(55, -55), bl=(25, -65), fa=(100, 120), ba=(-90, -60),
               coat=25, sc_amp=3), shadow_rx=6, shadow_x=31)[0],
    frame(dict(ground=False, hip_y=33, lean=-4, fl=(18, 6), bl=(-14, -4), fa=(-150, -160), ba=(-130, -150),
               coat=70, sc_up=1.0, sc_amp=3), shadow_rx=8, shadow_x=31)[0],
]
anims['jump'] = jump

# hurt
hurt_pose = dict(lean=-20, x=28, fa=(-40, -70), ba=(-70, -100), fl=(25, 10), bl=(-15, -5), expr='hurt',
                 coat=30, sc_amp=4)
hurt = [frame(dict(hurt_pose, flash=True))[0], frame(dict(hurt_pose, x=27))[0],
        frame(dict(hurt_pose, x=29, lean=-8, fa=(-10, 10), ba=(-20, 0), coat=18))[0]]
anims['hurt'] = hurt


# death: falls on its back
def fall(pose, rot, tx, ty, srx=11, sx=30):
    ch, g = render_char(pose)
    feet = (30, GROUND)
    r = ch.rotate(rot, resample=Image.NEAREST, center=feet, translate=(tx, ty))
    return compose([shadow(sx, srx), r])


lie = dict(lean=0, fl=(12, 2), bl=(-4, 0), fa=(-150, -165), ba=(-120, -140), coat=5, sc_amp=1, expr='hurt')
death = [
    frame(dict(hurt_pose))[0],
    fall(dict(hurt_pose, lean=-25, fl=(40, -20), bl=(30, -40)), 12, 0, 0),
    fall(dict(hurt_pose, lean=-25, fl=(30, -5), bl=(20, -20), coat=40), 38, 4, -1, 13, 28),
    fall(dict(lie, fa=(-120, -130), coat=30), 68, 14, -7, 16, 29),
    fall(lie, 90, 20, -9, 19, 30),
    fall(lie, 86, 20, -11, 18, 30),
    fall(lie, 90, 20, -9, 19, 30),
]
anims['death'] = death

# ---------- export ----------
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.join(OUT, 'gif'), exist_ok=True)
fps = {'idle': 8, 'run': 12, 'attack': 14, 'throw': 12, 'knife': 12, 'power': 10, 'jump': 8, 'hurt': 10, 'death': 8}
loop = {'idle': True, 'run': True, 'attack': False, 'throw': False, 'knife': True, 'power': True,
        'jump': False, 'hurt': False, 'death': False}
cols = max(len(v) for v in anims.values())
sheet = Image.new('RGBA', (cols * S, len(anims) * S), (0, 0, 0, 0))
meta = {'image': 'dio_spritesheet.png', 'frameWidth': S, 'frameHeight': S, 'facing': 'right',
        'anchor': {'x': 30, 'y': GROUND + 1, 'note': 'feet on the ground'}, 'animations': {}}
for r, (name, frames) in enumerate(anims.items()):
    for c, f in enumerate(frames):
        sheet.paste(f, (c * S, r * S))
        f.save(os.path.join(OUT, 'frames', f'{name}_{c}.png')) if os.path.isdir(os.path.join(OUT, 'frames')) else None
    meta['animations'][name] = {'row': r, 'frames': len(frames), 'fps': fps[name], 'loop': loop[name]}
sheet.save(os.path.join(OUT, 'dio_spritesheet.png'))
sheet.resize((sheet.width * 4, sheet.height * 4), Image.NEAREST).save(os.path.join(OUT, 'dio_spritesheet_x4.png'))
with open(os.path.join(OUT, 'dio_spritesheet.json'), 'w') as fh:
    json.dump(meta, fh, indent=2)

BG = (40, 34, 52, 255)
Z = 4


def gif(frames_list, path, ms, hold_last=0):
    out = []
    for f in frames_list:
        bg = Image.new('RGBA', f.size, BG); bg.alpha_composite(f)
        out.append(bg.resize((f.width * Z, f.height * Z), Image.NEAREST).convert('P', palette=Image.ADAPTIVE))
    durs = [ms] * len(out)
    if hold_last:
        durs[-1] = hold_last
    out[0].save(path, save_all=True, append_images=out[1:], duration=durs, loop=0, disposal=2)


for name, frames in anims.items():
    gif(frames, os.path.join(OUT, 'gif', f'{name}.gif'), int(1000 / fps[name]), 0 if loop[name] else 600)

# overview: all animations in a 3x3 grid
grid = []
names = list(anims)
for t in range(48):
    im = Image.new('RGBA', (3 * S, 3 * S), (0, 0, 0, 0))
    for i, n in enumerate(names):
        seq = anims[n]
        step = max(1, round(12 / fps[n]))
        idx = (t // step) % (len(seq) + (0 if loop[n] else 4))
        im.alpha_composite(seq[min(idx, len(seq) - 1)], ((i % 3) * S, (i // 3) * S))
    grid.append(im)
gif(grid, os.path.join(OUT, 'dio_preview.gif'), 83)
print('done', sheet.size, {k: len(v) for k, v in anims.items()})
