# Componenti connesse del primo piano, assegnate a riga e fotogramma
import numpy as np, json
from collections import deque
bg = np.load('/tmp/boss2/bg.npy')
H, W = bg.shape
fg = ~bg
fg[:80] = False  # titolo
lab = np.zeros((H, W), np.int32)
comps = []
n = 0
for y in range(H):
    for x in range(W):
        if fg[y, x] and not lab[y, x]:
            n += 1; lab[y, x] = n; q = deque([(y, x)]); pts = []
            while q:
                cy, cx = q.popleft(); pts.append((cy, cx))
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < H and 0 <= nx < W and fg[ny, nx] and not lab[ny, nx]:
                            lab[ny, nx] = n; q.append((ny, nx))
            p = np.array(pts)
            comps.append([n, int(p[:, 1].min()), int(p[:, 0].min()), int(p[:, 1].max()), int(p[:, 0].max()), len(pts), float(p[:, 1].mean()), float(p[:, 0].mean())])
np.save('/tmp/boss2/lab.npy', lab)
json.dump(comps, open('/tmp/boss2/comps.json', 'w'))
print(n)
big = [c for c in comps if c[5] > 150]
for c in sorted(big, key=lambda c: (round(c[7] / 110), c[6])): print(c[:6], round(c[6]), round(c[7]))
