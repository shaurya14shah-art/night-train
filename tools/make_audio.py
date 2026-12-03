"""Synthesises every sound in Night Train from scratch (numpy only). Run: npm run audio"""
import os, subprocess, wave
import numpy as np

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "audio")
SR = 32000
rng = np.random.default_rng(7)


def save(name, x, peak=0.8, sr=SR):
    x = x / (np.max(np.abs(x)) + 1e-9) * peak
    with wave.open(os.path.join(OUT, name + ".wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((x * 32767).astype("<i2").tobytes())


def t(sec): return np.arange(int(sec * SR)) / SR


def band(x, lo, hi, order=2):
    """Zero-phase band filter. Circular, so periodic input stays periodic (seamless loops)."""
    f = np.fft.rfftfreq(len(x), 1 / SR) + 1e-6
    g = 1 / np.sqrt(1 + (f / hi) ** (2 * order))
    if lo > 0: g = g / np.sqrt(1 + (lo / f) ** (2 * order))
    return np.fft.irfft(np.fft.rfft(x) * g, len(x))


def conv(a, b):
    n = 1 << int(np.ceil(np.log2(len(a) + len(b))))
    return np.fft.irfft(np.fft.rfft(a, n) * np.fft.rfft(b, n), n)[: len(a) + len(b)]


def verb(x, sec, hi, mix, pre=0.02):
    tt = t(sec)
    ir = rng.standard_normal(len(tt)) * np.exp(-6.0 * tt / sec)
    ir = band(ir, 120, hi)
    ir = np.concatenate([np.zeros(int(pre * SR)), ir / np.sqrt(np.sum(ir ** 2))])
    wet = conv(x, ir)
    out = wet * mix
    out[: len(x)] += x * (1 - mix * 0.5)
    return out


# ---------- wheels ----------
def clack(f0, body, ping):
    tt = t(0.42)
    thud = np.sin(2 * np.pi * (f0 * tt + 2.2 * (1 - np.exp(-tt * 45)))) * np.exp(-tt * 20)
    knock = band(rng.standard_normal(len(tt)) * np.exp(-tt * 95), 260, 1500)
    ring = sum(np.sin(2 * np.pi * f * tt + p) * np.exp(-tt * d) for f, p, d in
               [(612, 0, 34), (1130, 1, 46), (1874, 2, 60)])
    x = thud * body + knock * 1.6 + ring * ping
    x[:60] *= np.linspace(0, 1, 60)
    return verb(x, 0.35, 1400, 0.35, 0.004)


save("clack-a", clack(74, 1.0, 0.07), 0.75)
save("clack-b", clack(62, 1.1, 0.05), 0.75)

n = SR * 10
noise = rng.standard_normal(n)
tt = np.arange(n) / SR
rumble = band(noise, 28, 150, 2) * (1 + 0.25 * np.sin(2 * np.pi * tt * 0.3)) * 3.0
rumble += band(rng.standard_normal(n), 250, 700, 1) * 0.18 * (1 + 0.4 * np.sin(2 * np.pi * tt * 0.2 + 1))
save("rumble", rumble, 0.7)

# ---------- weather ----------
rain = band(rng.standard_normal(n), 500, 5200, 1) * 0.35
for _ in range(1500):  # drops on the roof and glass, wrapped so the loop has no seam
    L = int(rng.uniform(0.008, 0.03) * SR)
    k = np.arange(L) / SR
    f = rng.uniform(700, 3400)
    d = np.sin(2 * np.pi * f * k) * np.exp(-k * rng.uniform(160, 420)) * rng.uniform(0.1, 1) ** 2.5 * 1.5
    rain[(int(rng.integers(n)) + np.arange(L)) % n] += d
save("rain", band(rain, 160, 6000, 1), 0.6)

wind = np.zeros(n)
for lo, hi, r, ph in [(180, 420, 0.1, 0), (350, 700, 0.2, 2), (600, 1100, 0.3, 4)]:
    wind += band(rng.standard_normal(n), lo, hi, 3) * (0.55 + 0.45 * np.sin(2 * np.pi * r * tt + ph))
save("wind", wind, 0.55)


# ---------- horn ----------
def horn(chord, sec):
    tt = t(sec)
    x = np.zeros(len(tt))
    for i, f in enumerate(chord):
        bend = 1 - 0.035 * np.exp(-tt * 14) - 0.02 * np.clip((tt - sec + 0.25) / 0.25, 0, 1)
        ph = 2 * np.pi * np.cumsum(f * bend * (1 + 0.0012 * np.sin(2 * np.pi * (4.3 + i * 0.3) * tt))) / SR
        for h in range(1, 11):
            x += np.sin(h * ph + i) * np.exp(-((h - 2.2) ** 2) / 14) / len(chord)
    env = np.clip(tt / 0.12, 0, 1) * np.clip((sec - tt) / 0.22, 0, 1)
    return x * env ** 1.4


CH = [311.1, 370.0, 415.3, 493.9, 622.3]
save("horn", verb(band(horn(CH, 1.9), 150, 1700), 3.2, 1500, 0.55, 0.03), 0.7)
far = np.concatenate([horn([f * 0.94 for f in CH], 2.1), np.zeros(int(0.7 * SR)), horn([f * 0.94 for f in CH], 2.8)])
save("horn-far", verb(band(far, 180, 700, 2), 5.5, 800, 0.92, 0.09), 0.6)


# ---------- things you touch ----------
def tick(fs, dec, sec=0.09, nz=0.5, hi=6000):
    tt = t(sec)
    x = sum(np.sin(2 * np.pi * f * tt) * np.exp(-tt * dec) for f in fs) / len(fs)
    x += band(rng.standard_normal(len(tt)) * np.exp(-tt * dec * 2.6), 500, hi) * nz
    return x * np.clip((sec - tt) / 0.01, 0, 1)


save("dial", tick([1450, 2310], 130, nz=0.9), 0.45)
sw = np.zeros(int(0.22 * SR)); a = tick([420, 980], 90, nz=1.4); b = tick([310, 1250], 80, nz=1.0)
sw[: len(a)] += a * 0.6; o = int(0.055 * SR); sw[o: o + len(b)] += b
save("switch", sw, 0.55)
tt = t(0.9)
hiss = band(rng.standard_normal(len(tt)), 900, 5200, 1) * np.clip(tt / 0.02, 0, 1) * np.exp(-tt * 5)
k = tick([150, 330], 45, 0.16, 1.0, 1800); hiss[: len(k)] += k * 1.4
save("cord", hiss, 0.5)
save("clink", verb(tick([2890, 4370, 6120], 26, 0.35, 0.05), 0.4, 6000, 0.2), 0.35)


# ---------- felt piano ----------
def note(m, dur, vel):
    f = 440 * 2 ** ((m - 69) / 12)
    tail = min(dur + 1.2, 7.5)
    tt = t(tail)
    x = np.zeros(len(tt))
    B = 0.00022 * 2 ** ((m - 60) / 14)
    for h in range(1, 18):
        fh = f * h * np.sqrt(1 + B * h * h)
        if fh > 5200: break
        amp = h ** -(1.75 - 0.5 * vel) * (0.25 + abs(np.sin(np.pi * h / 7.3)))
        d = (0.32 + f * 0.0011) * (1 + 0.30 * (h - 1))
        env = 0.72 * np.exp(-tt * d * 2.6) + 0.28 * np.exp(-tt * d * 0.75)
        x += amp * env * (np.sin(2 * np.pi * fh * 0.99985 * tt) + np.sin(2 * np.pi * fh * 1.00018 * tt + 0.6))
    felt = band(rng.standard_normal(len(tt)) * np.exp(-tt * 60), 60, 420) * 1.5
    x = x + felt * (0.35 + vel)
    x *= np.clip(tt / 0.007, 0, 1) * np.clip((tail - tt) / 1.1, 0, 1)
    return x * vel


BEAT = 60 / 66
# (bass, rootless voicing) per half-bar or bar; the voice-leading moves by step throughout
Fm9, Em7, A7, Dm9 = (41, [57, 60, 64, 67]), (40, [55, 59, 62, 67]), (45, [55, 58, 61, 66]), (38, [53, 57, 60, 64])
Cm7, F13, Bb, Am7 = (36, [51, 55, 58, 62]), (41, [51, 55, 57, 62]), (46, [50, 53, 57, 60]), (45, [52, 55, 60, 64])
Gm9, Csus, Bbm6 = (43, [53, 58, 62, 69]), (36, [53, 58, 62, 67]), (46, [49, 53, 55, 60])
D7 = (38, [54, 60, 63, 69])
A = [[Fm9], [Em7, A7], [Dm9], [Cm7, F13], [Bb], [Am7], [Gm9], [Csus]]
Bs = [[Bb], [Bbm6], [Am7], [D7], [Gm9], [Csus], [Fm9], [Csus]]
# melody: (bar, beat, midi, beats)
mA = [(0, 1, 72, 1), (0, 2, 76, .67), (0, 2.67, 74, 1.3), (1, 1, 71, 1), (1, 2.33, 70, 1.6), (2, .5, 69, 3), (3, 1.67, 67, .5),
      (3, 2.33, 69, .6), (3, 3, 72, 1), (4, .5, 74, 1.5), (4, 2, 77, 2), (5, 1, 76, 1), (5, 2.67, 72, 1.3), (6, 1, 70, .67),
      (6, 1.67, 69, .6), (6, 2.33, 65, 1.6), (7, 1, 67, 3)]
mA2 = [(0, 1, 72, .67), (0, 1.67, 76, .6), (0, 2.33, 79, 1.6), (1, 1, 78, .67), (1, 2.33, 73, 1.4), (2, .5, 76, 1.5), (2, 2, 72, 2),
       (4, 1, 77, .67), (4, 1.67, 76, .6), (4, 2.33, 74, 1.6), (5, 1, 72, 3), (6, 1.67, 74, .6), (6, 2.33, 72, .6), (6, 3, 69, 1), (7, 1.5, 67, 2.5)]
mB = [(0, 2, 81, 2), (1, 1, 79, 1), (1, 2, 77, 2), (2, 1, 76, 1), (2, 2.67, 79, 1.3), (3, .5, 78, 1), (3, 2, 75, 2),
      (4, 1, 74, .67), (4, 1.67, 77, 2.3), (5, 1, 74, 1), (5, 2.33, 72, 1.6), (6, .5, 69, 3.5)]
mEnd = [(0, 1, 72, 1), (0, 2, 76, 2), (2, 1, 72, 1), (2, 2.67, 69, 1.3), (4, 1, 74, 2), (5, 1, 72, 2), (6, 1, 69, 1), (6, 2.5, 67, 1.5), (7, 1, 69, 3)]
total = 32 * 4 * BEAT + 8
mix = np.zeros(int(total * SR) + SR * 10)


def put(beat, m, dur, vel):
    s = beat * BEAT + rng.normal(0, 0.009) + 0.4
    x = note(m, dur * BEAT, vel * rng.uniform(0.88, 1.08))
    i = max(0, int(s * SR)); mix[i: i + len(x)] += x


for sec, (chords, mel) in enumerate([(A, mA), (A, mA2), (Bs, mB), (A, mEnd)]):
    for b, bar in enumerate(chords):
        base = (sec * 8 + b) * 4
        if sec == 3 and b == 7: bar = [Fm9]
        span = 4 / len(bar)
        for c, (root, v) in enumerate(bar):
            s = base + c * span
            put(s, root, span, 0.42)
            if span == 4: put(s + 2.67, root + 7, 1.6, 0.22)
            if (b + sec) % 2 == 0 or span < 4:
                for i, m in enumerate(v): put(s + 0.04 * i + 0.02, m, span, 0.21)
            else:
                for i, m in enumerate(v + v[-2:0:-1]): put(s + 0.5 + i * 0.5 + (0.08 if i % 2 else 0), m, 2.4, 0.19)
    for b, bt, m, d in mel: put((sec * 8 + b) * 4 + bt, m, d + 1, 0.38)

x = mix[: int(total * SR)]
wow = np.arange(len(x)) / SR
x = np.interp(wow + 0.0011 * np.sin(2 * np.pi * 0.43 * wow) + 0.00012 * np.sin(2 * np.pi * 5.1 * wow), wow, x)
x = verb(band(x, 45, 3000, 1), 2.4, 2600, 0.42)[: len(x)]
dust = np.zeros(len(x))
idx = rng.integers(0, len(x), int(total * 5)); dust[idx] = rng.standard_normal(len(idx)) ** 3
x = x / np.max(np.abs(x)) + band(dust, 900, 6000, 1) * 0.035 + band(rng.standard_normal(len(x)), 300, 3500, 1) * 0.0035
ends = np.clip(wow / 0.35, 0, 1) * np.clip((total - wow) / 3, 0, 1)
save("piano-evening", x * ends, 0.85)
p = os.path.join(OUT, "piano-evening")
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", p + ".wav", "-b:a", "96k", p + ".mp3"], check=True)
os.remove(p + ".wav")


# ---------- stations and paper (kept last so earlier sounds never change) ----------
tt = t(0.5)
thump = np.sin(2 * np.pi * (58 * tt + 1.6 * (1 - np.exp(-tt * 60)))) * np.exp(-tt * 16)
thump += band(rng.standard_normal(len(tt)) * np.exp(-tt * 55), 90, 900) * 2.2
tail = tick([210, 520], 60, 0.1, 0.6, 1600); o = int(0.11 * SR); thump[o: o + len(tail)] += tail * 0.16
save("stamp", verb(thump, 0.25, 1500, 0.2, 0.003), 0.85)


def rustle(sec, hits, hi, seed):
    r = np.random.default_rng(seed); k = t(sec)
    env = sum(np.exp(-((k - a) / w) ** 2) * g for a, w, g in hits)
    grain = np.repeat(r.uniform(0.25, 1, len(k) // 90 + 1), 90)[: len(k)]
    return band(r.standard_normal(len(k)) * env * grain, 700, hi, 1)


save("paper", rustle(0.45, [(0.12, 0.06, 1), (0.28, 0.05, 0.45)], 5200, 3), 0.4)
save("page", rustle(0.8, [(0.12, 0.07, 0.6), (0.34, 0.13, 1), (0.56, 0.03, 1.3)], 4200, 5), 0.45)
tt = t(2.6)
bell = sum(a * np.sin(2 * np.pi * f * tt) * np.exp(-tt * d) for f, a, d in
           [(523, .8, 1.5), (1046, 1, 2.2), (1254, .6, 2.8), (1568, .5, 3.6), (2093, .5, 4.4), (2790, .25, 7)])
two = np.zeros(len(tt) + int(0.62 * SR)); two[: len(tt)] += bell; two[-len(tt):] += bell * 0.8
save("bell", verb(band(two, 200, 3200, 1), 2.4, 2200, 0.6, 0.03), 0.5)
tt = t(7.0)
sq = sum(np.sin(2 * np.pi * np.cumsum(f * (1 - 0.05 * tt / 7) * (1 + .002 * np.sin(2 * np.pi * r * tt))) / SR) * a for f, r, a in
         [(742, 5.1, 1), (1118, 6.3, .5), (1487, 4.2, .3)])
sq = sq * (0.5 + 0.5 * np.sin(2 * np.pi * 0.9 * tt) ** 2) * 0.35 + band(rng.standard_normal(len(tt)), 300, 1400, 1) * 0.8
save("brakes", verb(band(sq * np.sin(np.pi * np.clip(tt / 7, 0, 1)) ** 1.5, 150, 1500, 1), 1.2, 1300, 0.4), 0.4)
tt = t(2.0)
save("hiss", band(rng.standard_normal(len(tt)), 700, 4200, 1) * np.clip(tt / 0.03, 0, 1) * np.exp(-tt * 2.3) * np.clip((2 - tt) / 0.3, 0, 1), 0.4)

# ---------- the fork ----------
tt = t(0.9)
iron = sum(a * np.sin(2 * np.pi * f * tt) * np.exp(-tt * d) for f, a, d in [(96, 1.3, 17), (233, .8, 22), (417, .5, 26), (861, .28, 30), (1490, .14, 38)])
iron += band(rng.standard_normal(len(tt)) * np.exp(-tt * 48), 120, 1900) * 2.0
pre = tick([340, 760], 80, 0.12, 1.2, 2400); lever = np.zeros(len(tt) + int(0.09 * SR)); lever[-len(tt):] += iron; lever[: len(pre)] += pre * 0.5
save("lever", verb(lever, 0.5, 1800, 0.25, 0.004), 0.85)
save("ratchet", tick([520, 1190], 95, 0.08, 1.1, 3200), 0.4)
pts = np.zeros(int(1.6 * SR))
for k, (a, g) in enumerate([(0, 1), (.13, .8), (.36, .9), (.47, .7), (.80, .5), (.93, .4)]):
    c = clack(88 + 9 * (k % 3), 0.9, 0.16); i = int(a * SR); pts[i: i + len(c)] += (c * g)[: len(pts) - i]
save("points", pts, 0.7)

# ---------- the field journal ----------
k = t(1.5); r2 = np.random.default_rng(11); env = np.zeros(len(k))
for a, w, g in [(.06, .045, .8), (.19, .04, 1), (.31, .05, .7), (.44, .035, 1), (.58, .06, .8), (.76, .05, .9), (.93, .04, .6), (1.12, .09, .9)]: env += np.exp(-((k - a) / w) ** 2) * g
save("pencil", band(r2.standard_normal(len(k)) * env * (0.6 + 0.4 * np.sin(2 * np.pi * 63 * k)), 1500, 5600, 1), 0.4)
save("glass", verb(tick([1780, 2960], 75, 0.14, 0.25, 4000), 0.2, 4000, 0.2), 0.35)

# ---------- passengers ----------
tt = t(0.3)
bite = band(rng.standard_normal(len(tt)) * np.exp(-tt * 130), 700, 5200) * 2.2 + np.sin(2 * np.pi * 168 * tt) * np.exp(-tt * 46) + np.sin(2 * np.pi * 1320 * tt) * np.exp(-tt * 70) * 0.35
snap = tick([610, 2250], 120, 0.1, 1.0, 5200); pn = np.zeros(int(0.42 * SR)); pn[: len(bite)] += bite; o = int(0.085 * SR); pn[o: o + len(snap)] += snap * 0.55
save("punch", verb(pn, 0.2, 3500, 0.14, 0.003), 0.75)
k = t(0.95); roll = band(np.random.default_rng(21).standard_normal(len(k)), 110, 900, 1) * np.exp(-((k - 0.3) / 0.2) ** 2) * (0.7 + 0.3 * np.sin(2 * np.pi * 27 * k))
th = np.sin(2 * np.pi * 92 * k) * np.exp(-k * 28) + band(np.random.default_rng(22).standard_normal(len(k)) * np.exp(-k * 60), 120, 1200) * 1.4; o = int(0.58 * SR); roll[o:] += th[: len(k) - o] * 0.8
save("door", verb(roll, 0.3, 1200, 0.2, 0.003), 0.55)

# ---------- the baggage car ----------
kn = np.zeros(int(0.8 * SR))
for a, g in [(0.0, 1), (0.16, .85), (0.42, 1)]: c = tick([148, 310], 48, 0.14, 1.1, 1500) * g; o = int(a * SR); kn[o: o + len(c)] += c
save("knock", verb(kn, 0.3, 1400, 0.22, 0.004), 0.6)
tt = t(0.55); cn = sum(a * np.sin(2 * np.pi * f * tt) * np.exp(-tt * d) for f, a, d in [(3120, 1, 13), (4710, .7, 17), (6240, .35, 24), (2050, .3, 20)]); c2 = np.zeros(int(0.65 * SR)); c2[: len(cn)] += cn * .7; o = int(.07 * SR); c2[o: o + len(cn)] += cn * .9
save("coin", verb(c2, 0.35, 7000, 0.15), 0.3)
k = t(0.12); save("deal", band(np.random.default_rng(31).standard_normal(len(k)), 900, 6200, 1) * np.exp(-((k - .03) / .016) ** 2) + tick([240], 90, 0.12, 0.2, 900) * .4, 0.4)


# ---------- radio stations ----------
def mp3(name, x, peak=0.85):
    save(name, x, peak); q = os.path.join(OUT, name); subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", q + ".wav", "-b:a", "96k", q + ".mp3"], check=True); os.remove(q + ".wav")


def lofi(x, seed, hiss=0.004):
    g = np.random.default_rng(seed); w = np.arange(len(x)) / SR; x = np.interp(w + 0.001 * np.sin(2 * np.pi * 0.5 * w), w, x); n = len(x); d = np.zeros(n); i = g.integers(0, n, n // SR * 4); d[i] = g.standard_normal(len(i)) ** 3
    return (x / np.max(np.abs(x)) + band(d, 900, 6000, 1) * 0.03 + band(g.standard_normal(n), 300, 3500, 1) * hiss) * np.clip(w / 0.4, 0, 1) * np.clip((n / SR - w) / 3, 0, 1)


g5 = np.random.default_rng(51)
def tine(m, vel):
    f = 440 * 2 ** ((m - 69) / 12); k = t(2.6)
    return sum(a * np.sin(2 * np.pi * f * r * k) * np.exp(-k * d) for r, a, d in [(1, 1, 2.1), (2.01, .22, 4), (3.93, .3, 9), (6.2, .12, 16)]) * np.clip(k / .002, 0, 1) * np.clip((2.6 - k) / .4, 0, 1) * vel


W3 = 60 / 88; CHG = {"G": (55, 71, 74), "C": (60, 76, 79), "D": (62, 74, 78), "Em": (64, 71, 79), "Am": (57, 72, 76), "Bm": (59, 74, 78)}
prog = "G Em C D G Bm C D Em Bm C G Am C D D".split(); tune = [(79, 2), (78, 1), (76, 3), (74, 1), (76, 1), (79, 1), (78, 3), (74, 2), (71, 1), (74, 3), (72, 1), (74, 1), (76, 1), (74, 3), (79, 2), (83, 1), (81, 3), (79, 1), (78, 1), (76, 1), (74, 3), (72, 1), (76, 1), (79, 1), (84, 2), (83, 1), (81, 1), (79, 1), (76, 1), (78, 3)]
L = int((48 * 3 * W3 + 6) * SR); mb = np.zeros(L + 4 * SR)
for rep in range(3):
    b0 = rep * 48
    for i, c in enumerate(prog):
        for j, m in enumerate(CHG[c]):
            s = (b0 + i * 3 + j) * W3 + g5.normal(0, .008) + .4; y = tine(m + (0 if j == 0 else 0), .34 if j == 0 else .2); a = int(s * SR); mb[a: a + len(y)] += y
    beat = 0.0
    for m, d in tune:
        s = (b0 + beat) * W3 + g5.normal(0, .01) + .4; y = tine(m + 12, .42 if rep != 1 else .3); a = int(s * SR); mb[a: a + len(y)] += y; beat += d
mp3("radio-musicbox", lofi(verb(band(mb[:L], 200, 5200, 1), 1.8, 4000, .4)[:L], 52))


def bowed(m, sec, vel):
    f = 440 * 2 ** ((m - 69) / 12); k = t(sec); vib = 1 + .0035 * np.sin(2 * np.pi * 5.1 * k + m) * np.clip((k - .6) / 1.2, 0, 1); ph = 2 * np.pi * np.cumsum(f * vib) / SR
    x = sum(np.sin(h * ph) / h ** 1.05 * (1 + .8 * np.exp(-((f * h - 420) / 180) ** 2) + .5 * np.exp(-((f * h - 1100) / 300) ** 2)) for h in range(1, 15)); x += band(g5.standard_normal(len(k)), 500, 2600, 1) * .05
    return x * np.clip(k / .7, 0, 1) ** 1.3 * np.clip((sec - k) / .9, 0, 1) * vel


Q = 60 / 46; seq = [(38, 57, 65), (36, 55, 64), (34, 53, 62), (33, 52, 61), (38, 57, 65), (41, 57, 60), (43, 58, 62), (45, 57, 61)] * 2
air = [(69, 3), (65, 1), (67, 4), (65, 2), (62, 2), (64, 4), (69, 3), (72, 1), (69, 4), (67, 2), (70, 2), (69, 4), (74, 3), (72, 1), (72, 2), (67, 2), (70, 3), (69, 1), (64, 4), (65, 2), (69, 2), (72, 4), (70, 2), (67, 2), (64, 2), (62, 2)]
L = int((64 * Q + 7) * SR); ce = np.zeros(L + 12 * SR)
def lay(m, b, d, v): y = bowed(m, d * Q + .8, v); a = int((b * Q + .4) * SR); ce[a: a + len(y)] += y
for i, c in enumerate(seq): lay(c[0], i * 4, 4, .34); lay(c[1], i * 4, 4, .13); lay(c[2], i * 4 + .5, 3.5, .10)
b = 0
for m, d in air: lay(m - 12, b, d, .3); b += d
mp3("radio-cello", lofi(verb(band(ce[:L], 45, 3200, 1), 3.0, 2400, .5)[:L], 53))
k = t(0.95); cu = np.zeros(len(k))
for a, f in [(0.0, 659.3), (0.42, 523.3)]: n = t(0.36); y = (np.sin(2 * np.pi * f * n) + .18 * np.sin(4 * np.pi * f * n) + .06 * band(np.random.default_rng(61).standard_normal(len(n)), 400, 2600)) * np.clip(n / .03, 0, 1) * np.clip((.36 - n) / .12, 0, 1); o = int(a * SR); cu[o: o + len(y)] += y
save("cuckoo", verb(cu, 0.5, 2600, 0.2), 0.4)
