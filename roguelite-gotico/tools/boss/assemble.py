# Mette i fotogrammi ridipinti su tele uguali con i piedi allo stesso punto e li rinomina per il gioco
import numpy as np, json, os, sys, shutil
from PIL import Image
SRC = '/tmp/boss2/paint'; OUT = sys.argv[1]
FW, FH, PX, PY = 288, 208, 144, 196
boxes = json.load(open(f'{SRC}/boxes.json'))
PLAN = {
  'run':    [('walk', i) for i in range(8)],
  'throw':  [('throw', i) for i in range(8)],
  'punch':  [('punch', i) for i in range(8)],
  'dash':   [('heavy', i) for i in range(3)],
  'blast':  [('heavy', i) for i in range(3, 8)],
  'summon': [('summon', 0), ('summon', 1), ('summon', 5)],
  'burst':  [('burst', i) for i in range(8)],
}
# centro del corpo uguale per tutta un'animazione (prende quello del primo fotogramma in piedi)
def place(name, i):
    im = Image.open(f'{SRC}/{name}_{i}.png')
    a = np.asarray(im)[..., 3] > 0
    bx0, by0, bx1, by1 = boxes[f'{name}_{i}']
    cx = (bx0 + bx1) // 2
    bot = by1 + 1   # piedi (riga del corpo più bassa)
    ys = np.where(a.any(1))[0]
    canvas = Image.new('RGBA', (FW, FH), (0, 0, 0, 0))
    canvas.paste(im, (PX - cx, PY - bot), im)
    return canvas
if os.path.isdir(OUT):
    for f in os.listdir(OUT):
        if f.endswith('.png') and f != 'knife.png': os.remove(os.path.join(OUT, f))
os.makedirs(OUT, exist_ok=True)
for anim, lst in PLAN.items():
    for k, (n, i) in enumerate(lst):
        place(n, i).save(f'{OUT}/{anim}_{k}.png')
# fermo: posa di guardia con il respiro (busto giù di 1 px, poi di 2)
base = np.asarray(place('burst', 7)).copy()
a = base[..., 3] > 0
ys = np.where(a.any(1))[0]; top, bot = ys.min(), ys.max()
waist = top + int((bot - top) * 0.55)
def breathe(d):
    f = base.copy()
    if d:
        f[top:waist + 1] = 0
        f[top + d:waist + 1] = base[top:waist + 1 - d]
    return f
for k, d in enumerate([0, 1, 2, 1]):
    Image.fromarray(breathe(d)).save(f'{OUT}/idle_{k}.png')
print(sorted(os.listdir(OUT)))
