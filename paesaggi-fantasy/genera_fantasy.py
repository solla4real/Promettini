"""Paesaggi fantasy animati per TikTok: 1080x1920, 30 fps, 50 secondi in loop perfetto.

Uso:  python3 genera_fantasy.py [nome_scena ...]          (senza argomenti: tutte)
      python3 genera_fantasy.py --anteprima nome [cartella] (solo alcuni PNG di prova)
"""
import math
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "paesaggi-tiktok"))
from genera import (W, H, TAU, YY, XX, vgrad, ridge, ridge_mask, blend, sprite,  # noqa: E402
                    reflect, dither)

FPS = 30
DUR = 50
N = FPS * DUR
OUT = os.path.dirname(os.path.abspath(__file__))
C = lambda c: np.asarray(c, np.float32)  # noqa: E731


# ------------------------------------------------------------------ utilità

def pnoise(h, w, a=1.2, seed=0, sx=1.0, sy=1.0, fmin=0.0):
    """Rumore frattale periodico (si ripete in x e y) normalizzato circa 0..1."""
    rng = np.random.default_rng(seed)
    F = np.fft.rfft2(rng.standard_normal((h, w)))
    fy = np.fft.fftfreq(h)[:, None] * sy
    fx = np.fft.rfftfreq(w)[None, :] * sx
    f = np.hypot(fx, fy)
    f[0, 0] = 1
    amp = f ** -a
    amp[f < fmin] = 0
    amp[0, 0] = 0
    n = np.fft.irfft2(F * amp, s=(h, w))
    n = (n - n.mean()) / (n.std() + 1e-9)
    return np.clip(0.5 + 0.2 * n, 0, 1).astype(np.float32)


def comp(img, x0, y0, rgb, a, add=False):
    """Composita (o somma) un'immagine locale nel frame, con ritaglio ai bordi."""
    h, w = a.shape
    x0, y0 = int(round(x0)), int(round(y0))
    ax0, ay0, ax1, ay1 = max(x0, 0), max(y0, 0), min(x0 + w, W), min(y0 + h, H)
    if ax0 >= ax1 or ay0 >= ay1:
        return
    d = (slice(ay0, ay1), slice(ax0, ax1))
    s = (slice(ay0 - y0, ay1 - y0), slice(ax0 - x0, ax1 - x0))
    A = a[s][..., None]
    col = rgb[s] if np.ndim(rgb) == 3 else C(rgb)
    if add:
        img[d] += A * col
    else:
        img[d] = img[d] * (1 - A) + A * col


def addspr(img, x, y, spr, color, amp=1.0):
    h, w = spr.shape
    comp(img, x - w // 2, y - h // 2, color, spr * amp, add=True)


def esprite(rx, ry, sx, sy):
    a = np.arange(-rx, rx + 1, dtype=np.float32)[None, :]
    b = np.arange(-ry, ry + 1, dtype=np.float32)[:, None]
    return np.exp(-(a ** 2) / (2 * sx ** 2) - (b ** 2) / (2 * sy ** 2))


def flare(r=40):
    a = np.arange(-r, r + 1, dtype=np.float32)
    X, Y = np.meshgrid(a, a)
    core = np.exp(-(X ** 2 + Y ** 2) / 8)
    cross = np.exp(-(Y ** 2) / 1.5) * np.exp(-np.abs(X) / (r * 0.35)) + np.exp(-(X ** 2) / 1.5) * np.exp(-np.abs(Y) / (r * 0.35))
    return core + 0.6 * cross + 0.25 * np.exp(-(X ** 2 + Y ** 2) / (r * r * 0.08))


def rmask(x0, y0, w, h, fn, ss=3):
    """Disegna con PIL in una regione locale (supercampionata) -> maschera 0..1."""
    im = Image.new("L", (max(1, w * ss), max(1, h * ss)), 0)
    d = ImageDraw.Draw(im)
    P = lambda pts: [((x - x0) * ss, (y - y0) * ss) for x, y in pts]  # noqa: E731
    fn(d, P, ss)
    return np.asarray(im.resize((max(1, w), max(1, h)), Image.LANCZOS), np.float32) / 255


def rot(px, py, cx, cy, ang):
    c, s = math.cos(ang), math.sin(ang)
    dx, dy = px - cx, py - cy
    return cx + dx * c - dy * s, cy + dx * s + dy * c


def palette(t):
    t = np.asarray(t, np.float32)[..., None]
    return 0.5 + 0.5 * np.cos(TAU * (t + np.array([0.0, 0.33, 0.67], np.float32)))


VIG = np.clip(1 - 0.38 * (((XX - W / 2) / (W * 0.72)) ** 2 + ((YY - H / 2) / (H * 0.62)) ** 2), 0.45, 1)[..., None]


def post(img, thr, strength, dith):
    small = img.reshape(H // 4, 4, W // 4, 4, 3).mean(axis=(1, 3))
    b = np.clip((small - thr) / (255 - thr), 0, 1) * 255
    bi = Image.fromarray(b.astype(np.uint8))
    g1 = np.asarray(bi.filter(ImageFilter.GaussianBlur(4)).resize((W, H), Image.BILINEAR), np.float32)
    g2 = np.asarray(bi.filter(ImageFilter.GaussianBlur(18)).resize((W, H), Image.BILINEAR), np.float32)
    out = (img + (g1 * 0.5 + g2 * 0.9) * strength) * VIG
    # tonemapping morbido: niente bianchi bruciati
    out = 255 * (1 - np.exp(-np.clip(out, 0, None) / 255 * 1.35)) / (1 - math.exp(-1.35 * 1.25))
    return np.clip(out + dith, 0, 255).astype(np.uint8)


class Clouds:
    """Strato di nuvole/nebbia che scorre in orizzontale e si ripete perfettamente."""

    def __init__(self, ytop, h, Wt, k, seed, shadow, lit, cover=0.55, sx=3.0, a=1.25, soft=4.0,
                 profile="sea", opacity=1.0, light=None):
        n = pnoise(h, Wt, a, seed, sx=sx)
        yrel = np.linspace(0, 1, h, dtype=np.float32)[:, None]
        if profile == "sea":
            dens = n - 0.62 + yrel * cover
            env = np.clip(np.arange(h)[:, None] / 40, 0, 1)
        else:
            dens = n - 0.5 + 0.12
            env = np.exp(-((yrel - 0.5) / 0.26) ** 2)
        self.a = (np.clip(dens * soft, 0, 1) * env * opacity).astype(np.float32)
        g = n - np.roll(n, 6, axis=0)
        litf = np.clip(0.45 + g * 6, 0, 1)[..., None]
        self.rgb = (C(shadow) + (C(lit) - C(shadow)) * litf).astype(np.float32)
        self.ytop, self.h, self.Wt, self.k, self.light = ytop, h, Wt, k, light

    def draw(self, img, ph):
        pos = ph * self.k * self.Wt
        o = int(pos)
        f = pos - o
        c0 = (np.arange(W) + o) % self.Wt
        c1 = (c0 + 1) % self.Wt
        rgb = self.rgb[:, c0] * (1 - f) + self.rgb[:, c1] * f
        a = self.a[:, c0] * (1 - f) + self.a[:, c1] * f
        if self.light is not None:
            rgb = rgb + self.light
        comp(img, 0, self.ytop, rgb, a)


def planet(cx, cy, R, c1, c2, seed, ring=None, light=(-0.55, -0.4), atm=(150, 200, 255), bands=9, tilt=-0.35):
    """Pianeta con bande, ombreggiatura sferica, atmosfera e (opzionale) anelli."""
    ext = R * (ring[1] + 0.05 if ring else 1.2) + 6
    x0, y0 = int(cx - ext), int(cy - ext)
    n = int(2 * ext)
    ys, xs = np.mgrid[0:n, 0:n].astype(np.float32)
    dx, dy = xs + x0 - cx, ys + y0 - cy
    r = np.hypot(dx, dy)
    ct, st = math.cos(tilt), math.sin(tilt)
    u = dx * ct + dy * st
    v = -dx * st + dy * ct
    tex = pnoise(n, n, 1.3, seed, sx=5)
    band = (0.5 + 0.5 * np.sin(v / R * bands + (tex - 0.5) * 7))[..., None]
    col = C(c1) * (1 - band) + C(c2) * band
    nz = np.sqrt(np.clip(1 - (r / R) ** 2, 0, 1))
    lx, ly = light
    lz = 0.55
    ln = math.sqrt(lx * lx + ly * ly + lz * lz)
    sh = np.clip((dx / R * lx + dy / R * ly + nz * lz) / ln, 0, 1)
    sh = 0.05 + 0.95 * sh ** 0.8
    prgb = col * sh[..., None]
    disc = np.clip(R - r + 0.5, 0, 1)
    atmo = np.exp(-((r - R) / (R * 0.045)) ** 2) * np.clip(sh * 1.6 + 0.1, 0, 1)
    layers = []
    if ring:
        rin, rout, sq, rc = ring
        rr = np.hypot(u, v / sq)
        rm = np.clip(rr - rin * R, 0, 1) * np.clip(rout * R - rr, 0, 1)
        rt = np.clip(0.55 + 0.45 * np.sin(rr / R * 38) * np.sin(rr / R * 11 + 1), 0, 1)
        gap = np.clip(np.abs(rr / R - (rin + (rout - rin) * 0.62)) * 40, 0, 1)
        ra = rm * rt * gap * 0.85
        rrgb = np.ones((n, n, 3), np.float32) * C(rc) * (0.7 + 0.3 * rt)[..., None]
        # ombra del pianeta sull'anello posteriore
        layers.append((x0, y0, rrgb, ra * (v < 0), False))
        layers.append((x0, y0, prgb, disc, False))
        layers.append((x0, y0, np.ones((n, n, 3), np.float32) * C(atm), atmo * 0.9, True))
        layers.append((x0, y0, rrgb, ra * (v >= 0), False))
    else:
        layers.append((x0, y0, prgb, disc, False))
        layers.append((x0, y0, np.ones((n, n, 3), np.float32) * C(atm), atmo * 0.9, True))
    return layers


def draw_layers(img, layers):
    for (x0, y0, rgb, a, add) in layers:
        comp(img, x0, y0, rgb, a, add)


def stars(img, rng, n, ymax, amp=1.0, col=(235, 240, 255)):
    s1, s2 = sprite(3, 0.8), sprite(8, 2.2)
    for _ in range(n):
        x, y, b = rng.uniform(0, W), rng.uniform(0, ymax), rng.uniform(0.2, 1)
        addspr(img, x, y, s1 if b < 0.85 else s2, col, b * amp * (1 - y / ymax) ** 0.5 * (1 if b < 0.85 else 0.6))


# ===================================================================== SCENE


class Isole:
    """Isole volanti con cascate che precipitano in un mare di nuvole, pianeta con anelli, lanterne."""

    name = "01_isole_volanti"
    bloom = (205, 0.55)

    def __init__(self):
        rng = np.random.default_rng(101)
        img = vgrad([(0, (28, 22, 92)), (0.28, (96, 74, 190)), (0.52, (232, 132, 196)),
                     (0.68, (255, 186, 170)), (1, (255, 214, 190))])
        stars(img, rng, 260, 760, 0.9)
        addspr(img, 720, 1330, sprite(900, 340), (255, 150, 120), 0.55)
        addspr(img, 720, 1330, sprite(300, 95), (255, 230, 180), 0.8)
        draw_layers(img, planet(300, 420, 190, (120, 170, 230), (250, 190, 230), 7,
                                ring=(1.35, 2.2, 0.24, (255, 225, 235)), light=(0.55, 0.35), atm=(255, 190, 230)))
        self.bg = img
        self.far = Clouds(1180, 360, 1080, 1, 3, (205, 140, 200), (255, 215, 225), cover=0.75, sx=4)
        self.mid = Clouds(1360, 560, 2160, 1, 4, (190, 120, 185), (255, 225, 220), cover=0.85, sx=3,
                          light=self._sunlight(1360, 560))
        self.near = Clouds(1560, 360, 2160, 2, 5, (170, 100, 170), (255, 210, 215), cover=1.0, sx=2.5)
        sky = (226, 150, 200)
        # (centro x, y superficie, larghezza, profondità, ampiezza oscillazione, fase, foschia, cascate)
        specs = [(140, 760, 150, 140, 14, 0.1, 0.55, [(0.15, 8)]),
                 (900, 470, 230, 210, 18, 0.6, 0.35, [(0.85, 12)]),
                 (200, 1150, 330, 330, 22, 0.3, 0.12, [(0.12, 18)]),
                 (650, 890, 600, 560, 26, 0.0, 0.0, [(0.06, 26), (0.93, 34)])]
        self.islands = []
        for i, (cx, ty, w, dep, amp, o, hz, falls) in enumerate(specs):
            rgb, a, top, T = make_island(w, dep, 200 + i, ntrees=max(2, w // 120))
            rgb = rgb * (1 - hz) + C(sky) * hz
            a = a * (1 - hz * 0.3)
            self.islands.append(dict(x0=cx - w // 2, y0=ty - T - 30, w=w, rgb=rgb, a=a, top=top, T=T,
                                     amp=amp, o=o, falls=falls, haze=hz))
        self.ftex = pnoise(1024, 64, 1.0, 9, sy=6)
        self.mist = sprite(90, 32)
        self.lanterns = [(rng.uniform(40, W - 40), rng.uniform(0, 1), rng.integers(1, 3), rng.uniform(10, 40),
                          rng.integers(1, 4), rng.uniform(0, 1), rng.uniform(0.6, 1.3)) for _ in range(28)]
        self.lg, self.lc = sprite(30, 10), sprite(5, 1.8)
        self.dith = dither(11)

    @staticmethod
    def _sunlight(y0, h):
        yy = np.arange(y0, y0 + h, dtype=np.float32)[:, None]
        xx = np.arange(W, dtype=np.float32)[None, :]
        g = np.exp(-((xx - 720) / 380) ** 2) * np.exp(-np.abs(yy - 1340) / 260)
        return (g[..., None] * C((70, 40, 10))).astype(np.float32)

    def fall(self, img, xc, ys, ye, w0, ph, k=14, haze=0.0):
        y0, y1 = int(ys), int(ye)
        hh = y1 - y0
        wmax = w0 * (1 + hh / 650) + 6
        x0 = int(xc - wmax * 1.7)
        ww = int(wmax * 3.4)
        yy = np.arange(y0, y1, dtype=np.float32)[:, None]
        xx = np.arange(x0, x0 + ww, dtype=np.float32)[None, :]
        wid = w0 * (1 + (yy - y0) / 650)
        rel = (xx - xc) / wid
        edge = np.exp(-rel ** 2 * 2.0)
        ti = ((yy - y0) - k * 1024 * ph).astype(np.int64) % 1024
        tc = np.clip((rel * 0.35 + 0.5) * 63, 0, 63).astype(np.int64)
        tx = self.ftex[ti, tc]
        al = edge * (0.25 + 0.75 * tx ** 1.4) * np.clip((yy - y0) / 14, 0, 1) * (1 - haze * 0.5)
        comp(img, x0, y0, (228, 246, 255), al * 0.92)
        addspr(img, xc, ye - 30, self.mist, (255, 240, 250), 0.5 * (1 - haze))

    def frame(self, ph):
        img = self.bg.copy()
        self.far.draw(img, ph)
        for isl in self.islands:
            bob = isl["amp"] * math.sin(TAU * (ph + isl["o"]))
            y0 = isl["y0"] + bob
            comp(img, isl["x0"], y0, isl["rgb"], isl["a"])
            for (u, w0) in isl["falls"]:
                xi = int(u * (isl["w"] - 1))
                xc = isl["x0"] + xi
                self.fall(img, xc, y0 + isl["top"][xi] + 4, 1620, w0 * 1.5, ph, haze=isl["haze"])
        self.mid.draw(img, ph)
        for (x0, y0, k, amp, m, o, s) in self.lanterns:
            y = (1 - (y0 + k * ph) % 1) * (H + 200) - 100
            x = x0 + amp * math.sin(TAU * (m * ph + o))
            fl = 0.8 + 0.2 * math.sin(TAU * (17 * ph + o * 5))
            addspr(img, x, y, self.lg, (255, 140, 60), 0.45 * s * fl)
            addspr(img, x, y, self.lc, (255, 230, 170), 1.4 * s * fl)
        self.near.draw(img, ph)
        return img


def make_island(w, depth, seed, ntrees=3):
    rng = np.random.default_rng(seed)
    T = int(w * 0.5)
    hgt = T + 60 + int(depth * 1.5)
    u = np.linspace(0, 1, w, dtype=np.float32)
    jag = pnoise(8, w, 1.1, seed)[0] - 0.5
    top = T + 30 - 16 * np.sin(np.pi * u) + 4 * jag
    prof = np.clip(np.sin(np.pi * u), 0, 1) ** 0.75
    bot = top + 20 + depth * prof * (0.8 + 0.7 * jag)
    for _ in range(max(2, w // 50)):
        c = rng.uniform(0.15, 0.85)
        bot += rng.uniform(0.1, 0.35) * depth * np.exp(-((u - c) / rng.uniform(0.012, 0.03)) ** 2)
    Y = np.arange(hgt, dtype=np.float32)[:, None]
    a = np.clip(Y - top + 0.5, 0, 1) * np.clip(bot - Y + 0.5, 0, 1)
    tex = pnoise(hgt, w, 1.3, seed + 1, sy=0.5)
    strata = 0.5 + 0.5 * np.sin(Y * 0.13 + tex * 9)
    t = np.clip(tex * 0.65 + strata * 0.35, 0, 1)[..., None]
    rgb = C((70, 48, 92)) * (1 - t) + C((160, 118, 150)) * t
    depthf = np.clip((Y - top) / (bot - top + 1), 0, 1)
    rgb *= ((1.0 - 0.55 * depthf) * (0.65 + 0.5 * u[None, :]))[..., None]
    rim = np.exp(-np.clip(bot - Y, 0, None) / 9) * a
    rgb += (rim * (0.3 + 0.7 * u[None, :]))[..., None] * C((255, 160, 140)) * 0.6
    g = np.clip(top + 13 + 7 * np.sin(u * 60 * (1 + jag)) - Y, 0, 1)
    gt = np.clip((Y - top) / 14, 0, 1)[..., None]
    grgb = C((150, 255, 200)) * (1 - gt) + C((40, 170, 150)) * gt
    rgb = rgb * (1 - g[..., None]) + grgb * g[..., None]
    a = np.maximum(a, g * (Y >= top - 2))
    # alberi dalle chiome rosa/lilla
    trees = []
    for i in range(ntrees):
        tx = rng.uniform(0.15, 0.85) * (w - 1)
        th = rng.uniform(0.55, 1.0) * T
        trees.append((tx, top[int(tx)] + 4, th, rng.uniform(0, 1)))
    trees.sort(key=lambda t: t[2])
    for (tx, gy, th, hue) in trees:
        def fn(d, P, ss, tx=tx, gy=gy, th=th):
            d.line(P([(tx, gy), (tx + th * 0.05, gy - th * 0.55)]), fill=255, width=int(max(3, th * 0.06) * ss))
        tm = rmask(0, 0, w, hgt, fn, ss=2)
        rgb = rgb * (1 - tm[..., None]) + C((70, 40, 70)) * tm[..., None]
        cm_im = Image.new("L", (w * 2, hgt * 2), 0)
        d = ImageDraw.Draw(cm_im)
        cyc = gy - th * 0.68
        for _ in range(9):
            ox, oy = rng.normal(0, th * 0.16), rng.normal(0, th * 0.09)
            r = rng.uniform(0.13, 0.22) * th
            d.ellipse([(tx + ox - r) * 2, (cyc + oy - r) * 2, (tx + ox + r) * 2, (cyc + oy + r) * 2], fill=255)
        cm = np.asarray(cm_im.resize((w, hgt), Image.LANCZOS), np.float32) / 255
        lt = np.clip((cyc + th * 0.3 - Y) / (th * 0.6), 0, 1)[..., None]
        base = C((255, 120, 190)) if hue < 0.6 else C((200, 140, 255))
        crgb = base * (0.45 + 0.75 * lt) * (0.85 + 0.3 * tex[..., None])
        rgb = rgb * (1 - cm[..., None]) + crgb * cm[..., None]
        a = np.maximum(a, np.maximum(tm, cm))
    return rgb.astype(np.float32), a.astype(np.float32), top, T


# ---------------------------------------------------------------------------


def build_mushroom(x, base, h, rc, lean, sw, col, seed, fog=0.0, fogcol=(40, 30, 80)):
    rng = np.random.default_rng(seed)
    xt, yt = x + lean, base - h
    hc = rc * 0.62
    x0 = int(min(x, xt) - rc - 12)
    x1 = int(max(x, xt) + rc + 12)
    y0, y1 = int(yt - hc - 12), int(base + 6)
    w, hh = x1 - x0, y1 - y0
    col = C(col)

    def stem(d, P, ss):
        L, R = [], []
        for i in range(15):
            t = i / 14
            cx, cy = x + lean * t * t, base - h * t
            wd = sw * (1 - 0.35 * t) * (1 + 0.5 * (1 - t) ** 5)
            L.append((cx - wd / 2, cy))
            R.append((cx + wd / 2, cy))
        d.polygon(P(L + R[::-1]), fill=255)

    def cap(d, P, ss):
        pts = [(xt + rc * math.cos(a), yt - hc * math.sin(a)) for a in np.linspace(0, math.pi, 40)]
        pts += [(xt - rc * math.cos(b), yt + rc * 0.14 * math.sin(b)) for b in np.linspace(0, math.pi, 30)]
        d.polygon(P(pts), fill=255)

    def gills(d, P, ss):
        d.ellipse(P([(xt - rc * 0.93, yt - rc * 0.04), (xt + rc * 0.93, yt + rc * 0.24)]), fill=255)

    spots = []
    for _ in range(int(rng.uniform(6, 13))):
        a, f = rng.uniform(0.18, 0.82) * math.pi, rng.uniform(0.25, 0.85)
        spots.append((xt + rc * f * math.cos(a), yt - hc * f * math.sin(a) * 0.95, rc * rng.uniform(0.04, 0.1)))

    def spot(d, P, ss):
        for sx, sy, sr in spots:
            d.ellipse(P([(sx - sr, sy - sr * 0.8), (sx + sr, sy + sr * 0.8)]), fill=255)

    ms, mc, mg, mp = (rmask(x0, y0, w, hh, f, ss=2) for f in (stem, cap, gills, spot))
    mp *= mc
    Y = np.arange(y0, y1, dtype=np.float32)[:, None]
    X = np.arange(x0, x1, dtype=np.float32)[None, :]
    fcap = np.clip((Y - (yt - hc)) / hc, 0, 1)
    stex = 0.85 + 0.15 * np.sin(X * 0.4 + np.sin(Y * 0.02) * 3)
    srgb = (C((30, 24, 52)) + C((90, 80, 140)) * np.clip((Y - yt) / h, 0, 1)[..., None] * 0.4) * stex[..., None]
    rgb = srgb
    rgb = rgb * (1 - mg[..., None]) + (col * 0.28) * mg[..., None]
    crgb = col * (0.12 + 0.3 * fcap[..., None])
    rgb = rgb * (1 - mc[..., None]) + crgb * mc[..., None]
    rgb = rgb * (1 - mp[..., None]) + (col * 0.6 + 40) * mp[..., None]
    a = np.maximum(np.maximum(ms, mc), mg)
    E = (col * (0.12 + 0.95 * fcap ** 3)[..., None] * mc[..., None]
         + (C((255, 255, 255)) * 0.35 + col * 0.7) * mp[..., None]
         + col * 0.95 * (mg * (1 - mc))[..., None]
         + col * 0.5 * (ms * (1 - mc) * (1 - mg) * np.exp(-np.clip(Y - yt, 0, None) / (h * 0.22)))[..., None])
    rgb = rgb * (1 - fog) + C(fogcol) * fog
    E = E * (1 - fog * 0.8)
    return dict(x0=x0, y0=y0, rgb=rgb.astype(np.float32), a=a.astype(np.float32), E=E.astype(np.float32),
                gx=xt, gy=yt + rc * 0.1, rc=rc, col=col)


class Foresta:
    """Foresta di funghi giganti bioluminescenti, fiume di luce e spore che salgono."""

    name = "02_foresta_bioluminescente"
    bloom = (110, 0.8)

    def __init__(self):
        rng = np.random.default_rng(202)
        img = vgrad([(0, (6, 3, 26)), (0.45, (30, 10, 66)), (0.7, (16, 26, 70)), (1, (6, 12, 30))])
        stars(img, rng, 300, 900, 0.8)
        draw_layers(img, planet(860, 330, 250, (40, 110, 140), (120, 220, 210), 3, light=(-0.6, 0.3),
                                atm=(120, 255, 230), bands=6, tilt=0.25))
        pal = [(40, 230, 255), (255, 60, 210), (150, 90, 255), (120, 255, 140), (255, 160, 60)]
        # strato lontano (statico, nella nebbia)
        g0 = ridge(rng, 1320, 30, f0=0.003, octaves=3)
        blend(img, ridge_mask(g0), (22, 18, 52))
        for i in range(12):
            x = rng.uniform(-40, W + 40)
            m = build_mushroom(x, g0[int(np.clip(x, 0, W - 1))] + 4, rng.uniform(150, 300), rng.uniform(50, 95),
                               rng.uniform(-25, 25), rng.uniform(14, 24), pal[rng.integers(0, 5)], 300 + i,
                               fog=0.55, fogcol=(40, 34, 90))
            comp(img, m["x0"], m["y0"], m["rgb"], m["a"])
            comp(img, m["x0"], m["y0"], m["E"], m["a"] * 0 + 0.5, add=True)
        self.bg = img
        self.fog1 = Clouds(1060, 520, 1080, 1, 21, (60, 44, 120), (120, 100, 190), sx=4, profile="band", opacity=0.55)
        self.fog2 = Clouds(1340, 560, 2160, 1, 22, (50, 50, 120), (110, 120, 200), sx=4, profile="band", opacity=0.4)
        # strato medio
        L1 = np.zeros((H, W, 3), np.float32)
        A1 = np.zeros((H, W), np.float32)
        g1 = ridge(rng, 1480, 35, f0=0.0025, octaves=3)
        m1 = ridge_mask(g1)
        L1 += m1[..., None] * C((16, 12, 38))
        A1 = np.maximum(A1, m1)
        self.mid = []
        for i, x in enumerate([90, 330, 520, 760, 980, 640, 230]):
            m = build_mushroom(x, g1[x] + 6, rng.uniform(260, 520), rng.uniform(80, 150), rng.uniform(-50, 50),
                               rng.uniform(20, 34), pal[i % 5], 400 + i, fog=0.2, fogcol=(40, 34, 90))
            comp(L1, m["x0"], m["y0"], m["rgb"], m["a"])
            sub = A1[max(m["y0"], 0):m["y0"] + m["a"].shape[0], max(m["x0"], 0):m["x0"] + m["a"].shape[1]]
            ys, xs = slice(max(0, -m["y0"]), None), slice(max(0, -m["x0"]), None)
            sub[:] = np.maximum(sub, m["a"][ys, xs][:sub.shape[0], :sub.shape[1]])
            m["k"], m["o"] = int(rng.integers(2, 5)), rng.uniform(0, 1)
            self.mid.append(m)
        self.L1, self.A1 = L1, A1
        # strato vicino: terreno + piante luminose
        L2 = np.zeros((H, W, 3), np.float32)
        g2 = ridge(rng, 1720, 40, f0=0.002, octaves=3)
        A2g = ridge_mask(g2)
        L2 += A2g[..., None] * C((8, 6, 20))
        plants = rmask(0, 0, W, H, lambda d, P, ss: [
            d.line(P([(x + math.sin(t * 3 + x) * 30 * t, g2[int(np.clip(x, 0, W - 1))] + 10 - hgt * t)
                      for t in np.linspace(0, 1, 12)]), fill=255, width=3 * ss)
            for x, hgt in zip(rng.uniform(0, W, 60), rng.uniform(40, 160, 60))], ss=2)
        L2 = L2 * (1 - plants[..., None]) + C((60, 200, 220)) * plants[..., None]
        A2g = np.maximum(A2g, plants)
        self.bulbs = [(x, g2[int(np.clip(x, 0, W - 1))] - rng.uniform(30, 170), pal[rng.integers(0, 5)], rng.uniform(0, 1))
                      for x in rng.uniform(0, W, 40)]
        self.L2g, self.A2g = L2, A2g
        # fiume di luce
        def river(d, P, ss):
            L, R = [], []
            for t in np.linspace(0, 1, 60):
                y = 1478 + (H + 20 - 1478) * t
                xc = 560 + 140 * math.sin(t * 3.6 + 0.4) * t
                wd = 8 + 330 * t ** 1.6
                L.append((xc - wd, y))
                R.append((xc + wd, y))
            d.polygon(P(L + R[::-1]), fill=255)
        rv = rmask(0, 0, W, H, river, ss=2)
        self.rtex = pnoise(1024, W, 1.15, 23, sx=5)
        self.rtex_rows = np.arange(H)
        # strato più vicino: funghi giganti
        L3 = np.zeros((H, W, 3), np.float32)
        A3 = np.zeros((H, W), np.float32)
        self.near = []
        for i, (x, h, rc, lean, sw) in enumerate([(70, 1250, 330, 70, 70), (1010, 980, 270, -60, 60),
                                                  (760, 420, 120, 20, 30), (330, 330, 90, -15, 24)]):
            m = build_mushroom(x, g2[min(x, W - 1)] + 30, h, rc, lean, sw, pal[(i + 2) % 5], 500 + i)
            comp(L3, m["x0"], m["y0"], m["rgb"], m["a"])
            m["k"], m["o"] = int(rng.integers(2, 4)), rng.uniform(0, 1)
            self.near.append(m)
            tmp = np.zeros((H, W), np.float32)
            comp(tmp[..., None].repeat(3, 2), 0, 0, (0, 0, 0), tmp)  # no-op, mantiene la forma
            y0, x0 = m["y0"], m["x0"]
            hh, ww = m["a"].shape
            ys0, xs0 = max(y0, 0), max(x0, 0)
            ys1, xs1 = min(y0 + hh, H), min(x0 + ww, W)
            A3[ys0:ys1, xs0:xs1] = np.maximum(A3[ys0:ys1, xs0:xs1], m["a"][ys0 - y0:ys1 - y0, xs0 - x0:xs1 - x0])
        self.L3, self.A3 = L3, A3
        self.river = (rv * (1 - A3))[..., None]
        # l'emissione del livello medio viene coperta da ciò che sta davanti
        for m in self.mid:
            hh, ww = m["a"].shape
            occ = np.ones((hh, ww), np.float32)
            y0, x0 = m["y0"], m["x0"]
            ys0, xs0 = max(y0, 0), max(x0, 0)
            ys1, xs1 = min(y0 + hh, H), min(x0 + ww, W)
            cov = np.maximum(self.A2g, A3)[ys0:ys1, xs0:xs1]
            occ[ys0 - y0:ys1 - y0, xs0 - x0:xs1 - x0] = 1 - cov
            m["E"] = m["E"] * occ[..., None]
        self.spores = [(rng.uniform(0, W), rng.uniform(0, 1), rng.integers(1, 3), rng.uniform(8, 50),
                        rng.integers(1, 4), rng.uniform(0, 1), pal[rng.integers(0, 5)], rng.integers(3, 9),
                        rng.uniform(0.4, 1.0)) for _ in range(240)]
        self.sc, self.sg = sprite(4, 1.3), sprite(16, 5)
        self.dith = dither(12)

    def frame(self, ph):
        img = self.bg.copy()
        self.fog1.draw(img, ph)
        img = img * (1 - self.A1[..., None]) + self.L1
        for m in self.mid:
            p = 0.6 + 0.4 * math.sin(TAU * (m["k"] * ph + m["o"]))
            comp(img, m["x0"], m["y0"], m["E"], np.full(m["a"].shape, p, np.float32), add=True)
            addspr(img, m["gx"], m["gy"], sprite(int(m["rc"] * 1.8), m["rc"] * 0.7), m["col"], 0.22 * p)
        self.fog2.draw(img, ph)
        img = img * (1 - self.A2g[..., None]) + self.L2g
        rows = ((np.arange(H) - 4 * 1024 * ph).astype(np.int64)) % 1024
        tex = self.rtex[rows]
        img += self.river * ((0.22 + 2.0 * tex ** 4)[..., None] * C((40, 210, 255)))
        for (x, y, c, o) in self.bulbs:
            p = 0.5 + 0.5 * math.sin(TAU * (3 * ph + o))
            addspr(img, x, y, self.sg, c, 0.35 * p)
            addspr(img, x, y, self.sc, (255, 255, 255), 0.7 * p)
        img = img * (1 - self.A3[..., None]) + self.L3
        for m in self.near:
            p = 0.6 + 0.4 * math.sin(TAU * (m["k"] * ph + m["o"]))
            comp(img, m["x0"], m["y0"], m["E"], np.full(m["a"].shape, p, np.float32), add=True)
            addspr(img, m["gx"], m["gy"] + m["rc"] * 0.3, sprite(int(m["rc"] * 1.6), m["rc"] * 0.6), m["col"], 0.3 * p)
        for (x0, y0, k, amp, mm, o, c, kt, s) in self.spores:
            y = (1 - (y0 + k * ph) % 1) * (H + 100) - 50
            x = x0 + amp * math.sin(TAU * (mm * ph + o))
            tw = 0.55 + 0.45 * math.sin(TAU * (kt * ph + o * 3))
            addspr(img, x, y, self.sg, c, 0.25 * tw * s)
            addspr(img, x, y, self.sc, (255, 255, 255), 0.9 * tw * s)
        return img


# ---------------------------------------------------------------------------


def whale_th(u, L):
    uc = np.clip(u, 0, 1)
    th = L * 0.115 * np.clip(np.sin(np.pi * uc ** 0.8), 0, 1) ** 0.55 * (0.4 + 0.6 * uc)
    return np.where((u >= 0) & (u <= 1), th, 0.0)


def whale_spine(u, cy, L, swim):
    uc = np.clip(u, 0, 1)
    return cy + L * 0.05 * np.sin(TAU * (uc * 0.6) - TAU * swim) * (1 - uc) ** 2


def whale(img, cx, cy, L, dirn, swim, dark, light, haze=0.0, hazecol=(0, 0, 0), spots=(120, 230, 255), spr=None):
    x0, x1 = int(cx - L * 0.75), int(cx + L * 0.75)
    y0, y1 = int(cy - L * 0.35), int(cy + L * 0.5)
    if x1 < 0 or x0 > W:
        return
    xs = np.arange(x0, x1, dtype=np.float32)
    u = (xs - cx) * dirn / L + 0.5
    sp = whale_spine(u, cy, L, swim)
    th = whale_th(u, L)
    Y = np.arange(y0, y1, dtype=np.float32)[:, None]
    dist = Y - sp[None, :]
    a = np.clip(th[None, :] - np.abs(dist) + 0.5, 0, 1)
    v = dist / np.maximum(th[None, :], 1)
    t = np.clip((v + 0.35) / 1.25, 0, 1)[..., None]
    rgb = C(dark) * (1 - t) + C(light) * t
    groove = 1 + 0.08 * np.sin(v * 30) * np.clip((v - 0.3) * 4, 0, 1)
    rgb *= groove[..., None]
    rim = np.exp(-((v + 0.9) / 0.09) ** 2) * 0.5
    rgb += rim[..., None] * C((255, 190, 230)) * 0.5
    # coda e pinna pettorale
    xt = cx - dirn * L * 0.5
    yt = float(whale_spine(np.array(0.0), cy, L, swim))
    sw = 0.55 * math.cos(TAU * swim)
    lobe = [(xt + dirn * L * 0.04, yt - L * 0.02), (xt - dirn * L * 0.19, yt - L * 0.14),
            (xt - dirn * L * 0.12, yt - L * 0.03), (xt - dirn * L * 0.09, yt),
            (xt - dirn * L * 0.12, yt + L * 0.03), (xt - dirn * L * 0.19, yt + L * 0.14),
            (xt + dirn * L * 0.04, yt + L * 0.02)]
    lobe = [rot(px, py, xt, yt, sw * dirn * 0.6) for px, py in lobe]
    uf = 0.66
    xf = cx + dirn * L * (uf - 0.5)
    yf = float(whale_spine(np.array(uf), cy, L, swim)) + float(whale_th(np.array(uf), L)) * 0.55
    fa = 0.3 * math.sin(TAU * swim + 1.2)
    fin = [(xf + dirn * L * 0.05, yf), (xf - dirn * L * 0.06, yf + L * 0.08), (xf - dirn * L * 0.15, yf + L * 0.21),
           (xf - dirn * L * 0.17, yf + L * 0.2), (xf - dirn * L * 0.05, yf - L * 0.01)]
    fin = [rot(px, py, xf, yf, fa * dirn) for px, py in fin]
    fm = rmask(x0, y0, x1 - x0, y1 - y0, lambda d, P, ss: (d.polygon(P(lobe), fill=255), d.polygon(P(fin), fill=255)), ss=2)
    fcol = C(dark) * 0.55 + C(light) * 0.45
    rgb = rgb * (1 - fm[..., None]) + fcol * fm[..., None]
    a = np.maximum(a, fm)
    ue = 0.86
    ex = cx + dirn * L * (ue - 0.5)
    ey = float(whale_spine(np.array(ue), cy, L, swim)) + float(whale_th(np.array(ue), L)) * 0.12
    X = xs[None, :]
    eye = np.clip(L * 0.009 - np.hypot(X - ex, Y - ey) + 0.5, 0, 1)
    rgb = rgb * (1 - eye[..., None]) + C((20, 10, 30)) * eye[..., None]
    rgb = rgb * (1 - haze) + C(hazecol) * haze
    comp(img, x0, y0, rgb, a)
    for j in range(12):
        uu = 0.18 + 0.64 * j / 11
        px = cx + dirn * L * (uu - 0.5)
        py = float(whale_spine(np.array(uu), cy, L, swim)) + float(whale_th(np.array(uu), L)) * (-0.15 + 0.3 * math.sin(j * 2.3))
        p = 0.5 + 0.5 * math.sin(TAU * swim * 2 - j * 0.7)
        addspr(img, px, py, spr, spots, (0.5 + 0.8 * p) * (1 - haze))


class Balene:
    """Balene celesti che nuotano sopra un oceano di nuvole al tramonto."""

    name = "03_balene_nel_cielo"
    bloom = (200, 0.6)

    def __init__(self):
        rng = np.random.default_rng(303)
        img = vgrad([(0, (40, 16, 80)), (0.22, (110, 40, 130)), (0.42, (220, 80, 120)),
                     (0.56, (255, 150, 100)), (0.62, (255, 205, 130)), (1, (255, 205, 130))])
        stars(img, rng, 160, 500, 0.7)
        self.sun = (540, 1150)
        addspr(img, *self.sun, sprite(1000, 380), (255, 120, 80), 0.5)
        addspr(img, *self.sun, sprite(380, 130), (255, 200, 140), 0.7)
        blend(img, np.clip(130.5 - np.hypot(XX - self.sun[0], YY - self.sun[1]), 0, 1), (255, 245, 215))
        # due lune piccole
        for (mx, my, mr, mc) in [(220, 300, 34, (255, 220, 240)), (300, 250, 16, (200, 230, 255))]:
            addspr(img, mx, my, sprite(int(mr * 4), mr * 1.4), mc, 0.25)
            blend(img, np.clip(mr + 0.5 - np.hypot(XX - mx, YY - my), 0, 1), mc)
        self.bg = img
        ry = np.arange(0, 1250, dtype=np.float32)[:, None]
        rx = np.arange(W, dtype=np.float32)[None, :]
        self.ang = np.arctan2(ry - self.sun[1], rx - self.sun[0])
        self.rfall = np.exp(-np.hypot(ry - self.sun[1], rx - self.sun[0]) / 650)
        self.cirrus = Clouds(160, 760, 1080, 1, 31, (190, 80, 150), (255, 180, 170), sx=10, a=1.3,
                             profile="band", opacity=0.55, soft=3)
        def light(y0, h, s):
            yy = np.arange(y0, y0 + h, dtype=np.float32)[:, None]
            g = np.exp(-((rx - 540) / 420) ** 2) * np.exp(-np.abs(yy - 1150) / 300)
            return (g[..., None] * C((90, 60, 20)) * s).astype(np.float32)
        self.c_far = Clouds(1100, 420, 1080, 1, 32, (220, 120, 150), (255, 220, 200), cover=0.8, sx=5, light=light(1100, 420, 1))
        self.c_mid = Clouds(1260, 660, 2160, 1, 33, (180, 90, 140), (255, 205, 190), cover=0.9, sx=3.5, light=light(1260, 660, 0.8))
        self.c_near = Clouds(1520, 400, 2160, 2, 34, (140, 60, 120), (255, 180, 175), cover=1.0, sx=2.5, light=light(1520, 400, 0.5))
        # (y medio, lunghezza, direzione, sfasamento, foschia, oscillazione)
        self.whales = [(560, 300, -1, 0.72, 0.55, 30), (1010, 520, 1, 0.42, 0.25, 50),
                       (780, 980, -1, 0.0, 0.0, 70), (930, 330, -1, 0.04, 0.0, 60)]
        self.sp_small = sprite(6, 2.0)
        self.trail = sprite(5, 1.6)
        self.dith = dither(13)

    def whale_pos(self, ph, wdef):
        cy0, L, dirn, off, hz, amp = wdef
        q = (ph + off) % 1
        start, end = (W + L * 0.9, -L * 0.9) if dirn < 0 else (-L * 0.9, W + L * 0.9)
        cx = start + (end - start) * q
        cy = cy0 + amp * math.sin(TAU * (2 * ph + off))
        return cx, cy

    def frame(self, ph):
        img = self.bg.copy()
        rays = (0.5 + 0.5 * np.sin(self.ang * 26 + 1.5 * np.sin(self.ang * 5 + TAU * ph))) ** 3
        img[:1250] += (rays * self.rfall)[..., None] * C((255, 190, 130)) * 0.22
        self.cirrus.draw(img, ph)
        self.c_far.draw(img, ph)
        order = sorted(self.whales, key=lambda w: w[1])
        for wd in order:
            cy0, L, dirn, off, hz, amp = wd
            if hz > 0.3:
                self.draw_whale(img, ph, wd)
        self.c_mid.draw(img, ph)
        for wd in order:
            if wd[4] <= 0.3:
                self.draw_whale(img, ph, wd)
        self.c_near.draw(img, ph)
        return img

    def draw_whale(self, img, ph, wd):
        cy0, L, dirn, off, hz, amp = wd
        swim = 6 * ph + off * 3
        for j in range(1, 46):
            q = ph - j * 0.0025
            tx, ty = self.whale_pos(q, wd)
            tx -= dirn * L * 0.5
            jx = math.sin(j * 12.9898 + off * 7) * L * 0.05 * (1 + j * 0.04)
            jy = math.sin(j * 78.233 + off * 3) * L * 0.05 * (1 + j * 0.04)
            addspr(img, tx + jx, ty + jy - j * 0.6, self.trail, (190, 240, 255), 1.1 * (1 - j / 46) * (1 - hz))
        cx, cy = self.whale_pos(ph, wd)
        whale(img, cx, cy, L, dirn, swim, (45, 30, 90), (250, 160, 170), haze=hz, hazecol=(240, 140, 150),
              spr=self.sp_small)


# ---------------------------------------------------------------------------


def crystal(img, xb, yb, hgt, wd, lean, cols, haze=0.0, hazecol=(0, 0, 0), alpha=0.9):
    ax, ay = math.sin(lean), -math.cos(lean)
    px, py = math.cos(lean), math.sin(lean)
    sh = hgt * 0.8

    def pt(s, t):
        return (xb + px * s * wd + ax * t, yb + py * s * wd + ay * t)

    edges = [-0.5, -0.12, 0.22, 0.5]
    pts = [pt(s, t) for s in edges for t in (0, sh)] + [pt(0.05, hgt)]
    x0, x1 = int(min(p[0] for p in pts)) - 4, int(max(p[0] for p in pts)) + 4
    y0, y1 = int(min(p[1] for p in pts)) - 4, int(max(p[1] for p in pts)) + 4
    w, h = x1 - x0, y1 - y0
    X = np.arange(x0, x1, dtype=np.float32)[None, :]
    Y = np.arange(y0, y1, dtype=np.float32)[:, None]
    t = np.clip(((X - xb) * ax + (Y - yb) * ay) / hgt, 0, 1)
    rgb = np.zeros((h, w, 3), np.float32)
    a = np.zeros((h, w), np.float32)
    for i in range(3):
        s0, s1 = edges[i], edges[i + 1]
        quad = [pt(s0, 0), pt(s1, 0), pt(s1, sh), pt(s0, sh)]
        tri = [pt(s0, sh), pt(s1, sh), pt(0.05, hgt)]
        m = rmask(x0, y0, w, h, lambda d, P, ss: (d.polygon(P(quad), fill=255), d.polygon(P(tri), fill=255)), ss=2)
        c = C(cols[i]) * (0.55 + 0.75 * t[..., None]) * (1 + 0.07 * np.sin(t * 50 + i * 2))[..., None]
        rgb = rgb * (1 - m[..., None]) + c * m[..., None]
        a = np.maximum(a, m)
    lines = rmask(x0, y0, w, h, lambda d, P, ss: [d.line(P([pt(s, 0), pt(s, sh), pt(0.05, hgt)]), fill=255, width=ss * 2)
                                                  for s in edges], ss=2)
    rgb += lines[..., None] * C((255, 255, 255)) * 0.55
    rgb = rgb * (1 - haze) + C(hazecol) * haze
    comp(img, x0, y0, rgb, a * alpha)
    return dict(pt=pt, sh=sh, hgt=hgt, edges=edges, col=cols[2], wd=wd, haze=haze)


class Cristalli:
    """Deserto di dune rosa con due soli, guglie di cristallo, frammenti fluttuanti e raggi prismatici."""

    name = "04_deserto_di_cristallo"
    bloom = (190, 0.6)

    def __init__(self):
        rng = np.random.default_rng(404)
        HZ = 1180
        img = vgrad([(0, (12, 6, 42)), (0.28, (60, 20, 104)), (0.5, (190, 60, 124)),
                     (HZ / H, (255, 150, 100)), (1, (255, 150, 100))])
        # nebulosa diagonale
        neb = pnoise(H, W, 1.25, 41)
        neb2 = pnoise(H, W, 1.1, 42)
        dline = (YY - (900 - XX * 0.9)) / 260
        band = np.exp(-dline ** 2) * np.clip(neb - 0.35, 0, 1) * 2.2
        ncol = C((255, 80, 200)) * (1 - neb2[..., None]) + C((60, 200, 255)) * neb2[..., None]
        img += (band * (YY < HZ))[..., None] * ncol * 0.55
        stars(img, rng, 420, HZ - 200, 1.0)
        # due soli
        addspr(img, 830, 560, sprite(320, 110), (150, 200, 255), 0.6)
        blend(img, np.clip(36.5 - np.hypot(XX - 830, YY - 560), 0, 1), (235, 245, 255))
        halo = np.exp(-((np.hypot(XX - 830, YY - 560) - 140) / 6) ** 2) * 0.25
        img += halo[..., None] * palette(np.hypot(XX - 830, YY - 560) / 60)[..., :] * 120
        addspr(img, 250, 1090, sprite(800, 280), (255, 110, 60), 0.55)
        blend(img, np.clip(150.5 - np.hypot(XX - 250, YY - 1090), 0, 1), (255, 200, 130))
        self.crys = []
        layers = [(1180, 50, (200, 110, 160), (120, 60, 120), 0.5), (1320, 70, (235, 130, 150), (140, 60, 110), 0.3),
                  (1520, 90, (255, 150, 140), (150, 60, 100), 0.12), (1760, 70, (255, 170, 140), (130, 50, 90), 0.0)]
        csets = {0: [(150, 70, 0.1), (960, 90, -0.1)],
                 1: [(80, 260, 0.15), (130, 160, -0.2), (1010, 300, -0.12), (930, 180, 0.2)],
                 2: [(560, 1050, 0.02), (440, 620, -0.22), (680, 720, 0.25), (380, 380, -0.4), (760, 420, 0.38)],
                 3: [(60, 520, 0.25), (1030, 600, -0.2)]}
        palc = [((150, 255, 240), (60, 200, 230), (30, 90, 170)), ((255, 170, 240), (220, 90, 220), (110, 40, 150)),
                ((200, 190, 255), (130, 110, 255), (60, 40, 160))]
        for li, (base, amp, cl, cs, hz) in enumerate(layers):
            hgt = ridge(rng, base, amp, f0=0.0016, octaves=4, sharp=True)
            dh = np.convolve(np.gradient(hgt), np.ones(25) / 25, mode="same")
            lit = np.clip(0.5 - dh * 1.8, 0, 1)[None, :]
            depthf = np.exp(-np.clip(YY - hgt[None, :], 0, None) / 260)
            ripple = 1 + 0.05 * np.sin((YY - hgt[None, :]) * 0.35 + np.sin(XX * 0.01) * 4)
            dcol = (C(cs) + (C(cl) - C(cs)) * (lit * (0.4 + 0.6 * depthf))[..., None]) * ripple[..., None]
            dcol = dcol * (1 - hz) + C((230, 130, 150)) * hz
            m = ridge_mask(hgt)[..., None]
            img = img * (1 - m) + dcol * m
            for ci, (x, h, lean) in enumerate(csets[li]):
                for k in range(3 if h > 500 else 1):
                    xx = x + (k - 1) * h * 0.18 if k else x
                    hh = h * (1 if k == 0 else rng.uniform(0.35, 0.55))
                    ln = lean + (0 if k == 0 else (k - 1.5) * 0.5)
                    c = crystal(img, xx, hgt[int(np.clip(xx, 0, W - 1))] + 15, hh, hh * 0.2, ln,
                                palc[(ci + li) % 3], haze=hz, hazecol=(230, 130, 160))
                    c["o"] = rng.uniform(0, 1)
                    c["k"] = int(rng.integers(1, 4))
                    self.crys.append(c)
        self.bg = img
        main = [c for c in self.crys if c["hgt"] > 1000][0]
        self.origin = main["pt"](0.05, main["hgt"])
        ox, oy = self.origin
        self.bang = np.arctan2(YY[:1500] - oy, XX[:1500] - ox)
        self.brad = np.hypot(YY[:1500] - oy, XX[:1500] - ox)
        self.shards = [(rng.uniform(80, W - 80), rng.uniform(300, 1500), rng.uniform(20, 90), rng.uniform(15, 60),
                        rng.integers(1, 3), rng.integers(1, 3), rng.uniform(0, 1), rng.uniform(0, 1),
                        rng.uniform(10, 34), rng.choice([-2, -1, 1, 2]), palc[rng.integers(0, 3)]) for _ in range(22)]
        self.sand = [(rng.uniform(0, 1), rng.uniform(1250, H), rng.integers(3, 8), rng.uniform(0.3, 1)) for _ in range(160)]
        self.sand_spr = esprite(16, 2, 7, 0.9)
        self.flare = flare(40)
        self.glow = sprite(60, 20)
        self.dith = dither(14)

    def frame(self, ph):
        img = self.bg.copy()
        # raggi prismatici che spazzano il cielo
        for base, k, sgn in [(-2.0, 1, 1), (-1.1, 1, -1)]:
            phi = base + 0.28 * math.sin(TAU * (k * ph)) * sgn
            d = (self.bang - phi + math.pi) % TAU - math.pi
            inten = np.exp(-(d / 0.07) ** 2) * np.exp(-self.brad / 1300) * np.clip(self.brad / 80, 0, 1)
            img[:1500] += (inten[..., None] * palette(d / 0.14 + 0.1)) * 130
        for c in self.crys:
            p = 0.5 + 0.5 * math.sin(TAU * (c["k"] * ph + c["o"]))
            cx, cy = c["pt"](0.05, c["hgt"] * 0.45)
            addspr(img, cx, cy, sprite(int(c["wd"] * 2), c["wd"] * 0.8), c["col"], 0.35 * p * (1 - c["haze"]))
            for j, s in enumerate(c["edges"][1:3]):
                q = (c["k"] * ph + c["o"] + j * 0.5) % 1
                gx, gy = c["pt"](s, q * c["sh"])
                addspr(img, gx, gy, self.flare, (255, 255, 255), 0.9 * math.sin(math.pi * q) * (1 - c["haze"]))
        ox, oy = self.origin
        addspr(img, ox, oy, self.flare, (255, 240, 255), 1.6 + 0.5 * math.sin(TAU * 3 * ph))
        for (x0, y0, ax, ay, mx, my, o1, o2, s, kr, cols) in self.shards:
            x = x0 + ax * math.sin(TAU * (mx * ph + o1))
            y = y0 + ay * math.sin(TAU * (my * ph + o2))
            ang = TAU * (kr * ph + o1)
            sq = math.cos(ang)
            pts = [(x, y - s * 1.6), (x + s * sq, y), (x, y + s * 1.4), (x - s * sq, y)]
            ctr = (x + s * 0.3 * math.sin(ang), y - s * 0.1)
            bx0, by0 = int(x - s * 1.2), int(y - s * 1.8)
            bw, bh = int(s * 2.4) + 2, int(s * 3.4) + 2
            tris = [[pts[0], pts[1], ctr], [pts[1], pts[2], ctr], [pts[2], pts[3], ctr], [pts[3], pts[0], ctr]]
            shades = [1.0, 0.6, 0.35, 0.75] if sq > 0 else [0.75, 0.35, 0.6, 1.0]
            for tri, shv in zip(tris, shades):
                m = rmask(bx0, by0, bw, bh, lambda d, P, ss, tri=tri: d.polygon(P(tri), fill=255), ss=2)
                comp(img, bx0, by0, C(cols[1]) * shv + 40 * shv, m * 0.92)
            addspr(img, x, y, self.glow, cols[0], 0.18)
        for (x0, y0, k, s) in self.sand:
            x = (1 - (x0 + k * ph) % 1) * (W + 100) - 50
            y = y0 + 12 * math.sin(TAU * (k * ph + x0))
            addspr(img, x, y, self.sand_spr, (255, 210, 190), 0.35 * s)
        return img


# ---------------------------------------------------------------------------


class Meduse:
    """Meduse luminose che salgono nel cielo, galassia a spirale, arco di roccia e lago specchio."""

    name = "05_meduse_celesti"
    bloom = (120, 0.85)

    def __init__(self):
        rng = np.random.default_rng(505)
        self.hz = HZ = 1300
        img = vgrad([(0, (4, 4, 22)), (0.4, (14, 10, 46)), (HZ / H, (30, 22, 70)), (1, (30, 22, 70))])
        n1, n2, n3 = pnoise(H, W, 1.3, 51), pnoise(H, W, 1.2, 52), pnoise(H, W, 1.0, 53)
        big = np.exp(-((XX - 300 - YY * 0.3) / 420) ** 2)
        img += (np.clip(n1 - 0.45, 0, 1) * 2.0 * big)[..., None] * C((220, 50, 170)) * 0.7
        img += (np.clip(n2 - 0.5, 0, 1) * 2.4)[..., None] * C((40, 140, 230)) * 0.55
        img += (np.clip(n3 - 0.62, 0, 1) * 3)[..., None] * C((255, 200, 120)) * 0.25
        stars(img, rng, 700, HZ, 1.0)
        self.bg = img
        # galassia
        self.gc = (700, 470)
        gw, gh = 820, 560
        gy, gx = np.mgrid[0:gh, 0:gw].astype(np.float32)
        dx, dy = gx - gw / 2, gy - gh / 2
        t = -0.45
        u = dx * math.cos(t) + dy * math.sin(t)
        v = (-dx * math.sin(t) + dy * math.cos(t)) / 0.42
        self.gr = np.hypot(u, v)
        self.gth = np.arctan2(v, u)
        self.glogr = np.log(self.gr / 30 + 1)
        self.gtex = pnoise(gh, gw, 1.1, 54)
        self.gbox = (int(self.gc[0] - gw / 2), int(self.gc[1] - gh / 2))
        # montagne e arco di roccia
        fg = np.zeros((H, W, 3), np.float32)
        fa = np.zeros((H, W), np.float32)
        for base, amp, col in [(1180, 110, (24, 18, 54)), (1270, 60, (14, 10, 34))]:
            m = ridge_mask(ridge(rng, base, amp, f0=0.002, octaves=5, sharp=True))
            fg = fg * (1 - m[..., None]) + C(col) * m[..., None]
            fa = np.maximum(fa, m)
        outer = ((XX - 330) / 390) ** 2 + ((YY - 1310) / 860) ** 2 < 1
        inner = ((XX - 360) / 255) ** 2 + ((YY - 1330) / 700) ** 2 < 1
        arch = (outer & ~inner & (YY < HZ + 2)).astype(np.float32)
        arch = np.asarray(Image.fromarray((arch * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255
        rt = pnoise(H, W, 1.4, 55)
        acol = C((26, 16, 44)) * (0.7 + 0.6 * rt[..., None])
        rim = np.clip(arch - np.roll(np.roll(arch, 7, axis=0), -7, axis=1), 0, 1)
        acol = acol + rim[..., None] * C((90, 220, 255)) * 0.9
        fg = fg * (1 - arch[..., None]) + acol * arch[..., None]
        fa = np.maximum(fa, arch)
        self.fg, self.fa = fg, fa[..., None]
        # cristalli/muschio luminoso sull'arco
        ys, xs = np.nonzero(rim > 0.4)
        sel = rng.choice(len(xs), 70, replace=False)
        self.moss = [(xs[i], ys[i], rng.uniform(0, 1)) for i in sel]
        pal = [(255, 90, 200), (80, 220, 255), (170, 120, 255), (255, 190, 90), (120, 255, 200)]
        self.jellies = sorted([(rng.uniform(80, W - 80), rng.uniform(0, 1), rng.uniform(26, 120),
                                pal[rng.integers(0, 5)], rng.integers(6, 11), rng.uniform(0, 1), rng.uniform(20, 70))
                               for _ in range(15)], key=lambda j: j[2])
        self.pads = [(rng.uniform(80, W - 80), rng.uniform(HZ + 140, H - 60), pal[rng.integers(0, 5)], rng.uniform(0, 1))
                     for _ in range(9)]
        self.mc, self.mg = sprite(3, 1.1), sprite(12, 4)
        self.fl = flare(30)
        self.dith = dither(15)

    def jelly(self, img, x, y, s, col, pulse, ph, o):
        rx, ry = s * (1 + 0.1 * pulse), s * 0.78 * (1 - 0.12 * pulse)
        tl = s * 3.4 * (1 - 0.1 * pulse)
        x0, y0 = int(x - rx * 1.7), int(y - ry - 6)
        w, hh = int(rx * 3.4), int(ry + tl + 14)
        X = np.arange(x0, x0 + w, dtype=np.float32)[None, :]
        Y = np.arange(y0, y0 + hh, dtype=np.float32)[:, None]
        dx, dy = (X - x) / rx, (Y - y) / ry
        d = np.sqrt(dx * dx + dy * dy)
        edge = 0.12 + 0.2 * dx ** 2
        m = np.clip((1 - d) * rx * 0.4, 0, 1) * np.clip((edge - dy) * ry * 0.4, 0, 1)
        stripes = 0.8 + 0.2 * np.cos(np.arctan2(dx, -dy) * 16)
        inten = m * (0.16 + 0.84 * d ** 3) * stripes + m * 0.6 * np.exp(-(dx ** 2 + (dy + 0.3) ** 2) / 0.05)
        col = C(col)
        def tent(dr, P, ss):
            for j in range(9):
                sx = x + rx * (j / 8 * 1.7 - 0.85) * 0.92
                sy = y + ry * (0.12 + 0.2 * (j / 8 * 2 - 1) ** 2)
                pts = []
                for i in range(16):
                    t = i / 15
                    pts.append((sx + s * 0.22 * t * math.sin(t * 5 - TAU * 3 * ph + j + o * 6), sy + t * tl * (0.7 + 0.3 * ((j * 7) % 5) / 4)))
                dr.line(P(pts), fill=255, width=max(1, int(ss * max(1, s / 40))))
            for j in range(3):
                sx = x + rx * (j - 1) * 0.2
                pts = [(sx + s * 0.18 * math.sin(t * 4 - TAU * 2 * ph + j * 2), y + ry * 0.1 + t * tl * 0.6) for t in np.linspace(0, 1, 14)]
                dr.line(P(pts), fill=255, width=int(ss * max(2, s / 12)))
        tm = rmask(x0, y0, w, hh, tent, ss=2)
        fade = np.clip(1 - (Y - y) / tl, 0, 1) ** 1.3
        total = inten + tm * fade * 0.55 * (1 - m)
        comp(img, x0, y0, col, total, add=True)
        addspr(img, x, y + ry * 0.2, sprite(int(s * 2.2), s * 0.9), col, 0.28)

    def frame(self, ph):
        img = self.bg.copy()
        gx0, gy0 = self.gbox
        arms = 0.5 + 0.5 * np.cos(2 * self.gth - 5.5 * self.glogr + TAU * ph)
        dust = np.clip(1 - 0.6 * np.exp(-((arms - 0.15) / 0.1) ** 2) * np.exp(-self.gr / 220), 0, 1)
        gal = (np.exp(-self.gr / 140) * arms ** 2 * (0.6 + 0.8 * self.gtex) * dust)[..., None] * C((150, 160, 255)) * 1.2
        gal += np.exp(-(self.gr / 36) ** 2)[..., None] * C((255, 225, 190)) * 1.6
        gal += (np.exp(-self.gr / 220) * 0.25)[..., None] * C((120, 80, 200))
        comp(img, gx0, gy0, gal, np.ones(self.gr.shape, np.float32), add=True)
        for i, q0 in enumerate((0.15, 0.48, 0.8)):
            t = (ph - q0) / 0.035
            if 0 <= t <= 1:
                sx, sy = 950 - 180 * i, 120 + 160 * i
                for j in range(36):
                    q = t - j * 0.012
                    if q < 0:
                        break
                    addspr(img, sx - 480 * q, sy + 200 * q, self.mc, (255, 250, 240), 1.8 * (1 - j / 36) * math.sin(math.pi * t))
        for (x, y0, s, col, kp, o, sw) in self.jellies:
            y = self.hz + 60 - ((y0 + ph) % 1) * (self.hz + 500)
            x2 = x + sw * math.sin(TAU * (ph * 2 + o))
            pulse = math.sin(TAU * (kp * ph + o))
            self.jelly(img, x2, y + 8 * pulse, s, col, pulse, ph, o)
        img = img * (1 - self.fa) + self.fg * self.fa
        for (x, y, o) in self.moss:
            p = 0.5 + 0.5 * math.sin(TAU * (4 * ph + o))
            addspr(img, x, y, self.mg, (80, 230, 255), 0.25 * p)
            addspr(img, x, y, self.mc, (220, 255, 255), 0.8 * p)
        reflect(img, self.hz, ph, amp=3, waves=4, dark=0.62, tint=(8, 6, 24))
        for (x, y, col, o) in self.pads:
            sc = 0.5 + 0.5 * (y - self.hz) / (H - self.hz)
            pad = np.clip(1 - (((XX[int(y - 30):int(y + 30), :] - x) / (70 * sc)) ** 2 + ((YY[int(y - 30):int(y + 30), :] - y) / (18 * sc)) ** 2), 0, 1)
            pad = np.clip(pad * 6, 0, 1)
            sub = img[int(y - 30):int(y + 30)]
            sub[:] = sub * (1 - pad[..., None]) + C((18, 40, 46)) * pad[..., None]
            p = 0.6 + 0.4 * math.sin(TAU * (2 * ph + o))
            addspr(img, x, y - 10 * sc, sprite(int(60 * sc), 22 * sc), col, 0.5 * p)
            addspr(img, x, y - 10 * sc, self.fl, (255, 240, 250), 0.6 * p * sc)
        return img


SCENES = {c.name: c for c in (Isole, Foresta, Balene, Cristalli, Meduse)}


def render(cls):
    sc = cls()
    path = os.path.join(OUT, sc.name + ".mp4")
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
           "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "slow", "-crf", "20",
           "-pix_fmt", "yuv420p", "-movflags", "+faststart", path]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(N):
        fr = post(sc.frame(i / N), *sc.bloom, sc.dith)
        if i == 0:
            Image.fromarray(fr).save(os.path.join(OUT, sc.name + ".png"))
        p.stdin.write(fr.tobytes())
        if i % 150 == 0:
            print(sc.name, i, "/", N, flush=True)
    p.stdin.close()
    p.wait()
    print("ok", path, flush=True)


if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] == "--anteprima":
        sc = SCENES[args[1]]()
        dest = args[2] if len(args) > 2 else OUT
        import time
        for q in (0.0, 0.5):
            t0 = time.time()
            fr = post(sc.frame(q), *sc.bloom, sc.dith)
            print(sc.name, "s/frame", round(time.time() - t0, 2))
            Image.fromarray(fr).resize((W // 2, H // 2)).save(os.path.join(dest, f"{sc.name}_{q}.png"))
    else:
        for name in (args or SCENES):
            render(SCENES[name])
