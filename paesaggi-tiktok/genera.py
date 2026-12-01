"""Generatore di paesaggi animati in loop perfetto per TikTok (1080x1920, 30fps).

Uso:  python3 genera.py [nome_scena ...]      (senza argomenti: tutte)
      python3 genera.py --anteprima nome      (salva solo alcuni PNG di prova)

Ogni movimento è periodico sulla durata del loop, quindi l'ultimo frame
si ricollega al primo senza stacchi: il video si può ripetere all'infinito.
"""
import math
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 1080, 1920
FPS = 30
DUR = 12  # secondi per loop
N = FPS * DUR
TAU = 2 * math.pi
OUT = os.path.dirname(os.path.abspath(__file__))

# ---------------------------------------------------------------- utilità

YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)


def vgrad(stops, h=H):
    """Gradiente verticale: stops = [(pos 0..1, (r,g,b)), ...] -> h x W x 3."""
    ys = np.linspace(0, 1, h)
    col = np.zeros((h, 3), np.float32)
    for c in range(3):
        col[:, c] = np.interp(ys, [s[0] for s in stops], [s[1][c] for s in stops])
    return np.repeat(col[:, None, :], W, axis=1)


def ridge(rng, base, amp, f0=0.0025, octaves=6, sharp=False):
    x = np.arange(W, dtype=np.float32)
    h = np.zeros(W, np.float32)
    for o in range(octaves):
        f = f0 * (2 ** o) * rng.uniform(0.8, 1.25)
        s = np.sin(x * f + rng.uniform(0, TAU))
        if sharp:
            s = 1 - 2 * np.abs(s)
        h += amp / (1.9 ** o) * s
    return base - h


def ridge_mask(heights):
    return np.clip(YY - heights[None, :] + 0.5, 0, 1)


def blend(img, mask, color, alpha=1.0):
    m = (mask * alpha)[..., None]
    img *= 1 - m
    img += m * np.asarray(color, np.float32)


def sprite(r, sigma):
    a = np.arange(-r, r + 1, dtype=np.float32)
    g = np.exp(-(a[None, :] ** 2 + a[:, None] ** 2) / (2 * sigma ** 2))
    return g


def add_sprite(img, x, y, spr, color, amp=1.0, mode="add"):
    r = spr.shape[0] // 2
    xi, yi = int(round(x)), int(round(y))
    x0, x1 = xi - r, xi + r + 1
    y0, y1 = yi - r, yi + r + 1
    sx0, sy0 = max(0, -x0), max(0, -y0)
    sx1 = spr.shape[1] - max(0, x1 - W)
    sy1 = spr.shape[0] - max(0, y1 - H)
    x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W), min(y1, H)
    if x0 >= x1 or y0 >= y1:
        return
    s = spr[sy0:sy1, sx0:sx1][..., None] * amp
    c = np.asarray(color, np.float32)
    if mode == "add":
        img[y0:y1, x0:x1] += s * c
    else:  # "over": mescola verso il colore
        reg = img[y0:y1, x0:x1]
        reg += (c - reg) * np.clip(s, 0, 1)


def supersampled_mask(draw_fn, scale=2):
    im = Image.new("L", (W * scale, H * scale), 0)
    draw_fn(ImageDraw.Draw(im), scale)
    im = im.resize((W, H), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255.0


def pine(d, x, base, h, w, s):
    """Abete stilizzato a strati (coordinate già in scala s)."""
    tiers = 5
    d.rectangle([(x - w * 0.06) * s, (base - h * 0.12) * s, (x + w * 0.06) * s, base * s], fill=255)
    for i in range(tiers):
        t = i / tiers
        top = base - h * (0.12 + 0.88 * (t + 1 / tiers) * 1.0) - h * 0.02
        bot = base - h * (0.10 + 0.80 * t)
        half = w * 0.5 * (1 - t * 0.75)
        d.polygon([(x * s, top * s), ((x - half) * s, bot * s), ((x + half) * s, bot * s)], fill=255)


def reflect(img, hz, phase, amp=6.0, waves=3, dark=0.55, tint=(0, 0, 0), squash=1.0):
    """Riflesso nell'acqua sotto la riga hz, con increspature in loop."""
    rows = np.arange(hz, H)
    d = (rows - hz) / (H - hz)
    src_y = np.clip(hz - 1 - ((rows - hz) * squash).astype(int), 0, hz - 1)
    yy = rows[:, None].astype(np.float32)
    xx = np.arange(W, dtype=np.float32)[None, :]
    disp = (amp * (0.3 + 2.5 * d))[:, None] * (
        np.sin(yy * 0.55 / (0.15 + d[:, None]) * 0.12 - TAU * waves * phase)
        + 0.5 * np.sin(xx * 0.013 + yy * 0.21 + TAU * phase)
    )
    src_x = np.clip((xx + disp).astype(int), 0, W - 1)
    refl = img[src_y[:, None], src_x]
    k = (dark * (1 - 0.35 * d))[:, None, None]
    img[hz:] = refl * k + np.asarray(tint, np.float32) * (1 - k)


def dither(seed=7):
    return np.random.default_rng(seed).uniform(-1.2, 1.2, (H, W, 1)).astype(np.float32)


def to_u8(img, dith):
    return np.clip(img + dith, 0, 255).astype(np.uint8)


# ---------------------------------------------------------------- scene


class Tramonto:
    """Tramonto sul mare: sole che pulsa, riflesso scintillante, onde, gabbiani."""

    name = "01_tramonto_sul_mare"

    def __init__(self):
        rng = np.random.default_rng(11)
        self.hz = HZ = 1180
        self.sky = vgrad([(0, (38, 18, 72)), (0.25, (92, 34, 108)), (0.45, (205, 78, 96)),
                          (0.56, (250, 150, 92)), (HZ / H, (255, 206, 128)), (1, (255, 206, 128))])
        # nuvole: macchie morbide illuminate dal basso
        cl = Image.new("L", (W, H), 0)
        d = ImageDraw.Draw(cl)
        for _ in range(26):
            cx, cy = rng.uniform(-100, W + 100), rng.uniform(250, 820)
            rx, ry = rng.uniform(120, 320), rng.uniform(14, 34)
            d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=int(rng.uniform(120, 230)))
        self.clouds = np.asarray(cl.filter(ImageFilter.GaussianBlur(16)), np.float32) / 255
        self.sun = (W / 2, HZ - 95)
        self.glow_big = sprite(700, 260)
        self.glow_mid = sprite(300, 110)
        self.disc = np.clip(115.5 - np.hypot(XX - self.sun[0], YY - self.sun[1]), 0, 1)
        self.dith = dither(1)
        self.birds = [(rng.uniform(380, 700), rng.uniform(0.7, 1.2), rng.uniform(0, 1)) for _ in range(5)]

    def frame(self, ph):
        img = self.sky.copy()
        HZ = self.hz
        pulse = 1 + 0.06 * math.sin(TAU * ph)
        add_sprite(img, *self.sun, self.glow_big, (120, 50, 20), 0.55 * pulse)
        add_sprite(img, *self.sun, self.glow_mid, (255, 170, 90), 0.5 * pulse)
        blend(img, self.disc, (255, 238, 190))
        # nuvole con leggero ondeggiare
        sh = int(round(18 * math.sin(TAU * ph)))
        cm = np.roll(self.clouds, sh, axis=1)
        lit = np.clip(1 - (YY / HZ), 0, 1)[..., None]
        cloud_col = (1 - lit) * np.array([255, 150, 120], np.float32) + lit * np.array([120, 50, 110], np.float32)
        img = img * (1 - cm[..., None] * 0.85) + cloud_col * cm[..., None] * 0.85
        # gabbiani
        bird = Image.new("L", (W * 2, H * 2), 0)
        bd = ImageDraw.Draw(bird)
        for (by, sc, off) in self.birds:
            p = (ph + off) % 1
            bx = -120 + (W + 240) * p
            yy = by + 25 * math.sin(TAU * (2 * p + off))
            flap = math.sin(TAU * (8 * ph + off * 3))
            span = 26 * sc
            wing = 10 * sc * flap
            pts = [(bx - span, yy - wing), (bx - span * 0.45, yy - wing * 0.3 - 4 * sc), (bx, yy),
                   (bx + span * 0.45, yy - wing * 0.3 - 4 * sc), (bx + span, yy - wing)]
            bd.line([(x * 2, y * 2) for x, y in pts], fill=255, width=int(5 * sc), joint="curve")
        bm = np.asarray(bird.resize((W, H), Image.LANCZOS), np.float32) / 255
        blend(img, bm, (40, 18, 45), 0.9)
        # mare: riflesso del cielo + onde
        reflect(img, HZ, ph, amp=5, waves=2, dark=0.5, tint=(30, 12, 50), squash=0.5)
        sea = img[HZ:]
        rows = np.arange(HZ, H, dtype=np.float32)
        d = ((rows - HZ) / (H - HZ))[:, None]
        x = np.arange(W, dtype=np.float32)[None, :]
        v = 1.0 / (d + 0.025)
        wave = np.sin(v * 2.2 - TAU * 3 * ph + np.sin(x * 0.011 / (d + 0.08) + TAU * ph) * 1.4)
        wave2 = np.sin(v * 1.3 + x * 0.004 / (d + 0.1) - TAU * 2 * ph)
        sea += (wave * 10 + wave2 * 6)[..., None] * (0.3 + d[..., None])
        # colonna di luce del sole sull'acqua
        width = 40 + 230 * d
        col = np.exp(-((x - W / 2) ** 2) / (2 * width ** 2))
        sparkle = np.clip(wave * 0.6 + wave2 * 0.5, 0, None) ** 3
        sea += (col * (0.35 + 1.3 * sparkle) * (1 - d * 0.6))[..., None] * np.array([255, 170, 90], np.float32)
        # linea dell'orizzonte morbida
        img[HZ - 2:HZ + 3] = img[HZ - 2:HZ + 3] * 0.85 + np.array([255, 210, 150], np.float32) * 0.15
        return to_u8(img, self.dith)


class Aurora:
    """Aurora boreale su montagne e lago, stelle che brillano, stella cadente."""

    name = "02_aurora_boreale"

    def __init__(self):
        rng = np.random.default_rng(22)
        self.hz = HZ = 1430
        sky = vgrad([(0, (3, 5, 18)), (0.45, (8, 18, 45)), (HZ / H, (20, 45, 80)), (1, (20, 45, 80))])
        self.stars = [(rng.uniform(0, W), rng.uniform(0, HZ - 150), rng.uniform(0.25, 1.0),
                       rng.integers(1, 5), rng.uniform(0, 1)) for _ in range(380)]
        self.spr_s = sprite(4, 1.0)
        self.spr_b = sprite(10, 2.6)
        self.sky = sky
        self.mountains = []
        for base, amp, col, sharp in [(1150, 170, (22, 32, 60), True), (1270, 120, (14, 22, 42), True),
                                      (1370, 60, (8, 12, 26), False)]:
            r = ridge(rng, base, amp, sharp=sharp)
            if not self.mountains:
                r0 = r
            self.mountains.append((ridge_mask(r), col))
        # neve sulle cime della catena più lontana
        snow = np.clip((1075 - YY) / 25, 0, 1) * ridge_mask(r0)
        self.snow = snow
        trees = [(x, HZ + rng.uniform(-6, 6), rng.uniform(90, 230)) for x in
                 np.concatenate([rng.uniform(-20, 300, 14), rng.uniform(800, W + 20, 12)])]
        self.trees = supersampled_mask(lambda d, s: [pine(d, x, b, h, h * 0.42, s) for x, b, h in trees])
        self.dith = dither(2)
        x = np.arange(W, dtype=np.float32)
        self.x = x

    def frame(self, ph):
        img = self.sky.copy()
        HZ = self.hz
        for (sx, sy, b, k, o) in self.stars:
            tw = 0.55 + 0.45 * math.sin(TAU * (k * ph + o))
            add_sprite(img, sx, sy, self.spr_s if b < 0.8 else self.spr_b, (220, 230, 255), b * tw * (1 if b < 0.8 else 0.5))
        # aurora (calcolata su una fascia di righe)
        y0, y1 = 0, 1250
        yy = np.arange(y0, y1, dtype=np.float32)[:, None]
        x = self.x[None, :]
        yc = (720 + 130 * np.sin(x * 0.0042 + TAU * ph) + 60 * np.sin(x * 0.011 - TAU * 2 * ph)
              + 25 * np.sin(x * 0.03 + TAU * 3 * ph))
        dy = yy - yc
        below = np.exp(-np.clip(dy, 0, None) ** 2 / (2 * 22 ** 2))
        above = np.exp(-np.clip(-dy, 0, None) / 260)
        prof = np.where(dy > 0, below, above)
        rays = 0.55 + 0.45 * np.sin(x * 0.09 + 4 * np.sin(x * 0.006 - TAU * ph) + TAU * 2 * ph)
        rays *= 0.7 + 0.3 * np.sin(x * 0.023 - TAU * ph)
        inten = prof * rays * (0.75 + 0.25 * np.sin(x * 0.002 + TAU * ph))
        tcol = np.clip(-dy / 420, 0, 1)[..., None]
        green = np.array([60, 255, 150], np.float32)
        purple = np.array([170, 70, 220], np.float32)
        col = green * (1 - tcol) + purple * tcol
        img[y0:y1] += inten[..., None] * col * 0.85
        # bagliore diffuso
        img[y0:y1] += (np.exp(-((yy - 900) / 380) ** 2) * 18)[..., None] * np.array([0.3, 1, 0.6], np.float32)
        # stella cadente (una volta per loop)
        t = (ph - 0.35) / 0.06
        if 0 <= t <= 1:
            for i in range(40):
                q = t - i * 0.012
                if q < 0:
                    break
                px, py = 820 - 520 * q, 180 + 230 * q
                fade = (1 - i / 40) * math.sin(math.pi * min(t, 1))
                add_sprite(img, px, py, self.spr_s, (255, 255, 240), 1.6 * fade)
        # montagne
        for i, (m, c) in enumerate(self.mountains):
            blend(img, m, c)
            if i == 0:
                blend(img, self.snow, (150, 175, 210), 0.75)
        blend(img, self.trees, (3, 6, 12))
        reflect(img, HZ, ph, amp=4, waves=3, dark=0.6, tint=(4, 10, 22))
        return to_u8(img, self.dith)


class Neve:
    """Bosco innevato al crepuscolo con baita illuminata e neve che cade."""

    name = "03_bosco_innevato"

    def __init__(self):
        rng = np.random.default_rng(33)
        self.sky = vgrad([(0, (28, 34, 78)), (0.4, (80, 90, 150)), (0.62, (190, 160, 190)), (1, (230, 220, 235))])
        img = self.sky
        moon = (760, 420)
        add_sprite(img, *moon, sprite(260, 90), (200, 200, 255), 0.35)
        blend(img, np.clip(62.5 - np.hypot(XX - moon[0], YY - moon[1]), 0, 1), (245, 242, 230))
        layers = [(1120, (120, 120, 170), 70, 140, 1), (1260, (80, 82, 130), 100, 200, 2),
                  (1420, (48, 52, 92), 140, 270, 3)]
        for base, col, hmin, hmax, sd in layers:
            ground = ridge(np.random.default_rng(sd), base, 25, f0=0.003, octaves=3)
            blend(img, ridge_mask(ground), col)
            xs = np.sort(rng.uniform(-40, W + 40, int(W / (hmin * 0.32))))
            m = supersampled_mask(lambda d, s, xs=xs, ground=ground, hmin=hmin, hmax=hmax: [
                pine(d, x, ground[int(np.clip(x, 0, W - 1))] + 8, h, h * 0.45, s)
                for x in xs for h in [rng.uniform(hmin, hmax)]])
            blend(img, m, col)
            # nebbia tra gli strati
            fog = np.exp(-((YY - base - 20) / 90) ** 2)
            blend(img, fog, (210, 200, 225), 0.25)
        # terreno innevato in primo piano
        g = ridge(np.random.default_rng(9), 1640, 35, f0=0.002, octaves=3)
        gm = ridge_mask(g)
        snowcol = vgrad([(0, (200, 205, 235)), (0.85, (200, 205, 235)), (1, (235, 238, 250))])
        img[:] = img * (1 - gm[..., None]) + snowcol * gm[..., None]
        # baita
        self.cab = cab = (300, int(g[300]) + 8)
        cabin = supersampled_mask(lambda d, s: [
            d.rectangle([(cab[0] - 110) * s, (cab[1] - 130) * s, (cab[0] + 110) * s, cab[1] * s], fill=255),
            d.polygon([((cab[0] - 140) * s, (cab[1] - 125) * s), (cab[0] * s, (cab[1] - 235) * s),
                       ((cab[0] + 140) * s, (cab[1] - 125) * s)], fill=255),
            d.rectangle([(cab[0] + 50) * s, (cab[1] - 250) * s, (cab[0] + 80) * s, (cab[1] - 180) * s], fill=255)])
        blend(img, cabin, (38, 26, 34))
        roof = supersampled_mask(lambda d, s: d.polygon(
            [((cab[0] - 148) * s, (cab[1] - 118) * s), (cab[0] * s, (cab[1] - 242) * s),
             ((cab[0] + 148) * s, (cab[1] - 118) * s), (cab[0] * s, (cab[1] - 215) * s)], fill=255))
        blend(img, roof, (235, 238, 250))
        self.windows = [(cab[0] - 55, cab[1] - 75), (cab[0] + 55, cab[1] - 75)]
        self.win_mask = supersampled_mask(lambda d, s: [
            d.rectangle([(x - 26) * s, (y - 26) * s, (x + 26) * s, (y + 26) * s], fill=255) for x, y in self.windows])
        # alberi in primo piano a destra
        fx = [(880, 640), (1010, 520), (760, 380)]
        fm = supersampled_mask(lambda d, s: [pine(d, x, g[min(x, W - 1)] + 30, h, h * 0.5, s) for x, h in fx])
        blend(img, fm, (20, 24, 48))
        self.base = img
        self.glow = sprite(260, 90)
        # fiocchi: 3 profondità, velocità multiple intere del loop
        self.flakes = []
        for count, size, k, alpha in [(260, 1.2, 1, 0.55), (150, 2.4, 2, 0.75), (55, 4.5, 3, 0.9)]:
            spr = sprite(int(size * 3) + 1, size)
            for _ in range(count):
                self.flakes.append((rng.uniform(0, W), rng.uniform(0, 1), k, rng.integers(1, 3),
                                    rng.uniform(10, 40) * size / 2, rng.uniform(0, 1), spr, alpha))
        self.dith = dither(3)

    def frame(self, ph):
        img = self.base.copy()
        fl = 0.85 + 0.08 * math.sin(TAU * 7 * ph) + 0.05 * math.sin(TAU * 13 * ph + 1) + 0.03 * math.sin(TAU * 29 * ph)
        blend(img, self.win_mask, (255, 190 * fl, 90 * fl))
        for (x, y) in self.windows:
            add_sprite(img, x, y, self.glow, (255, 150, 60), 0.35 * fl)
        span = H + 60
        for (x0, y0, k, m, amp, o, spr, a) in self.flakes:
            y = ((y0 + k * ph) % 1) * span - 30
            x = (x0 + amp * math.sin(TAU * (m * ph + o)) + 40 * k * math.sin(TAU * ph)) % W
            add_sprite(img, x, y, spr, (255, 255, 255), a, mode="over")
        return to_u8(img, self.dith)


class Lucciole:
    """Sera d'estate sul lago: luna, colline, canne e lucciole che danzano."""

    name = "04_lucciole_sul_lago"

    def __init__(self):
        rng = np.random.default_rng(44)
        self.hz = HZ = 1250
        img = vgrad([(0, (14, 22, 58)), (0.35, (40, 58, 110)), (0.55, (150, 110, 150)),
                     (HZ / H, (245, 170, 140)), (1, (245, 170, 140))])
        moon = (300, 520)
        add_sprite(img, *moon, sprite(300, 100), (255, 220, 200), 0.25)
        disc = np.clip(48.5 - np.hypot(XX - moon[0], YY - moon[1]), 0, 1)
        cut = np.clip(48.5 - np.hypot(XX - moon[0] - 22, YY - moon[1] + 10), 0, 1)
        blend(img, disc * (1 - cut), (255, 240, 215))
        for base, amp, col in [(1080, 90, (70, 60, 110)), (1170, 70, (45, 40, 82)), (1240, 30, (28, 26, 55))]:
            blend(img, ridge_mask(ridge(rng, base, amp, f0=0.0018, octaves=4)), col)
        self.top = img
        self.reeds = [(x, rng.uniform(250, 560), rng.uniform(-0.2, 0.2), rng.uniform(0, 1))
                      for x in np.concatenate([rng.uniform(-10, 260, 22), rng.uniform(820, W + 10, 18)])]
        self.flies = [(rng.uniform(60, W - 60), rng.uniform(900, 1820), rng.uniform(30, 110), rng.uniform(20, 80),
                       rng.integers(1, 3), rng.integers(1, 3), rng.uniform(0, 1), rng.uniform(0, 1),
                       rng.integers(2, 5), rng.uniform(0, 1)) for _ in range(55)]
        self.spr_c = sprite(5, 1.6)
        self.spr_g = sprite(40, 13)
        self.dith = dither(4)

    def frame(self, ph):
        img = self.top.copy()
        HZ = self.hz
        reflect(img, HZ, ph, amp=5, waves=2, dark=0.75, tint=(10, 12, 30))
        # canne che oscillano
        rm = Image.new("L", (W * 2, H * 2), 0)
        rd = ImageDraw.Draw(rm)
        for (x, h, lean, o) in self.reeds:
            sway = lean + 0.06 * math.sin(TAU * (ph + o)) + 0.03 * math.sin(TAU * (2 * ph + o * 2))
            base = H + 10
            pts = []
            for i in range(9):
                t = i / 8
                pts.append(((x + math.sin(sway) * h * t * t) * 2, (base - h * t) * 2))
            rd.line(pts, fill=255, width=6, joint="curve")
            tx, ty = pts[-1][0] / 2, pts[-1][1] / 2
            rd.ellipse([(tx - 7) * 2, (ty - 4) * 2, (tx + 7) * 2, (ty + 48) * 2], fill=255)
        mask = np.asarray(rm.resize((W, H), Image.LANCZOS), np.float32) / 255
        blend(img, mask, (8, 8, 18))
        # lucciole
        for (x0, y0, ax, ay, mx, my, ox, oy, kb, ob) in self.flies:
            x = x0 + ax * math.sin(TAU * (mx * ph + ox))
            y = y0 + ay * math.sin(TAU * (my * ph + oy))
            b = max(0.0, math.sin(TAU * (kb * ph + ob))) ** 3
            if b < 0.01:
                continue
            add_sprite(img, x, y, self.spr_g, (170, 220, 60), 0.55 * b)
            add_sprite(img, x, y, self.spr_c, (255, 255, 190), 1.2 * b)
        return to_u8(img, self.dith)


SCENES = {c.name: c for c in (Tramonto, Aurora, Neve, Lucciole)}


def render(cls):
    sc = cls()
    path = os.path.join(OUT, sc.name + ".mp4")
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
           "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "slow", "-crf", "19",
           "-pix_fmt", "yuv420p", "-movflags", "+faststart", path]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(N):
        fr = sc.frame(i / N)
        if i == 0:
            Image.fromarray(fr).save(os.path.join(OUT, sc.name + ".png"))
        p.stdin.write(fr.tobytes())
    p.stdin.close()
    p.wait()
    print("ok", path)


if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] == "--anteprima":
        sc = SCENES[args[1]]()
        dest = args[2] if len(args) > 2 else OUT
        for q in (0.0, 0.37):
            Image.fromarray(sc.frame(q)).resize((W // 2, H // 2)).save(os.path.join(dest, f"{sc.name}_{q}.png"))
    else:
        for name in (args or SCENES):
            render(SCENES[name])
