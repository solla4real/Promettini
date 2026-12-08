"""Turns the AI-made reference sheets of a character (JPG, 4 poses per image on a
dark grid) into real pixel art: background/grid/shadow removed, rebuilt on a true
pixel grid, one shared palette, frames aligned on the feet.

Usage: python3 sprites/tools/clean_reference.py OUT_DIR NAME anim=path.jpg [anim=path.jpg ...]
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

SCALE = 4.4          # screen pixels per art pixel in the references
CELL = 128           # output frame size
ANCHOR = (56, 116)   # where the feet land inside the frame (x = body centre)
BG = np.array([29, 33, 45]); GRID = np.array([52, 56, 68]); SHADOW = np.array([19, 21, 34])
COLS = [(0, 345), (345, 675), (675, 1000), (1000, 1344)]
COLS_BY_ANIM = {'attack': [(0, 345), (345, 678), (678, 1030), (1030, 1344)]}
ROWS = (135, 592)    # keeps the title and the frame labels out
N_COLORS = 40


def mask_of(rgb):
    h, w, _ = rgb.shape
    d_bg = np.linalg.norm(rgb - BG, axis=2)
    d_gr = np.linalg.norm(rgb - GRID, axis=2)
    d_sh = np.linalg.norm(rgb - SHADOW, axis=2)
    yy, xx = np.mgrid[0:h, 0:w]
    yy = yy + ROWS[0]
    on_grid = np.isin(xx % 42, (40, 41, 42 % 42, 1)) | np.isin(yy % 42, (40, 41, 0, 1))
    blue = rgb[..., 2] - rgb[..., 0]          # the backdrop is bluish, the trousers are not
    cand = ((d_bg < 15) & (blue >= 11)) | (on_grid & (d_gr < 22) & (blue >= 11)) | ((d_sh < 13) & (blue >= 10))
    # background = backdrop-coloured areas reachable from the border, plus big enclosed pockets
    lab, n = ndimage.label(cand)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    sizes = ndimage.sum(cand, lab, range(1, n + 1))
    bg_ids = [k + 1 for k in range(n) if (k + 1) in border or sizes[k] > 150]
    fg = ~np.isin(lab, bg_ids)
    lab, n = ndimage.label(fg)
    sizes = ndimage.sum(fg, lab, range(1, n + 1))
    keep = np.isin(lab, np.where(sizes >= 40)[0] + 1)
    return keep


def pixelate(rgb, m):
    h, w = m.shape
    H, W = int(h / SCALE), int(w / SCALE)
    out = np.zeros((H, W, 4), np.uint8)
    for j in range(H):
        for i in range(W):
            y0, y1 = int(j * SCALE), int((j + 1) * SCALE)
            x0, x1 = int(i * SCALE), int((i + 1) * SCALE)
            mb = m[y0:y1, x0:x1]
            if mb.mean() >= 0.5:
                # centre of the block, where the JPEG and the AI blur hurt least
                cy0, cy1 = y0 + 1, max(y0 + 2, y1 - 1)
                cx0, cx1 = x0 + 1, max(x0 + 2, x1 - 1)
                blk = rgb[cy0:cy1, cx0:cx1].reshape(-1, 3)
                blk = blk[m[cy0:cy1, cx0:cx1].reshape(-1)] if m[cy0:cy1, cx0:cx1].any() else blk
                out[j, i, :3] = np.median(blk, axis=0)
                out[j, i, 3] = 255
    return out


def drop_halo(rgb, fm):
    """The references paint glows as murky brown blocks around the effects.
    Keep the character (everything enclosed by its dark outline), the bright
    sparks and the grey dust; drop the dim warm haze."""
    mx = rgb.max(2); warm = rgb[..., 0] - rgb[..., 2]
    dark = fm & (mx < 42)
    body = ndimage.binary_fill_holes(ndimage.binary_closing(dark, iterations=3)) & fm
    cool = rgb[..., 2] - rgb[..., 0]
    haze = fm & ~body & (((mx < 150) & (warm > 12)) | ((mx < 95) & (cool < 25)))
    keep = fm & ~haze
    lab, n = ndimage.label(keep)
    sizes = ndimage.sum(keep, lab, range(1, n + 1))
    return np.isin(lab, np.where(sizes >= 12)[0] + 1)


def main():
    out_dir, name = sys.argv[1], sys.argv[2]
    anims = [a.split('=', 1) for a in sys.argv[3:]]
    raw = {}
    for anim, path in anims:
        rgb = np.asarray(Image.open(path).convert('RGB')).astype(float)[ROWS[0]:ROWS[1]]
        m = mask_of(rgb)
        frames = []
        for x0, x1 in COLS_BY_ANIM.get(anim, COLS):
            fm = np.zeros_like(m)
            fm[:, x0:x1] = m[:, x0:x1]
            fm = drop_halo(rgb, fm)
            lab, n = ndimage.label(fm)
            sizes = ndimage.sum(fm, lab, range(1, n + 1))
            big = int(np.argmax(sizes)) + 1 if n else 0
            # drop pieces of the previous pose that spill over the left edge
            # (the poses face right, so their own effects may touch the right edge)
            edge = set(np.unique(lab[:, x0])) - {0, big}
            fm = np.isin(lab, [k + 1 for k in range(n) if sizes[k] >= 40 and (k + 1) not in edge])
            frames.append(pixelate(rgb, fm))
        raw[anim] = frames

    # one palette for every frame
    allpx = np.concatenate([f[f[..., 3] > 0][:, :3] for fr in raw.values() for f in fr])
    strip = Image.fromarray(allpx.reshape(1, -1, 3).astype(np.uint8))
    pal_img = strip.quantize(N_COLORS, method=Image.Quantize.MEDIANCUT)

    os.makedirs(out_dir, exist_ok=True)
    meta = {'image': f'{name}_spritesheet.png', 'frameWidth': CELL, 'frameHeight': CELL,
            'anchor': {'x': ANCHOR[0], 'y': ANCHOR[1]}, 'animations': {}}
    cols = max(len(v) for v in raw.values())
    sheet = Image.new('RGBA', (cols * CELL, len(raw) * CELL), (0, 0, 0, 0))
    for r, (anim, frames) in enumerate(raw.items()):
        for c, f in enumerate(frames):
            rgb = Image.fromarray(f[..., :3]).quantize(palette=pal_img, dither=Image.Dither.NONE).convert('RGB')
            img = Image.fromarray(np.dstack([np.asarray(rgb), f[..., 3]]).astype(np.uint8), 'RGBA')
            a = f[..., 3] > 0
            ys, xs = np.where(a)
            bottom = ys.max()
            # horizontal anchor: centre of the torso band (between 35% and 60% of the height)
            top = ys.min(); hgt = bottom - top
            band = a[int(top + hgt * 0.35):int(top + hgt * 0.6)]
            bx = np.where(band.any(0))[0]
            cx = (bx.min() + bx.max()) / 2 if anim != 'defeat' else (xs.min() + xs.max()) / 2
            frame = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
            frame.alpha_composite(img, (int(round(ANCHOR[0] - cx)), ANCHOR[1] - bottom)) if \
                ANCHOR[0] - cx >= 0 and ANCHOR[1] - bottom >= 0 else \
                frame.paste(img, (int(round(ANCHOR[0] - cx)), ANCHOR[1] - bottom), img)
            sheet.paste(frame, (c * CELL, r * CELL))
        meta['animations'][anim] = {'row': r, 'frames': len(frames)}
    sheet.save(os.path.join(out_dir, f'{name}_spritesheet.png'))
    with open(os.path.join(out_dir, f'{name}_spritesheet.json'), 'w') as fh:
        json.dump(meta, fh, indent=2)
    print('ok', sheet.size, {k: [f.shape[:2] for f in v] for k, v in raw.items()})


if __name__ == '__main__':
    main()
