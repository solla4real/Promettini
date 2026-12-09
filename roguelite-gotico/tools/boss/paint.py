# Ridipinge i fotogrammi grezzi: classifica le zone, quantizza su rampe di colore originali,
# ingrandisce 2x con EPX (pixel art nitida), aggiunge rifiniture d'argento e salva i PNG di gioco.
import numpy as np, os, sys, json
from PIL import Image
from collections import deque
RAW = '/tmp/boss2/raw'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/boss2/out'
def hx(s): return tuple(int(s[i:i + 2], 16) for i in (1, 3, 5))
RAMPS = {
  'outline': ['#0b0609'],
  'coat':   ['#2a0710', '#4a0b1a', '#701226', '#981b33', '#c22d44', '#e04f5c'],
  'lining': ['#170409', '#2c0811', '#450d1b', '#5f1526'],
  'pants':  ['#0c0a10', '#17141d', '#24202c', '#35303f', '#4d4759'],
  'boots':  ['#0a080c', '#16121a', '#262030', '#3b3446', '#6b6578'],
  'hair':   ['#5e3d0e', '#94661a', '#c99a2e', '#e9c65a', '#fbe79a', '#fff8d6'],
  'skin':   ['#4a2f37', '#86676d', '#b89a9b', '#dcc5c1', '#f3e6e2'],
  'shirt':  ['#0d0a10', '#1a1520', '#2a2230', '#3b3143'],
  'glow':   ['#4c0510', '#8a0c1c', '#c41a2b', '#f0424a', '#ff8f86', '#ffe2da'],
  'purple': ['#24123a', '#43246c', '#6c3fa8', '#9f74db', '#d8c2fb'],
  'streak': ['#5d6478', '#8d95a8', '#c3c9d6'],
  'steel':  ['#30333d', '#62677a', '#a2a8b8', '#dde1ea', '#ffffff'],
}
SILVER = [hx('#7c8396'), hx('#b9bfcc'), hx('#eef1f6')]

def hsv(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx = a.max(-1); mn = a.min(-1); d = mx - mn + 1e-6
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    s = np.where(mx > 0, (mx - mn) / (mx + 1e-6), 0)
    return h, s, mx

def components(mask):
    H, W = mask.shape; lab = np.zeros((H, W), int); n = 0; out = []
    for y in range(H):
        for x in range(W):
            if mask[y, x] and not lab[y, x]:
                n += 1; lab[y, x] = n; q = deque([(y, x)]); pts = []
                while q:
                    cy, cx = q.popleft(); pts.append((cy, cx))
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not lab[ny, nx]:
                            lab[ny, nx] = n; q.append((ny, nx))
                out.append(np.array(pts))
    return out

def classify(rgba, name, idx):
    a = rgba[..., :3].astype(float) / 255; al = rgba[..., 3] > 0
    h, s, v = hsv(a)
    H, W = al.shape
    yy, xx = np.mgrid[0:H, 0:W]
    lab = np.full((H, W), '', object)
    # corpo: colonne con tanti pixel non luminosi (gli effetti sono chiari)
    body = al & (v < 0.8)
    cols = np.where(body.sum(0) >= max(6, H * 0.18))[0]
    bx0, bx1 = (cols.min(), cols.max()) if len(cols) else (0, W - 1)
    rows = np.where((body[:, bx0:bx1 + 1]).sum(1) >= 3)[0]
    by0, by1 = rows.min(), rows.max()
    t = (yy - by0) / max(1, by1 - by0)
    cx = (bx0 + bx1) / 2
    inbody = (xx >= bx0 - 2) & (xx <= bx1 + 2) & (yy >= by0 - 2)
    yellow = (h >= 24) & (h <= 62) & (s > 0.42) & (v > 0.38)
    purple = (h >= 200) & (h <= 320) & (s > 0.15) & (v > 0.25)
    red = ((h < 14) | (h > 340)) & (s > 0.55) & (v > 0.55)
    bright = (v > 0.86) & (s < 0.5)
    grey = (s < 0.16) & (v > 0.3)
    brown = (h >= 0) & (h < 34) & (s > 0.3) & (v >= 0.2) & (v <= 0.55)
    skin = (h >= 8) & (h <= 34) & (s >= 0.15) & (s <= 0.52) & (v > 0.45) & ~yellow
    dark = v < 0.2
    # capelli: componenti gialle in alto
    hairm = np.zeros_like(al)
    for p in components(yellow & al & (t < 0.24)):
        if p[:, 0].min() <= by0 + (by1 - by0) * 0.12 + 2:
            hairm[p[:, 0], p[:, 1]] = True
    # bagliore: giallo chiaro o bianco fuori dal corpo, o tutto il chiaro nei fotogrammi d'aura
    aura = (name == 'heavy' and idx in (1, 2, 3, 4, 5)) or (name == 'burst' and idx in (4, 5, 6)) or (name == 'punch' and idx in (2, 3, 4, 5))
    glow = ((yellow & (v > 0.75) & (s < 0.7)) | bright) & ~inbody
    if aura: glow |= (bright | (yellow & (v > 0.88) & (s < 0.62))) & ~hairm
    glow |= red & (name == 'burst')
    lab[al] = 'shirt'
    lab[al & brown] = 'lining'
    lab[al & brown & (t > 0.84)] = 'boots'
    lab[al & skin & ~(t > 0.84)] = 'skin'
    coat = al & yellow & ~hairm
    pants = coat & (t > 0.6) & (np.abs(xx - cx) < (by1 - by0) * 0.2)
    lab[coat] = 'coat'
    lab[pants] = 'pants'
    legs = al & (t > 0.58) & (np.abs(xx - cx) < (by1 - by0) * 0.2) & ((lab == 'coat') | (lab == 'lining') | (lab == 'shirt'))
    lab[legs] = 'pants'
    lab[al & (t > 0.84) & ((lab == 'pants') | (lab == 'lining') | (lab == 'shirt') | (lab == 'coat'))] = 'boots'
    lab[al & hairm] = 'hair'
    lab[al & purple] = 'purple'
    lab[al & (s < 0.2) & (v > 0.16) & ~inbody] = 'steel'
    lab[al & glow] = 'glow'
    lab[al & dark & (lab != 'glow') & (lab != 'purple')] = 'outline'
    if name == 'throw':
        lab[al & (s < 0.24) & (v > 0.24) & (v < 0.62) & ~hairm] = 'streak'
    # scie scure dei coltelli lontano dal corpo: via (restano le lame chiare)
    far = (xx > bx1 + 6) | (xx < bx0 - 6)
    if name == 'throw':
        for p in components(al & far):
            if (v[p[:, 0], p[:, 1]] < 0.35).mean() > 0.5: lab[p[:, 0], p[:, 1]] = ''
    # pulizia: ogni pixel prende l'etichetta più comune fra i vicini (il contorno resta)
    keys = list(RAMPS)
    L = np.zeros((H, W), int) - 1
    for i, k in enumerate(keys): L[lab == k] = i
    P = np.pad(L, 1, constant_values=-1)
    votes = np.zeros((len(keys), H, W), int)
    for dy in (0, 1, 2):
        for dx in (0, 1, 2):
            win = P[dy:dy + H, dx:dx + W]
            for i in range(len(keys)): votes[i] += (win == i)
    best = votes.argmax(0)
    keep = (L == 0) | (L < 0) | (votes.max(0) < 5) | (v < 0.3)
    L2 = np.where(keep, L, best)
    lab2 = np.full((H, W), '', object)
    for i, k in enumerate(keys): lab2[L2 == i] = k
    # luminosità ammorbidita dentro la stessa zona
    vs = v.copy()
    Pv = np.pad(v, 1, mode='edge'); PL = np.pad(L2, 1, constant_values=-9)
    acc = np.zeros_like(v); cnt = np.zeros_like(v)
    for dy in (0, 1, 2):
        for dx in (0, 1, 2):
            w = 2.0 if (dy == 1 and dx == 1) else 1.0
            m = PL[dy:dy + H, dx:dx + W] == L2
            acc += np.where(m, Pv[dy:dy + H, dx:dx + W] * w, 0); cnt += np.where(m, w, 0)
    vs = acc / np.maximum(cnt, 1e-6)
    return lab2, (vs * 0.35 + v * 0.65), (bx0, by0, bx1, by1)

def quantize(rgba, lab, v, qs):
    H, W = lab.shape
    out = np.zeros((H, W, 4), np.uint8)
    for k, ramp in RAMPS.items():
        m = lab == k
        if not m.any(): continue
        cols = np.array([hx(c) for c in ramp])
        if len(cols) == 1: idx = np.zeros(m.sum(), int)
        else: idx = np.searchsorted(qs[k], v[m])
        out[m, :3] = cols[np.clip(idx, 0, len(cols) - 1)]
        out[m, 3] = 255
    return out

def epx(img):
    H, W = img.shape[:2]
    P = np.pad(img, ((1, 1), (1, 1), (0, 0)), mode='edge')
    key = lambda a: a[..., 0].astype(np.int64) << 24 | a[..., 1].astype(np.int64) << 16 | a[..., 2].astype(np.int64) << 8 | a[..., 3]
    K = key(P)
    Pc, A, B, C, D = K[1:-1, 1:-1], K[:-2, 1:-1], K[1:-1, 2:], K[1:-1, :-2], K[2:, 1:-1]
    src = P[1:-1, 1:-1]; pa, pb, pc, pd = P[:-2, 1:-1], P[1:-1, 2:], P[1:-1, :-2], P[2:, 1:-1]
    out = np.zeros((H * 2, W * 2, 4), np.uint8)
    o1 = np.where(((C == A) & (C != D) & (A != B))[..., None], pa, src)
    o2 = np.where(((A == B) & (A != C) & (B != D))[..., None], pb, src)
    o3 = np.where(((D == C) & (D != B) & (C != A))[..., None], pc, src)
    o4 = np.where(((B == D) & (B != A) & (D != C))[..., None], pd, src)
    out[0::2, 0::2] = o1; out[0::2, 1::2] = o2; out[1::2, 0::2] = o3; out[1::2, 1::2] = o4
    return out

def epx_lab(lab):
    # stesse regole sulle etichette, per sapere dove cadono le rifiniture
    ids = {k: i + 1 for i, k in enumerate(RAMPS)}; ids[''] = 0
    L = np.vectorize(lambda k: ids[k])(lab).astype(np.uint8)
    img = np.stack([L, L, L, L], -1)
    out = epx(img)[..., 0]
    inv = {i: k for k, i in ids.items()}
    return out, inv

frames = sorted(f[:-4] for f in os.listdir(RAW))
data = {}
allv = {k: [] for k in RAMPS}
for f in frames:
    rgba = np.asarray(Image.open(f'{RAW}/{f}.png'))
    name, idx = f.rsplit('_', 1)
    lab, v, box = classify(rgba, name, int(idx))
    data[f] = (rgba, lab, v, box)
    for k in RAMPS: allv[k].extend(v[lab == k].tolist())
qs = {}
for k, ramp in RAMPS.items():
    n = len(ramp)
    vals = np.array(allv[k]) if allv[k] else np.array([0.5])
    qs[k] = np.quantile(vals, [(i + 1) / n for i in range(n - 1)])
os.makedirs(OUT, exist_ok=True)
info = {}
for f, (rgba, lab, v, box) in data.items():
    q = quantize(rgba, lab, v, qs)
    big = epx(q)
    L, inv = epx_lab(lab)
    coat = L == list(RAMPS).index('coat') + 1
    shirt = L == list(RAMPS).index('shirt') + 1
    skin = L == list(RAMPS).index('skin') + 1
    # rifinitura d'argento: bordo del cappotto verso la camicia (davanti aperto) e i polsini verso le mani
    def touches(a, b):
        n = np.zeros_like(a)
        n[1:] |= b[:-1]; n[:-1] |= b[1:]; n[:, 1:] |= b[:, :-1]; n[:, :-1] |= b[:, 1:]
        return a & n
    # solo la camicia del busto (la zona più grande), non i puntini d'ombra
    torso = np.zeros_like(shirt)
    cs = components(shirt)
    if cs:
        p = max(cs, key=len); torso[p[:, 0], p[:, 1]] = True
    trim = touches(coat, torso)
    yy = np.mgrid[0:big.shape[0], 0:big.shape[1]][0]
    # occhi rossi: i pixel scuri dentro il viso (metà alta)
    sk = components(skin)
    face = [p for p in sk if p[:, 0].mean() < big.shape[0] * 0.3 and len(p) > 25]
    if face:
        p = max(face, key=len)
        y0, y1, x0, x1 = p[:, 0].min(), p[:, 0].max(), p[:, 1].min(), p[:, 1].max()
        oid = list(RAMPS).index('outline') + 1
        ey1 = y0 + int((y1 - y0) * 0.55)
        sub = L[y0:ey1 + 1, x0:x1 + 1] == oid
        # solo i puntini scuri circondati dal viso (non il contorno esterno)
        for (yy0, xx0) in zip(*np.where(sub)):
            gy, gx = y0 + yy0, x0 + xx0
            win = L[max(0, gy - 2):gy + 3, max(0, gx - 2):gx + 3]
            if (win == list(RAMPS).index('skin') + 1).sum() >= 9:
                big[gy, gx, :3] = hx('#ff2a3c') if (gy + gx) % 2 else hx('#b0101e')
    big[trim, :3] = np.where((yy[trim] % 6 < 1)[:, None], SILVER[2], SILVER[1])
    if f.startswith('throw'):
        # scie del lancio: da nastri neri a strisciate d'acciaio semitrasparenti
        bx1 = box[2] * 2
        X = np.mgrid[0:big.shape[0], 0:big.shape[1]][1]
        oid = list(RAMPS).index('outline') + 1
        m = L == list(RAMPS).index('streak') + 1
        big[m, 3] = 110
    Image.fromarray(big).save(f'{OUT}/{f}.png')
    info[f] = [int(x) * 2 for x in box]
json.dump(info, open(f'{OUT}/boxes.json', 'w'))
print(len(frames), 'fotogrammi')
