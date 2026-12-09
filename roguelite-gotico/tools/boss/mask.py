# Maschera: sfondo blu notte con griglia -> trasparente (riempimento dai bordi tra pixel "di sfondo")
import numpy as np
from PIL import Image
from collections import deque
im = np.asarray(Image.open('/tmp/boss2/sheet.jpg').convert('RGB')).astype(np.int16)
H, W, _ = im.shape
r, g, b = im[..., 0], im[..., 1], im[..., 2]
bglike = (b - r >= 6) & (im.max(-1) <= 105) & (b >= g - 4)
bg = np.zeros((H, W), bool)
q = deque()
for y in range(H):
    for x in range(W):
        if (y in (0, H - 1) or x in (0, W - 1)) and bglike[y, x]:
            bg[y, x] = True; q.append((y, x))
while q:
    y, x = q.popleft()
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        ny, nx = y + dy, x + dx
        if 0 <= ny < H and 0 <= nx < W and not bg[ny, nx] and bglike[ny, nx]:
            bg[ny, nx] = True; q.append((ny, nx))
np.save('/tmp/boss2/bg.npy', bg)
out = im.astype(np.uint8).copy(); out[bg] = (255, 0, 255)
Image.fromarray(out).save('/tmp/boss2/masked.png')
print('sfondo', bg.mean())
