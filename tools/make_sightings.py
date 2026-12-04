"""Draws the starter sightings (window sprites and journal sketches) as text art and writes content/sightings.json.
Everything in that file can also be edited or added by hand; this only saves typing.
  sprite:  0-7 shade from dark to pale, * a lit window, . nothing
  sketch:  # hard pencil, + soft pencil, s the subject's body, - background strokes, * a touch of warm colour, . paper"""
import json, sys
import numpy as np

rng = np.random.default_rng(4)


class Art:
    def __init__(s, w, h): s.w, s.h = w, h; s.Y, s.X = np.mgrid[0:h, 0:w].astype(float); s.a = np.full((h, w), ".")
    def put(s, m, c): s.a[m] = c; return s
    def ell(s, x, y, rx, ry, rot=0.0):
        c, n = np.cos(rot), np.sin(rot); dx, dy = s.X - x, s.Y - y
        return ((dx * c + dy * n) / rx) ** 2 + ((-dx * n + dy * c) / ry) ** 2 <= 1
    def line(s, x0, y0, x1, y1, w=0.55, w1=None):
        dx, dy = x1 - x0, y1 - y0; t = np.clip(((s.X - x0) * dx + (s.Y - y0) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1)
        return np.hypot(s.X - x0 - t * dx, s.Y - y0 - t * dy) <= w + ((w1 if w1 is not None else w) - w) * t
    def box(s, x0, y0, x1, y1): return (s.X >= x0) & (s.X <= x1) & (s.Y >= y0) & (s.Y <= y1)
    def rows(s): return ["".join(r) for r in s.a]


def edge(m):
    p = np.pad(m, 1); inner = p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
    return m & ~inner


def stag(A, x, y, k, look):
    """(x, y) is the ground under the belly. look=1 turns the head up towards us."""
    P = lambda a, b: (x + a * k, y + b * k)
    L = lambda a, b, c, d, w, w1: A.line(*P(a, b), *P(c, d), w * k, w1 * k)
    m = A.ell(*P(0, -19), 11.5 * k, 5.4 * k, -0.04) | A.ell(*P(-7, -19), 5.4 * k, 6.2 * k) | A.ell(*P(8, -19.4), 5 * k, 5.4 * k)
    m |= L(-8, -21, -14 - look, -32, 4.2, 2.5)
    hx, hy = (-17 - look, -34.5) if look else (-18.5, -33)
    m |= A.ell(*P(hx, hy), 4.6 * k, 2.0 * k, 0.12 if look else -0.35) | A.ell(*P(hx + 3, hy - 0.6), 2.5 * k, 2.4 * k) | L(hx + 4, hy - 1.5, hx + 8, hy - 3.2, 1.0, 0.4)
    for a, b, c in ((-9, -10, -10), (-5.5, -6, -5.2), (7, 9.4, 7.4), (10.5, 12.8, 11.4)): m |= L(a, -16, b, -8.5, 1.9, 0.9) | L(b, -8.5, c, 0, 0.8, 0.7)
    m |= L(12.6, -21.5, 14.6, -18, 1.2, 0.6)
    ax, ay = hx + 2.6, hy - 2
    for q in (1, -1):                                                              # two antlers, the far one leaning away
        s = 1 if q == 1 else -0.75
        m |= L(ax, ay, ax + 5 * s, ay - 6, 0.62, 0.55) | L(ax + 5 * s, ay - 6, ax + 4.4 * s, ay - 14, 0.55, 0.4)
        m |= L(ax + 1.8 * s, ay - 2.2, ax - 2.6 * s, ay - 6.5, 0.45, 0.35) | L(ax + 5 * s, ay - 6.5, ax + 9 * s, ay - 10, 0.45, 0.35) | L(ax + 4.8 * s, ay - 10, ax + 1.4 * s, ay - 14.5, 0.42, 0.32)
    return m


def knoll(A, g):
    """A rise in the ground that frays away into the meadow instead of ending in a line."""
    fray = A.Y < A.h - 1 - 5.5 * rng.random(A.a.shape) ** 2 * (0.4 + 0.6 * np.sin(A.X * .37) ** 2)
    A.put((A.Y >= g) & fray, "3"); A.put((A.Y >= g + 3) & fray & (rng.random(A.a.shape) > .45), "2"); A.put((A.Y >= g) & (A.Y < g + 1.3), "4")


def stag_sprite(look):
    A = Art(168, 78); g = 60 + 18 * np.abs((A.X - 84) / 84) ** 1.6 + 1.2 * np.sin(A.X * 0.11)
    knoll(A, g)
    tuft = (A.Y < g) & (A.Y > g - 3) & (np.sin(A.X * 2.3) + np.sin(A.X * 0.9) > 1.0); A.put(tuft, "2")
    m = stag(A, 84, 60.5, 1.0, look); A.put(m, "1"); A.put(m & (A.Y < 43) & edge(m), "5"); A.put(m & (A.Y < 25), "7"); A.put(m & edge(m) & ~np.roll(m, 1, 1), "4")
    return A.rows()


def house_sprite():
    A = Art(120, 62); g = 54 + 8 * np.abs((A.X - 60) / 60) ** 1.6
    knoll(A, g)
    A.put(A.line(92, 54, 92, 20, 1, .5) | A.line(92, 34, 84, 24, .6, .4) | A.line(92, 30, 101, 19, .6, .4) | A.line(92, 24, 88, 13, .5, .3) | A.line(98, 22, 104, 22, .4) | A.line(86, 27, 80, 24, .4), "1")
    A.put(A.box(34, 32, 70, 55), "2"); A.put(A.box(34, 32, 70, 55) & (A.X % 6 < 1), "1"); A.put(A.box(62, 12, 66, 24), "2"); A.put(A.box(61, 11, 67, 12), "4")
    roof = (A.Y >= 16) & (A.Y <= 33) & (np.abs(A.X - 52) <= 11 + (A.Y - 16) * 0.75); A.put(roof, "1"); A.put(roof & (A.Y % 4 < 1), "2"); A.put(roof & edge(roof) & (A.Y < 18), "5")
    A.put(A.box(41, 38, 50, 47), "1"); A.put(A.box(42, 39, 49, 46), "*"); A.put(A.box(45, 39, 45, 46) | A.box(42, 42, 49, 42), "1")
    A.put(A.box(57, 40, 63, 55), "0"); A.put(A.box(40, 48, 51, 48), "4")
    for x in range(8, 32, 6): A.put(A.box(x, 48, x, 56), "2")
    A.put(A.box(6, 50, 32, 50), "2")
    return A.rows()


def engine(A, x, y, k, body, pale, dark):
    """A small tender engine pulling right. (x, y) is its left end at rail level."""
    b = lambda a, c, d, e: A.box(x + a * k, y - e * k, x + d * k, y - c * k)
    A.put(b(0, 8, 24, 20), body); A.put(b(28, 8, 40, 33), body); A.put(b(26, 33, 42, 35), pale); A.put(b(40, 11, 76, 25), body); A.put(b(40, 24, 76, 25), pale)
    A.put(b(31, 21, 37, 30), "*"); A.put(b(66, 25, 70, 35), body); A.put(b(64, 35, 72, 37), pale); A.put(A.ell(x + 54 * k, y - 26 * k, 4 * k, 4 * k), body); A.put(A.ell(x + 47 * k, y - 25.5 * k, 2 * k, 3 * k), body)
    A.put(b(76, 12, 78, 24), dark); A.put(A.ell(x + 79 * k, y - 22 * k, 1.8 * k, 1.8 * k), "*"); A.put((A.X >= x + 74 * k) & (A.X <= x + 84 * k) & (A.Y <= y) & (A.Y >= y - 8 * k + (A.X - x - 74 * k) * 0.8), body)
    for cx, r in ((6, 4), (18, 4), (35, 6.5), (49, 6.5), (63, 6.5), (74, 3.4)):
        d = np.hypot(A.X - x - cx * k, A.Y - y + r * k); A.put(d <= r * k, dark); A.put(np.abs(d - r * k + .6) < .7, pale); A.put(d < 1.2, pale)
    A.put(A.line(x + 35 * k, y - 5 * k, x + 63 * k, y - 5 * k, .7), pale)


def coach(A, x, y, k, body, pale, dark):
    b = lambda a, c, d, e: A.box(x + a * k, y - e * k, x + d * k, y - c * k)
    A.put(b(0, 8, 78, 28), body); A.put(b(-1, 28, 79, 31), pale); A.put(b(0, 15, 78, 15.6), pale)
    for w in range(6): A.put(b(5 + w * 12, 18, 12 + w * 12, 25), "*")
    for cx in (10, 20, 58, 68): d = np.hypot(A.X - x - cx * k, A.Y - y + 4 * k); A.put(d <= 4 * k, dark); A.put(np.abs(d - 4 * k + .6) < .6, pale)
    A.put(b(78, 11, 82, 13), dark)


def ghost_sprite():
    A = Art(430, 56)
    for i in range(4): coach(A, 4 + i * 83, 54, 1.0, "4", "6", "2")
    engine(A, 338, 54, 1.0, "4", "7", "2")
    for i in range(26):
        t = i / 26; x, y, r = 404 - t * 300 + rng.normal(0, 3), 14 - 9 * np.sqrt(t) + rng.normal(0, 1.6), 2 + 5 * t
        m = A.ell(x, y, r * 1.6, r) & (A.a == ".") & (rng.random(A.a.shape) > 0.35 + t * 0.4); A.put(m, "5")
    return A.rows()


# ---------- journal sketches, 112 x 76 ----------
def page(): return Art(112, 76)


def hatch(A, m, n=5, slope=1.0, c="-"): A.put(m & (A.a == ".") & (np.mod(A.X + A.Y * slope, n) < 1) & (rng.random(A.a.shape) > 0.22), c)


def hills(A, base, amp, f, ph):
    g = base + amp * np.sin(A.X * f + ph) + amp * .5 * np.sin(A.X * f * 2.3 + ph * 2); A.put((np.abs(A.Y - g) < .6) & (A.a == "."), "-"); return g


def sk_stag():
    A = page(); m = stag(A, 58, 62, 1.18, 1); A.put(m, "s"); A.put(edge(m), "#"); A.put(m & ~edge(m) & (A.Y > 40) & (np.mod(A.X - A.Y, 4) < 1), "+")
    d = np.hypot(A.X - 90, A.Y - 18); A.put((np.abs(d - 11) < .55) & (A.a == "."), "-"); g = 62 + 7 * ((A.X - 56) / 56) ** 2
    A.put((np.abs(A.Y - g) < .7) & (A.a != "s"), "#"); hatch(A, A.Y > g + 2, 5, -1.4); hatch(A, (A.Y > 40) & (A.Y < 50) & (A.X > 84 + 0 * A.Y), 6); return A.rows()


def sk_house():
    A = page(); w, r = A.box(38, 38, 72, 60), (A.Y >= 20) & (A.Y <= 39) & (np.abs(A.X - 55) <= 9 + (A.Y - 20) * .72); c = A.box(64, 14, 68, 27)
    A.put(w | r | c, "s"); A.put(edge(c), "#"); A.put(edge(w), "#"); A.put(edge(r) | (r & (A.Y % 4 < 1) & (A.X % 7 > 1)), "#"); A.put(A.box(44, 43, 53, 52), "*"); A.put(edge(A.box(43, 42, 54, 53)) | A.box(48, 42, 48, 53) | A.box(43, 47, 54, 47), "#"); A.put(edge(A.box(60, 45, 67, 60)), "#")
    for i in range(5): A.put((np.abs(np.hypot(A.X - 68 - i * 3.4, A.Y - 11 + i * 2) - 2.2 - i * .5) < .5) & (A.a == "."), "+")
    g = hills(A, 58, 2.5, .07, 1); hatch(A, (A.Y > g + 3) & (np.abs(A.X - 63) > (A.Y - 58) * .9), 6, -1); hills(A, 40, 4, .05, 2); hatch(A, (A.Y < 30), 9, .7); return A.rows()


def sk_aurora():
    A = page()
    for k, (b, h) in enumerate(((34, 24), (26, 18), (44, 15))):
        c = b + 7 * np.sin(A.X * .062 + k * 2) + 3 * np.sin(A.X * .15 + k); fold = .5 + .5 * np.sin(A.X * .31 + 3 * np.sin(A.X * .05 + k)); top = c - h * (.4 + .6 * fold)
        m = (A.Y < c) & (A.Y > top); A.put(m & (A.a == "."), "s"); A.put(m & (fold > .62) & (A.X % 2 < 1) & (rng.random(A.a.shape) > .2), "+"); A.put(np.abs(A.Y - c) < .6, "#")
    g = hills(A, 62, 3, .06, .5); A.put((A.Y > g) & (A.a == ".") & (rng.random(A.a.shape) > .3), "-")
    for x in range(6, 112, 9): h = 5 + rng.random() * 7; A.put((A.Y < 63) & (A.Y > 62 - h) & (np.abs(A.X - x) < (A.Y - 62 + h) * .3), "#")
    return A.rows()


def sk_meteor():
    A = page(); m = A.line(90, 10, 34, 42, .4, 2.6) | A.ell(32, 43, 4.4, 4.4); A.put(m, "s"); A.put(edge(m), "#"); A.put(A.ell(32, 43, 2, 2), "*")
    for d in (-5, 5): A.put(A.line(86, 12 + d * .8, 46, 35 + d, .4) & (A.X % 9 > 2), "+")
    for _ in range(26): x, y = rng.integers(4, 108), rng.integers(4, 52); A.put(((np.abs(A.X - x) + np.abs(A.Y - y)) < (2 if rng.random() < .3 else 1)) & (A.a == "."), "+")
    g = hills(A, 64, 3, .07, 2); hatch(A, A.Y > g + 1, 4, 1); return A.rows()


def sk_ghost():
    A = page(); engine(A, 22, 60, .94, "s", "#", "+"); B = page(); coach(B, -56, 60, .94, "s", "#", "+"); m = (B.a != ".") & (A.a == "."); A.a[m] = B.a[m]
    A.put((A.a == "*"), "s"); body = A.a != "."; A.put(edge(body), "#")
    for i in range(16): t = i / 16; A.put((np.abs(np.hypot((A.X - 86 + t * 78) / 1.5, A.Y - 22 + 11 * np.sqrt(t)) - 2 - 5 * t) < .55) & (A.a == ".") & (rng.random(A.a.shape) > .3), "+")
    A.put(A.box(2, 61, 109, 61), "#"); A.put(A.box(2, 63, 109, 65) & (A.X % 8 < 3), "-"); hatch(A, (A.Y > 38) & (A.Y < 60), 7, 0); return A.rows()


def sk_fireflies():
    A = page()
    for _ in range(46):
        x, h, b = rng.uniform(4, 108), rng.uniform(14, 34), rng.normal(0, 7); ys = np.linspace(0, 1, 12)
        for a, c in zip(ys[:-1], ys[1:]): A.put(A.line(x + b * a * a, 73 - h * a, x + b * c * c, 73 - h * c, .5), "+" if rng.random() < .5 else "#")
    for _ in range(15):
        x, y = rng.uniform(10, 102), rng.uniform(10, 52); d = np.hypot(A.X - x, A.Y - y); A.put(d < 4.4, "s"); A.put((np.abs(d - 4.2) < .5) & (rng.random(A.a.shape) > .35), "+"); A.put(d < 1.6, "*")
    return A.rows()


S = [
    dict(id="shooting-star", name="Shooting star", kind="meteor", rarity="common", lines=["pine-valley", "salt-coast"], weather=["clear"], hours=[[20, 5.5]], hint="a clear sky, once it is properly dark", note="Wished for nothing. Had tea.", sketch=sk_meteor()),
    dict(id="fireflies", name="Fireflies", kind="fireflies", rarity="common", lines=["pine-valley"], weather=["clear", "fog"], hours=[[18.5, 23]], base=70, hint="low in the meadow, early in the evening", note="They kept pace for a moment.", sketch=sk_fireflies()),
    dict(id="stag", name="Stag on a ridge", kind="sprite", rarity="uncommon", lines=["pine-valley"], weather=["clear", "fog", "snow"], hours=[[0, 24]], base=44, hint="on high ground, whenever it isn't raining", note="It looked up before I did.", ramp=["#070b0f", "#16221f", "#3a4a3c", "#a9a98e"], sprite=[stag_sprite(0), stag_sprite(1)], sketch=sk_stag()),
    dict(id="lone-house", name="One lit window", kind="sprite", rarity="uncommon", lines=["pine-valley"], weather=["rain", "fog", "snow"], hours=[[19, 6]], base=47, hint="after nightfall, in weather for staying in", note="Someone else is up.", ramp=["#080a0f", "#1b1d22", "#3c3a38", "#8a8273"], sprite=[house_sprite()], sketch=sk_house()),
    dict(id="aurora", name="Aurora", kind="aurora", rarity="rare", lines=["pine-valley"], weather=["clear"], hours=[[22, 4.5]], hint="a clear sky, long after everyone is asleep", note="The whole sky, breathing.", sketch=sk_aurora()),
    dict(id="ghost-train", name="The other train", kind="ghost", rarity="rare", lines=["pine-valley", "salt-coast"], weather=["fog"], hours=[[22, 5]], base=80, hint="in thick fog, near midnight, on a track that isn't there", note="No number. Nobody waved back.", ramp=["#2b4450", "#5f8790", "#a3cbc9", "#e9fff6"], sprite=[ghost_sprite()], sketch=sk_ghost()),
]


def lighthouse_sprite():
    A = Art(70, 96); g = 82 + 6 * ((A.X - 35) / 35) ** 2
    A.put((A.Y >= g) & (np.abs(A.X - 35) < 34), "1"); A.put((A.Y >= 74 + np.abs(A.X - 35) * .25) & (np.abs(A.X - 35) < 26), "2")
    tw = (A.Y >= 20) & (A.Y < 76) & (np.abs(A.X - 35) < 4.5 + (A.Y - 20) * .07); A.put(tw, "6"); A.put(tw & (((A.Y - 20) // 9) % 2 == 1), "2"); A.put(tw & (A.X > 36 + (A.Y - 20) * .04), "3")
    A.put(A.box(29, 17, 41, 19), "1"); A.put(A.box(31, 9, 39, 16), "*"); A.put(A.box(31, 12, 39, 12) | A.box(35, 9, 35, 16), "2"); A.put(A.box(30, 6, 40, 8), "1"); A.put(A.box(34, 3, 36, 5), "2"); A.put(A.box(35, 1, 35, 2), "1")
    A.put(A.box(42, 64, 52, 76), "4"); A.put(A.box(40, 61, 54, 63), "1"); A.put(A.box(45, 68, 48, 71), "*"); return A.rows()


def whale_sprite(spout):
    A = Art(76, 30); back = (A.Y >= 21 - 7 * np.sqrt(np.clip(1 - ((A.X - 30) / 24) ** 2, 0, 1))) & (A.Y < 22) & (np.abs(A.X - 30) < 24); A.put(back, "1"); A.put(back & (A.Y < 17) & (A.X < 32), "3")
    A.put(A.box(48, 18, 58, 21) & (A.Y > 21 - (A.X - 48) * .3), "1"); fl = (A.X > 58) & (A.X < 72) & (np.abs(A.Y - 15 + (A.X - 58) * .6) < 1.6 + (A.X - 58) * .12); A.put(fl, "1")
    A.put((A.Y >= 22) & (A.Y < 24) & (np.abs(A.X - 30) < 30) & (np.sin(A.X * .9) > -.2), "5")
    if spout:
        for i in range(30): t = i / 30; x, y = 14 + np.sin(t * 9) * t * 4 + (t * 6 if i % 2 else -t * 6), 13 - t * 13; A.put(A.ell(x, y, 1 + t * 1.6, 1 + t * 1.2) & (A.a == "."), "7")
    return A.rows()


def sk_lighthouse():
    A = page(); tw = (A.Y >= 12) & (A.Y < 58) & (np.abs(A.X - 56) < 5 + (A.Y - 12) * .09); A.put(tw, "s"); A.put(edge(tw), "#"); A.put(tw & (((A.Y - 12) // 8) % 2 == 1), "+")
    A.put(A.box(49, 9, 63, 11), "#"); A.put(A.box(51, 3, 61, 8), "*"); A.put(edge(A.box(51, 3, 61, 8)), "#"); A.put(A.box(54, 0, 58, 2), "#")
    for s in (-1, 1): A.put(A.line(56 + s * 6, 5, 56 + s * 52, 0, .5) | A.line(56 + s * 6, 6, 56 + s * 52, 16, .5), "+")
    rock = (A.Y >= 56 + np.abs(A.X - 56) * .3) & (np.abs(A.X - 56) < 34); A.put(rock, "s"); A.put(edge(rock), "#"); hatch(A, rock, 5, 1)
    for k in range(3): A.put((np.abs(A.Y - (66 + k * 4) - np.sin(A.X * .5 + k) * 1.2) < .55) & (A.a == "."), "-")
    return A.rows()


def sk_whale():
    A = page(); back = (A.Y >= 50 - 16 * np.sqrt(np.clip(1 - ((A.X - 46) / 34) ** 2, 0, 1))) & (A.Y < 51) & (np.abs(A.X - 46) < 34); A.put(back, "s"); A.put(edge(back), "#"); A.put(back & (np.mod(A.X - A.Y, 5) < 1) & (A.Y > 40), "+")
    fl = (A.X > 82) & (A.X < 104) & (np.abs(A.Y - 38 + (A.X - 82) * .7) < 2 + (A.X - 82) * .14); A.put(fl, "s"); A.put(edge(fl), "#")
    for i in range(40): t = i / 40; x = 26 + (t * 9 if i % 2 else -t * 9); y = 34 - t * 26; A.put((np.abs(np.hypot(A.X - x, A.Y - y) - 1.2 - t * 2) < .5) & (A.a == "."), "+")
    for k in range(4): A.put((np.abs(A.Y - (54 + k * 5) - np.sin(A.X * .4 + k * 2) * 1.4) < .5) & (A.a == "."), "-")
    return A.rows()


S += [
    dict(id="lighthouse", name="Lit lighthouse", kind="sprite", rarity="uncommon", lines=["salt-coast"], weather=["clear", "rain", "fog"], hours=[[18, 6.5]], base=3, speed=20, hint="on the coast, once the lamps are lit", note="It kept turning, for nobody in particular.", ramp=["#0b0d12", "#22262e", "#5b6068", "#e4e2da"], sprite=[lighthouse_sprite()], sketch=sk_lighthouse()),
    dict(id="whale", name="A whale", kind="sprite", rarity="rare", lines=["salt-coast"], weather=["clear", "fog", "rain"], hours=[[0, 24]], base=22, hint="off the coast, in weather it doesn't mind", note="It breathed out. So did I.", ramp=["#0a0e14", "#1e2834", "#4a5868", "#dfe8ee"], sprite=[whale_sprite(False), whale_sprite(True)], sketch=sk_whale()),
]


def dump():
    out = ['{', '  "_note": "Things that drift past the window. weather, hours (local, may wrap midnight) and lines say where and when. kind: sprite (stands at \'base\' pixels below the horizon), ghost, meteor, aurora, fireflies. Art is text; see tools/make_sightings.py.",', '  "sightings": [']
    for i, s in enumerate(S):
        out.append("    {")
        body = []
        for k, v in s.items():
            if k == "sketch": body.append(f'      "{k}": [\n' + ",\n".join("        " + json.dumps(r) for r in v) + "\n      ]")
            elif k == "sprite": body.append(f'      "{k}": [\n' + ",\n".join("        [\n" + ",\n".join("          " + json.dumps(r) for r in f) + "\n        ]" for f in v) + "\n      ]")
            else: body.append(f'      "{k}": {json.dumps(v)}')
        out.append(",\n".join(body)); out.append("    }" + ("," if i < len(S) - 1 else ""))
    return "\n".join(out + ["  ]", "}", ""])


if "--png" in sys.argv:
    pal = {".": 235, "-": 190, "+": 110, "#": 40, "s": 205, "*": 150, **{str(i): 20 + i * 30 for i in range(8)}}
    tiles = [np.array([[pal[c] for c in r] for r in s["sketch"]], np.uint8) for s in S]
    top = np.hstack(tiles); sp = []
    for s in S:
        for f in s.get("sprite", []): sp.append(np.pad(np.array([[pal[c] if c != "." else 90 for c in r] for r in f], np.uint8), ((0, 80 - len(f)), (0, 4)), constant_values=90))
    low = np.hstack(sp); W = max(top.shape[1], low.shape[1]); im = np.vstack([np.pad(a, ((0, 0), (0, W - a.shape[1])), constant_values=90) for a in (top, low)])
    open(sys.argv[-1], "wb").write(b"P5 %d %d 255\n" % (W, im.shape[0]) + im.tobytes())
else: open("content/sightings.json", "w").write(dump())
