# Ritaglia ogni fotogramma (RGBA nativo) dal foglio: righe e colonne fisse, frecce e scritte escluse
import numpy as np, json, os
from PIL import Image
src = np.asarray(Image.open('/tmp/boss2/sheet.jpg').convert('RGB'))
lab = np.load('/tmp/boss2/lab.npy')
comps = json.load(open('/tmp/boss2/comps.json'))
ROWS = [(85, 174), (195, 285), (305, 394), (405, 508), (525, 615), (635, 721)]
NAMES = ['walk', 'throw', 'punch', 'heavy', 'summon', 'burst']
COLS = [218, 347, 477, 606, 735, 865, 995, 1128]
ARROWS = [284, 414, 544, 673, 802, 933, 1062]
os.makedirs('/tmp/boss2/raw', exist_ok=True)
for r, (y0, y1) in enumerate(ROWS):
    for f, cx in enumerate(COLS):
        ids = []
        for c in comps:
            n, bx0, by0, bx1, by1, size, mx, my = c
            if not (y0 <= my < y1): continue
            if abs(mx - cx) > 64: continue
            ids.append(n)
        for c in comps:  # niente frecce
            n, bx0, by0, bx1, by1, size, mx, my = c
            if n in ids and any(abs(mx - a) < 12 for a in ARROWS) and bx1 - bx0 <= 24 and by1 - by0 <= 16: ids.remove(n)
        m = np.isin(lab, ids)
        m[:y0 - 12] = False; m[y1:] = False
        ys, xs = np.where(m)
        if not len(ys): continue
        X0, X1, Y0, Y1 = xs.min(), xs.max(), ys.min(), ys.max()
        rgba = np.zeros((Y1 - Y0 + 1, X1 - X0 + 1, 4), np.uint8)
        rgba[..., :3] = src[Y0:Y1 + 1, X0:X1 + 1]; rgba[..., 3] = m[Y0:Y1 + 1, X0:X1 + 1] * 255
        Image.fromarray(rgba).save(f'/tmp/boss2/raw/{NAMES[r]}_{f}.png')
print('ok')
