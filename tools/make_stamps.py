"""Draws the starter stamp emblems and prints them as rows for content/stations/*.json.
Emblems are plain text art ('#' is ink), so new ones can simply be typed by hand."""
import json, sys
import numpy as np
N = 33; C = 16
Y, X = np.mgrid[0:N, 0:N].astype(float)


def blank(): return np.zeros((N, N), bool)
def disc(x, y, r): return (X - x) ** 2 + (Y - y) ** 2 <= r * r
def box(x0, y0, x1, y1): return (X >= x0) & (X <= x1) & (Y >= y0) & (Y <= y1)
def line(x0, y0, x1, y1, w=0.55):
    dx, dy = x1 - x0, y1 - y0; L = dx * dx + dy * dy + 1e-9
    t = np.clip(((X - x0) * dx + (Y - y0) * dy) / L, 0, 1)
    return np.hypot(X - x0 - t * dx, Y - y0 - t * dy) <= w
def ring(r, w=0.55): return np.abs(np.hypot(X - C, Y - C) - r) <= w


def mossgate():                                   # an arch grown over with fern
    a = ring(15.6) | (disc(C, 15, 9) & ~disc(C, 15, 6.4) & (Y <= 15)) | box(7, 15, 9, 25) | box(23, 15, 25, 25) | box(5, 26, 27, 26)
    a |= line(C, 25, C, 14)
    for y in range(15, 25, 3): a |= line(C, y + 1, C - 4 + (y < 17), y - 1) | line(C, y + 1, C + 4 - (y < 17), y - 1)
    for k in range(7): t = np.pi * (1 + k / 6); a |= disc(C + 10.4 * np.cos(t), 15 + 10.4 * np.sin(t), 1.1)
    return a


def saint_alder():                                # a chapel inside a leaf
    leaf = disc(C - 9, C, 17) & disc(C + 9, C, 17)
    a = (leaf & ~(disc(C - 9, C, 15.9) & disc(C + 9, C, 15.9))) | line(C, 29, C, 32)
    a |= (np.abs(X - C) <= (Y - 7) * 0.55) & box(0, 7, N, 13) | box(13, 13, 19, 25)
    a &= ~(box(15, 20, 17, 25) | disc(C, 16, 1.2)); a |= line(C, 3, C, 7) | box(15, 4, 17, 4)
    return a


def resin_mill():                                 # a waterwheel and its race
    a = np.abs(np.hypot(X - C, Y - 14) - 11) <= 0.6; a |= np.abs(np.hypot(X - C, Y - 14) - 8) <= 0.5; a |= disc(C, 14, 2)
    for k in range(8):
        t = k * np.pi / 4 + 0.2; a |= line(C, 14, C + 13.6 * np.cos(t), 14 + 13.6 * np.sin(t))
    a &= Y < 24
    for j, y in enumerate((25, 28, 31)): a |= (np.abs(Y - (y + np.sin(X * 0.9 + j * 2) * 1.0)) <= 0.6) & (np.abs(X - C) < 14 - j * 3)
    return a


def highlonely():                                 # one peak, one star
    peak = np.abs(X - C) * 1.25 <= Y - 11
    a = (peak & (Y <= 27) & ~((np.abs(X - C) * 1.25 <= Y - 13.4) & (Y <= 26)))
    snow = peak & (Y < 18 + 1.8 * np.sin(X * 1.8)); a |= snow
    a |= line(C, 1, C, 9) | line(C - 4, 5, C + 4, 5) | line(C - 2, 3, C + 2, 7) | line(C + 2, 3, C - 2, 7)
    a |= box(2, 29, 30, 29) | box(6, 31, 26, 31)
    for x, y in ((5, 9), (27, 12), (25, 4), (8, 3), (4, 17)): a |= disc(x, y, 0.4)
    return a


out = {f.__name__: ["".join(".#"[int(v)] for v in r) for r in f()] for f in (mossgate, saint_alder, resin_mill, highlonely)}
if "--show" in sys.argv:
    for rows in zip(*out.values()): print("  ".join(r.replace(".", " ") for r in rows))
else: print(json.dumps(out))
