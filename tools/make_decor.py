"""Draws the starter decor as text art and writes it into content/decor.json (only the 'art' and 'ink' of each item; the words are kept).
Every item is rows of letters plus an 'ink' table from letter to colour, so new things can be drawn by hand."""
import json, pathlib, sys
import numpy as np

B = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16.0 + 1 / 32


class A:
    def __init__(s, w, h): s.w, s.h = w, h; s.Y, s.X = np.mgrid[0:h, 0:w].astype(float); s.c = np.full((h, w, 3), -1.0)
    def box(s, x, y, w, h): return (s.X >= x) & (s.X < x + w) & (s.Y >= y) & (s.Y < y + h)
    def ell(s, x, y, rx, ry): return ((s.X - x) / rx) ** 2 + ((s.Y - y) / ry) ** 2 <= 1
    def line(s, x0, y0, x1, y1, w=.6): dx, dy = x1 - x0, y1 - y0; t = np.clip(((s.X - x0) * dx + (s.Y - y0) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1); return np.hypot(s.X - x0 - t * dx, s.Y - y0 - t * dy) <= w
    def put(s, m, col, v=.5, flat=False):
        """Five tones of one colour, lit from the upper left."""
        b = np.array([int(col[i:i + 2], 16) for i in (1, 3, 5)], float); v = np.broadcast_to(np.asarray(v, float), s.X.shape)
        k = np.floor(np.clip(v, 0, .999) * 5 + (0 if flat else 1) * (np.tile(B, (s.h // 4 + 1, s.w // 4 + 1))[: s.h, : s.w] - .5) * .55); k = np.clip(k, 0, 4).astype(int)
        mul = np.array([.36, .62, .9, 1.16, 1.42])[k][..., None]; s.c[m] = np.clip(b * mul + np.where(k[..., None] > 2, 8, 0), 0, 255)[m]; return s
    def ball(s, x, y, r): return .62 - ((s.X - x) + (s.Y - y)) / r * .34
    def cyl(s, x, r): return .66 - (s.X - x) / r * .42
    def rows(s):
        q = np.where(s.c < 0, -1, np.round(s.c / 6) * 6).astype(int); ink, out = {}, []; abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+*#@$%&!?=-/:;<>()[]{}~^_|"
        for r in q:
            t = ""
            for p in r:
                if p[0] < 0: t += "."; continue
                h = "#%02x%02x%02x" % tuple(np.clip(p, 0, 255)); ink.setdefault(h, abc[len(ink)]); t += ink[h]
            out.append(t)
        return out, {v: k for k, v in ink.items()}


BR, WD, IV, GR, RD = "#b8873a", "#6b3f22", "#d8c9a0", "#3f6b3c", "#8c2f28"


def lantern():
    a = A(18, 32); a.put((np.abs(np.hypot(a.X - 8.5, a.Y - 6) - 5) < .8) & (a.Y < 7), BR, .6); a.put(a.box(5, 7, 8, 3), BR, a.cyl(8.5, 5)); a.put(a.box(3, 10, 12, 2), BR, a.cyl(8.5, 8)); a.put(a.box(4, 12, 10, 14), "#f0b04a", .8 - np.hypot(a.X - 8.5, a.Y - 19) * .05); a.put(a.ell(8.5, 20, 1.8, 3.6), "#fff0b8", .8, True); a.put(a.box(4, 12, 1, 14) | a.box(13, 12, 1, 14) | a.box(4, 18, 10, 1), BR, .4); a.put(a.box(3, 26, 12, 2), BR, a.cyl(8.5, 8)); a.put(a.box(2, 28, 14, 4), BR, a.cyl(8.5, 9) - .1); return a
def postcard():
    a = A(30, 21); a.put(a.box(0, 0, 30, 21), IV, .6); a.put(a.box(2, 2, 26, 17), "#37628c", .85 - a.Y * .02); a.put(a.ell(22, 7, 3, 3), "#f3e3b0", .7, True); a.put(a.box(2, 13, 26, 6), "#2a5a6a", .5 + .25 * np.sin(a.X * .9 + a.Y * 2)); a.put(a.box(7, 5, 3, 9) | a.box(6, 4, 5, 1), "#e8ddc8", a.cyl(8, 3)); a.put(a.box(7, 7, 3, 2), RD, .6); a.put((a.Y >= 12) & (a.Y < 15) & (np.abs(a.X - 8) < a.Y - 9), "#4a4034", .5); a.put(a.ell(15, 1, 1.4, 1.4), RD, .75); return a
def geranium():
    a = A(30, 36)
    for x, y, r in ((9, 18, 6), (20, 16, 6.5), (14, 12, 6), (23, 22, 5), (6, 23, 5), (15, 21, 7)): a.put(a.ell(x, y, r, r * .8), GR, a.ball(x, y, r) + .12 * np.sin(a.X * 1.9) * np.sin(a.Y * 1.7))
    for x, y in ((10, 9), (18, 6), (24, 12), (5, 16), (15, 15)): a.put(a.ell(x, y, 3, 2.6), "#cf4a3c", a.ball(x, y, 3) + .1)
    a.put((a.Y >= 25) & (a.Y < 36) & (np.abs(a.X - 14.5) < 8.5 - (a.Y - 25) * .22), "#a85a34", a.cyl(14.5, 10)); a.put(a.box(5, 25, 20, 3), "#a85a34", a.cyl(14.5, 11) + .14); return a
def radio():
    a = A(46, 30); body = a.box(0, 3, 46, 25) & ~((a.X + a.Y < 6) | (a.X - a.Y > 39)); a.put(body, WD, .56 + .12 * np.sin(a.Y * .9 + np.sin(a.X * .2)) - a.Y * .006); a.put(a.box(1, 3, 44, 1) & body, WD, .95)
    a.put(a.ell(12, 16, 9, 9), "#c7a468", .35 + .3 * (a.X % 2 < 1)); a.put((np.abs(np.hypot(a.X - 12, a.Y - 16) - 9) < .7), BR, .7); a.put(a.box(24, 8, 18, 8), "#f3cf7a", .8 - np.abs(a.X - 33) * .02); a.put(a.box(24, 11, 18, 1) & (a.X % 3 < 1), "#4a2a12", .4, True); a.put(a.box(35, 8, 1, 8), RD, .7, True)
    for x in (27, 38): a.put(a.ell(x, 22, 3, 3), BR, a.ball(x, 22, 3))
    a.put(a.box(3, 28, 4, 2) | a.box(39, 28, 4, 2), WD, .15); return a
def globe():
    a = A(28, 34); a.put(a.ell(14, 13, 11, 11), "#274a86", a.ball(14, 13, 11))
    r = np.random.default_rng(3)
    for _ in range(16): x, y = r.uniform(5, 23), r.uniform(4, 22); a.put(a.ell(x, y, .7, .7) & a.ell(14, 13, 10, 10), "#f4e6b0", .8, True)
    a.put(a.line(8, 9, 13, 7, .3) | a.line(13, 7, 18, 11, .3) | a.line(18, 11, 16, 17, .3), "#c9b680", .6, True); a.put((np.abs(np.hypot(a.X - 14, a.Y - 13) - 13) < .8) & (a.X < 15), BR, .75); a.put(a.box(12, 25, 4, 5), BR, a.cyl(14, 3)); a.put(a.box(6, 30, 16, 4), WD, a.cyl(14, 10)); return a
def wallmap():
    a = A(58, 42); e = np.minimum(np.minimum(a.X, 57 - a.X), np.minimum(a.Y, 41 - a.Y)); a.put(e < 4, WD, .75 - e * .12 - (a.X + a.Y) * .003); a.put(e >= 4, IV, .62 + .08 * np.sin(a.X * .5) * np.sin(a.Y * .4)); L = ((a.X - 29) / 20) ** 2 + ((a.Y - 21) / 12) ** 2 + .2 * np.sin(a.X * .5 + 1) * np.cos(a.Y * .6)
    a.put((np.abs(L - .9) < .07), "#5a4030", .4, True); a.put((np.abs(L - 1.15) < .035), "#6f93a0", .6, True); a.put(a.line(18, 27, 24, 21) | a.line(24, 21, 25, 14) | a.line(24, 21, 33, 15), RD, .6, True)
    for x, y in ((31, 12), (35, 14), (39, 12), (27, 11)): a.put(a.line(x - 2, y + 2, x, y - 1, .4) | a.line(x, y - 1, x + 2, y + 2, .4), "#5a4030", .4, True)
    return a
def bell():
    a = A(20, 26); a.put(a.box(8, 0, 4, 10), WD, a.cyl(9.5, 3)); r = 2.5 + np.clip(a.Y - 9, 0, 20) ** 1.25 * .25 + (a.Y > 21) * 1.2; a.put((a.Y >= 9) & (a.Y < 24) & (np.abs(a.X - 9.5) < r), BR, a.cyl(9.5, 9) + (a.Y > 21) * .1); a.put(a.ell(9.5, 24, 2, 2), BR, .3); return a
def bear():
    a = A(34, 25); C = "#9a6a3c"
    for m, x, y, r in ((a.ell(17, 12, 12, 8), 17, 12, 11), (a.ell(5, 8, 5, 5), 5, 8, 5), (a.ell(2, 10, 2.6, 2), 2, 10, 3)): a.put(m, C, a.ball(x, y, r) + .07 * np.sin(a.X * .8 + a.Y * .5))
    for x in (8, 13, 21, 26): a.put(a.box(x - 2, 15, 5, 10), C, a.cyl(x, 3) - .06)
    a.put(a.ell(7, 3.5, 1.7, 1.7), C, .4); a.put(a.ell(4, 7, .6, .6) | a.ell(0.6, 10, .9, .8), "#241208", .3, True); return a
def photo():
    a = A(28, 33); e = np.minimum(np.minimum(a.X, 27 - a.X), np.minimum(a.Y, 32 - a.Y)); a.put(e < 3, BR, .85 - e * .16 - (a.X + a.Y) * .004); a.put(e >= 3, "#a08a66", .78 - a.Y * .012); a.put(a.box(5, 21, 18, 2) | a.box(6, 18, 1, 9) | a.box(21, 18, 1, 9), "#4a3826", .4)
    for x, h in ((11, 0), (17, 1)): a.put(a.ell(x, 19, 3.4, 5) & (a.Y < 23), "#54402c", a.cyl(x, 4)); a.put(a.ell(x, 12, 2.2, 2.6), "#c9b088", .6); a.put(a.box(x - 4, 10, 8, 1) | a.box(x - 2, 7, 5, 3) if h else a.ell(x, 10.6, 2.5, 1.8), "#3c2c1e", .5)
    return a
def rug():
    a = A(124, 14); m = (np.abs(a.X - 61.5) < 50 + a.Y * .85); a.put(m, RD, .5 + .12 * (np.abs((a.X - 61.5) % 14 - 7) + np.abs(a.Y - 7) * 1.1 < 5) * 2); a.put(m & ((a.Y < 2) | (a.Y > 11)), "#c9a04a", .6); a.put(m & (np.abs(np.abs((a.X - 61.5) % 28 - 14) + np.abs(a.Y - 7) * 1.6 - 6) < .9), "#2f4a6a", .7); return a
def owl():
    a = A(26, 38); C = "#8a7358"; a.put(a.box(5, 33, 16, 5), WD, a.cyl(12.5, 10)); a.put(a.ell(12.5, 22, 8.5, 12), C, a.cyl(12.5, 11) + .16 * np.sin(a.Y * 1.5 + np.abs(a.X - 12.5) * .6)); a.put(a.ell(12.5, 24, 4.5, 8), "#d6c6a2", .55 + .2 * np.sin(a.Y * 1.8 + a.X)); a.put(a.ell(12.5, 8.5, 8, 7), C, a.ball(12.5, 8.5, 9)); a.put((np.abs(np.abs(a.X - 12.5) - 6.5) < 1.4) & (a.Y < 5), C, .5)
    for x in (9, 16): a.put(a.ell(x, 8.5, 3.2, 3.2), "#e0d2ae", .6); a.put(a.ell(x, 8.5, 2, 2), "#e8a02c", .75, True); a.put(a.ell(x, 8.5, 1, 1), "#140c06", .2, True)
    a.put((a.Y > 9.5) & (a.Y < 14) & (np.abs(a.X - 12.5) < (14 - a.Y) * .45), "#4a3420", .5); return a
def ship():
    a = A(42, 22); G = a.ell(17, 10, 17, 9); a.put(G, "#8fb4b8", .4 + (a.Y < 5) * .25); a.put(a.box(33, 7, 6, 6), "#8fb4b8", .5); a.put(a.box(38, 7, 4, 6), "#a8743c", .5); a.put(G & (a.Y > 13), "#2c6480", .5 + .2 * np.sin(a.X * 1.1)); a.put((a.Y >= 11) & (a.Y < 14) & (np.abs(a.X - 17) < 9 - (a.Y - 11)), WD, .5)
    for x, h in ((12, 6), (17, 8), (22, 6)): a.put(a.box(x, 11 - h, 1, h), WD, .2); a.put((a.Y >= 11 - h) & (a.Y < 10) & (a.X > x) & (a.X < x + 1 + (a.Y - 11 + h) * .6), "#f0e6cc", .7)
    a.put(a.box(6, 19, 4, 3) | a.box(24, 19, 4, 3), WD, .4); a.put(a.line(5, 5, 14, 2, .5), "#f4ffff", .8, True); return a
def cuckoo():
    a = A(30, 50); roof = (a.Y >= 2) & (a.Y < 12) & (np.abs(a.X - 14.5) < (a.Y - 1) * 1.35); a.put(a.box(4, 10, 22, 22), WD, .6 - (a.X - 4) * .012 + .08 * np.sin(a.Y * 1.1)); a.put(roof, "#4a2c18", .7 - (a.Y % 3) * .12); a.put(a.box(11, 12, 8, 6), "#1a0e08", .2); a.put(a.ell(15, 15, 2, 1.8), "#d8a03c", .7); a.put(a.ell(14.5, 25, 6, 6), IV, .68); a.put(a.line(14.5, 25, 14.5, 21, .4) | a.line(14.5, 25, 17.5, 26, .4), "#1a0e08", .2, True)
    for i in range(12): a.put(a.ell(14.5 + 5 * np.sin(i * .5236), 25 - 5 * np.cos(i * .5236), .5, .5), "#1a0e08", .2, True)
    a.put(a.box(14, 32, 1, 11) | (a.box(8, 32, 1, 14) & (a.Y % 2 < 1)) | (a.box(21, 32, 1, 10) & (a.Y % 2 < 1)), BR, .5); a.put(a.ell(14.5, 44, 2.6, 2.6), BR, a.ball(14.5, 44, 3)); a.put(a.ell(8, 47, 1.8, 3) | a.ell(21, 43, 1.8, 3), "#5a4630", .55); return a
def chair():
    a = A(58, 60); C = "#86342c"; a.put(a.box(9, 2, 40, 40) & ~(((a.X < 13) | (a.X > 44)) & (a.Y < 6)), C, .55 - (a.X - 28) * .008 + (a.Y < 4) * .2)
    for y in (12, 22):
        for x in (19, 29, 39): a.put(a.ell(x, y + (x == 29) * 4, 1.2, 1.2), C, .05)
    a.put(a.box(8, 34, 42, 11), C, .7 - (a.Y - 34) * .035); a.put(a.box(1, 24, 10, 28) & ~((a.Y < 27) & ((a.X < 3) | (a.X > 8))), C, .66 - (a.X - 1) * .03); a.put(a.box(47, 24, 10, 28) & ~((a.Y < 27) & ((a.X < 49) | (a.X > 54))), C, .44 - (a.X - 47) * .03); a.put(a.box(8, 45, 42, 8), C, .34)
    for x in (4, 50): a.put(a.box(x, 52, 4, 8), WD, a.cyl(x + 1.5, 3))
    return a
def fish():
    a = A(30, 28); a.put(a.ell(14.5, 15, 13, 12), "#7fb0bc", .42 + (a.X < 8) * .12); a.put(a.ell(14.5, 15, 12, 11) & (a.Y > 10), "#3f86a0", .55 - (a.Y - 10) * .012); a.put(a.ell(14.5, 24, 9, 2.4), "#c9b27a", .55); a.put(a.box(6, 2, 18, 2), "#b8dbe0", .7); a.put(a.ell(16, 15, 4, 2.4), "#f08a34", a.ball(16, 15, 4) + .1); a.put((a.X >= 20) & (a.X < 24) & (np.abs(a.Y - 15) < (a.X - 18.5) * .6), "#f08a34", .6); a.put(a.ell(13.6, 14.4, .6, .6), "#140c06", .1, True); a.put(a.line(8, 23, 7, 15, .6) | a.line(10, 23, 11, 17, .6), GR, .7); a.put(a.line(5, 9, 4, 14, .6), "#f4ffff", .8, True); return a
def moonlamp():
    a = A(26, 28); m = a.ell(13, 11, 11, 11); r = np.random.default_rng(5); v = .85 - np.hypot(a.X - 11, a.Y - 9) * .022
    a.put(m, "#f2e2b4", v)
    for x, y, q in ((8, 7, 2.6), (16, 13, 3.2), (9, 16, 2), (18, 6, 1.6)): a.put(a.ell(x, y, q, q * .85) & m, "#d2bd88", .6)
    a.put((a.Y >= 21) & (a.Y < 28) & (np.abs(a.X - 13) < 3 + (a.Y - 21) * .8), BR, a.cyl(13, 9)); return a


ITEMS = dict(lantern=lantern, postcard=postcard, geranium=geranium, radio=radio, starglobe=globe, wallmap=wallmap, handbell=bell, bear=bear, photograph=photo, rug=rug, owl=owl, bottle=ship, cuckoo=cuckoo, armchair=chair, fishbowl=fish, moonlamp=moonlamp)
if "--png" in sys.argv:
    W = sum(f().w + 4 for f in ITEMS.values()); im = np.full((64, W, 3), 70, np.uint8); x = 0
    for f in ITEMS.values(): a = f(); m = a.c[..., 0] >= 0; t = im[62 - a.h: 62, x: x + a.w]; t[m] = np.clip(a.c[m], 0, 255); x += a.w + 4
    open(sys.argv[-1], "wb").write(b"P6 %d 64 255\n" % W + im.tobytes())
else:
    p = pathlib.Path("content/decor.json"); d = json.loads(p.read_text())
    for it in d["items"]:
        if it["id"] in ITEMS: it["art"], it["ink"] = ITEMS[it["id"]]().rows()
    out = ['{', f'  "_note": {json.dumps(d["_note"])},', '  "items": [']
    for i, it in enumerate(d["items"]):
        b = []
        for k, v in it.items(): b.append(f'      "{k}": [\n' + ",\n".join("        " + json.dumps(r) for r in v) + "\n      ]" if k == "art" else f'      {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}')
        out += ["    {", ",\n".join(b), "    }" + ("," if i < len(d["items"]) - 1 else "")]
    p.write_text("\n".join(out + ["  ]", "}", ""]))
