import type { PlaceSpec } from '../core/content';
import { clamp, hash, makeRng } from '../core/util';
import { IndexMap, noise2 } from './raster';
import { birch, pine } from './scenery';

/** Rows of the painting: the back edge of the platform, and the picture's full height. */
export const STATION = { back: 170, h: 236, backBelowHorizon: 74, masterW: 22, masterH: 34 };
const B = STATION.back;

export interface StationArt {
  map: IndexMap; w: number; anchor: number; extent: number; lamps: number[]; master: { x: number; y: number } | null;
}

/** Letters set in the station serif, then cut to whole pixels like enamel lettering. */
const lettering = (text: string, size: number) => {
  const c = document.createElement('canvas'); let g = c.getContext('2d')!;
  g.font = `${size}px Engraver`; c.width = Math.ceil(g.measureText(text).width) + 4; c.height = Math.ceil(size * 1.3);
  g = c.getContext('2d', { willReadFrequently: true })!; g.font = `${size}px Engraver`; g.textBaseline = 'alphabetic'; g.fillText(text, 2, size);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  return { w: c.width, h: c.height, on: (x: number, y: number) => d[(y * c.width + x) * 4 + 3] / 255 };
};

const figure = (m: IndexMap, x: number, y: number, raised: boolean) => {
  const r = (x0: number, y0: number, w: number, h: number, s: number) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) m.set(x + x0 + i, y + y0 + j, s - (i / w) * 0.14, 0, 0, 0.2); };
  r(-3, -9, 3, 9, 0.1); r(1, -9, 3, 9, 0.06);                                          // legs
  r(-5, -22, 10, 14, 0.34); r(-5, -9, 10, 2, 0.2);                                      // greatcoat
  for (const j of [-19, -16, -13]) m.set(x, y + j, 1, 0, 0, 0);                          // buttons
  r(-2, -28, 5, 6, 0.74); r(-3, -31, 7, 3, 0.1); m.set(x - 4, y - 28, 0.1); m.set(x + 4, y - 28, 0.1); r(-3, -29, 7, 1, 0.5);
  r(-7, -21, 2, 10, 0.16);
  const [lx, ly] = raised ? [8, -27] : [8, -7];
  if (raised) r(5, -23, 3, 3, 0.2); else r(5, -21, 2, 10, 0.14);
  if (raised) r(7, -25, 2, 3, 0.2);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) m.set(x + lx + i, y + ly + j, 1, 0, 1, 0);
  m.set(x + lx + 1, y + ly - 1, 0.1);
};

export function paintStation(s: PlaceSpec): StationArt {
  const pad = s.reach ?? 200, bare = s.platform === 0, w = s.platform + pad * 2, ax = Math.round(w / 2), H = STATION.h, half = s.platform / 2;
  const m = new IndexMap(w + STATION.masterW * 2, H), rng = makeRng(s.id.length * 977 + s.platform);
  const lamps: number[] = [], glows: [number, number, number, number, number, boolean?][] = [];
  let master: StationArt['master'] = null;
  const rect = (x: number, y: number, ww: number, hh: number, f: number | ((i: number, j: number) => number), snow = 0, g = 0, d = 0.4) => {
    for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) m.set(x + i, y + j, typeof f === 'number' ? f : f(i, j), snow, g, d);
  };
  const window_ = (x: number, y: number, ww: number, hh: number, lit: boolean) => {
    rect(x - 2, y - 2, ww + 4, hh + 4, 0.74, 0, 0, 0); rect(x - 3, y + hh + 1, ww + 6, 2, 0.9, 0.9, 0, 0);
    for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) {
      const bar = i === Math.floor(ww / 2) || j === Math.floor(hh * 0.4);
      m.set(x + i, y + j, bar ? 0.2 : 0.14, 0, !bar && lit ? 0.84 + 0.16 * (1 - j / hh) : 0, 0);
    }
    if (lit) glows.push([x + ww / 2, B + 12, ww * 1.6, 17, 0.5, false]);
  };
  const roofTop = (x: number, y: number, ww: number, rh: number, over: number, moss = 0) => {
    for (let j = 0; j < rh; j++) {
      const t = j / rh, inset = (1 - t) * rh * 0.55, x0 = x - over + inset, x1 = x + ww + over - inset;
      for (let i = Math.floor(x0); i <= x1; i++) {
        const row = Math.floor(j / 4), tile = (i + (row % 2) * 4) % 8 === 0;
        let v = 0.32 + (j % 4 === 0 ? 0.16 : j % 4 === 3 ? -0.14 : 0) - (tile ? 0.1 : 0) + (hash(Math.floor((i + (row % 2) * 4) / 8) * 31 + row * 977) - 0.5) * 0.14;
        if (moss && noise2(i * 0.13, j * 0.3, 9999, 4) + t * 0.22 + rng() * 0.12 > 0.86) v += 0.13 + rng() * 0.1;
        m.set(i, y - rh + j, v, 1, 0, 0.4);
      }
    }
    rect(x - over, y, ww + over * 2, 3, (_i, j) => [0.7, 0.4, 0.05][j], 0, 0, 0);
    for (let i = x - over + 2; i < x + ww + over - 1; i += 5) { m.set(i, y + 3, 0.5, 0, 0, 0); m.set(i, y + 4, 0.3, 0, 0, 0); }       // fretwork
  };
  const wall = (x: number, y: number, ww: number, hh: number, stone: boolean) => rect(x, y, ww, hh, (i, j) => {
    const shade = j < 9 ? -0.2 + j * 0.02 : 0;
    if (stone) { const row = Math.floor(j / 6), jn = (i + (row % 2) * 6) % 12 === 0 || j % 6 === 0; return (jn ? 0.3 : 0.5 + (hash(Math.floor((i + (row % 2) * 6) / 12) + row * 57) - 0.5) * 0.18) + shade; }
    return 0.44 + (i % 7 === 0 ? -0.2 : i % 7 === 1 ? 0.09 : 0) + (hash(Math.floor(i / 7) * 13) - 0.5) * 0.1 + shade + (j > hh - 5 ? -0.14 : 0);
  });

  // what stands behind the platform goes first
  for (const p of s.parts) {
    const x = ax + p.x, n = (k: string, d: number) => (typeof p[k] === 'number' ? (p[k] as number) : d);
    if (p.kind === 'pine') pine(m, x, B + 2, n('h', 120), rng);
    if (p.kind === 'birch') birch(m, x, B + 2, n('h', 120), rng);
    if (p.kind === 'wheel') {
      const r = n('r', 40), cy = B - r * 0.72;
      for (let y = -r - 4; y <= r + 4; y++) for (let i = -r - 4; i <= r + 4; i++) {
        const d = Math.hypot(i, y), a = Math.atan2(y, i), spoke = Math.abs(Math.sin(a * 4)) * d < 1.6;
        if (cy + y > B + 1) continue;
        if (Math.abs(d - r) < 2 || Math.abs(d - r * 0.78) < 1.3 || (spoke && d < r)) m.set(x + i, cy + y, 0.5 - i / r * 0.2, y < 0 ? 0.6 : 0.1);
        else if (d > r && d < r + 4.5 && Math.abs(Math.sin(a * 8)) < 0.16) m.set(x + i, cy + y, 0.42, 0.7);
        else if (d < 5) m.set(x + i, cy + y, 0.75);
      }
    }
    if (p.kind === 'mast') {
      const h = n('h', 150);
      for (let j = 0; j < h; j++) for (let i = -1; i <= 1; i++) m.set(x + i, B - j, 0.7 - (i + 1) * 0.22 - (Math.floor(j / 14) % 2) * 0.28, 0.1, 0, 0);
      for (let k = -14; k <= 14; k++) { m.set(x + k, B - h + 16, 0.6, 1, 0, 0); m.set(x + k * 0.9, B + Math.abs(k) * 0 - h * 0.1, 0.3, 0, 0, 0); }
      for (let j = 0; j < h * 0.8; j++) { m.set(x - (j / (h * 0.8)) * 26, B - h * 0.8 + j, 0.28, 0, 0, 0); m.set(x + (j / (h * 0.8)) * 26, B - h * 0.8 + j, 0.18, 0, 0, 0); }
      rect(x - 1, B - h - 4, 3, 4, 1, 0, 1, 0); glows.push([x, B - h - 2, 24, 24, 0.9]);
    }
  }
  // the platform: flagstones, worn pale near the edge we are standing at
  for (let x = ax - half; x < ax + half; x++) {
    const end = Math.min(x - (ax - half), ax + half - x), drop = Math.max(0, 46 - end) * 0.55;
    for (let y = Math.round(B + drop); y < H; y++) {
      const d = y - B - drop, row = Math.floor(Math.sqrt(d * 2.2)), seam = Math.abs(d - (row * row) / 2.2) < 0.8;
      const joint = Math.floor(x + row * 17) % Math.round(22 + row * 4) === 0;
      let v = 0.5 + (hash(Math.floor((x + row * 17) / Math.round(22 + row * 4)) * 7 + row * 101) - 0.5) * 0.12 + (noise2(x * 0.2, y * 0.5, 9999, 8) - 0.5) * 0.16 + d * 0.002;
      if (seam || joint) v -= 0.16; if (d < 1.5) v = 0.74; if (d >= 1.5 && d < 4) v = 0.2;
      m.set(x, y, v, 0.8 - (d > 24 ? 0.25 : 0), 0, 0.5);
    }
  }
  for (const p of s.parts) {
    const x = ax + p.x, n = (k: string, d: number) => (typeof p[k] === 'number' ? (p[k] as number) : d);
    if (p.kind === 'house' || p.kind === 'chapel') {
      const ww = n('w', 160), h = n('h', 56), rh = n('roof', 40), x0 = Math.round(x - ww / 2), y0 = B + 4 - h, stone = p.kind === 'chapel';
      if (p.kind === 'chapel') {                                                       // bell tower with its spire
        const tx = x0 + ww - 34, tw = 26, th = h + 44;
        for (let j = 0; j < 50; j++) { const r = (j / 50) * 17; for (let i = -r; i <= r; i++) m.set(tx + 13 + i, B + 4 - th - 50 + j, 0.34 - (i / 17) * 0.2 + (j % 4 === 0 ? 0.12 : 0), 1); }
        rect(tx + 12, B - th - 56, 2, 10, 0.9, 0, 0, 0); rect(tx + 9, B - th - 53, 8, 2, 0.9, 0, 0, 0);
        wall(tx, B + 4 - th, tw, th, true);
        rect(tx + 8, B + 12 - th, 10, 16, (i, j) => ((i - 4.5) ** 2 + (Math.min(j, 5) - 5) ** 2 < 27 ? 0.04 : 0.5), 0, 0, 0);
        for (let j = 0; j < 8; j++) for (let i = -1 - j * 0.35; i <= 1 + j * 0.35; i++) m.set(tx + 12.5 + i, B + 15 - th + j, 0.85, 0, 0, 0);
      }
      const ch = n('chimney', 0); if (ch) rect(x0 + ww * 0.74, y0 - rh - 20, 13, rh + 14, (i, j) => 0.36 - i * 0.018 + (j % 4 === 0 ? -0.1 : 0) + (j < 3 ? 0.25 : 0), 0.9);
      wall(x0, y0, ww, h, stone);
      const wn = Math.max(2, Math.floor(ww / 38)), door = Math.floor(wn / 2);
      for (let k = 0; k < wn; k++) {
        const cx = x0 + ((k + 0.5) / wn) * ww;
        if (k === door) {
          rect(Math.round(cx - 8), B + 4 - 36, 16, 36, (i, j) => (i < 2 || i > 13 || j < 2 ? 0.76 : 0.26 - (i % 5 === 0 ? 0.1 : 0)), 0, 0, 0);
          rect(Math.round(cx - 5), B + 4 - 32, 10, 9, 0.2, 0, 0.9, 0); m.set(cx + 4, B - 13, 1, 0, 0, 0); glows.push([cx, B + 13, 26, 18, 0.6, false]);
        } else window_(Math.round(cx - 7), B - 30, 14, 19, hash(k * 19 + s.id.length) > 0.25);
      }
      roofTop(x0, y0, ww, rh, 11, n('moss', 0));
    }
    if (p.kind === 'lamp') {
      lamps.push(p.x);
      const y = B + 20, top = y - 78;
      for (let j = 0; j < 70; j++) for (let i = 0; i < 2; i++) m.set(x + i, y - j, i ? 0.06 : 0.3, 0, 0, 0);
      rect(x - 3, y - 4, 8, 5, 0.16, 0.6, 0, 0); rect(x - 2, y - 38, 6, 2, 0.3, 0, 0, 0);
      rect(x - 4, top, 10, 11, (i) => (i === 0 || i === 9 ? 0.12 : 1), 0, 0, 0); rect(x - 3, top + 1, 8, 9, 1, 0, 1, 0);
      for (let j = 0; j < 4; j++) rect(x - 5 + j, top - 1 - j, 12 - j * 2, 1, 0.16, 1, 0, 0);
      glows.push([x + 1, top + 5, 40, 40, 0.95], [x + 1, y + 4, 92, 30, bare ? 0.6 : 0.95, bare], [x + 1, y - 34, 62, 62, 0.35, false]);
    }
    if (p.kind === 'branch') for (let i = 0; i < 1500; i++) {                           // the other way, curving off across the field
      const yy = (k: number) => B + 5 + 62 * Math.exp(-k / 210), y = yy(i), near = (y - B) / 66, g = 2 + near * 9;
      for (let j = -g * 0.9; j <= g * 1.9; j++) m.set(x + i, y + j, 0.3 + (hash(i * 7 + Math.round(y + j) * 131) - 0.5) * 0.34, 0.75, 0, 0.5);
      if (i % Math.round(5 + near * 7) < 2 + near * 2) for (let j = -g * 0.5; j <= g * 1.5; j++) m.set(x + i + j * 0.3, y + j, 0.12, 0.3, 0, 0);
      for (const r of [0, g]) { m.set(x + i, y + r, 0.95, 0.1, 0, 0); m.set(x + i, y + r + 1, 0.16, 0, 0, 0); }
    }
    if (p.kind === 'semaphore') {
      const h = n('h', 140), y = B + 14;
      rect(x - 1, y - h, 4, h, (i, j) => 0.86 - i * 0.16 - (j > h - 26 ? 0.6 : 0), 0.1, 0, 0);
      for (let j = 8; j < h; j += 5) rect(x + 4, y - j, 4, 1, 0.3, 0, 0, 0);
      rect(x + 8, y - h + 6, 1, h - 6, 0.24, 0, 0, 0); rect(x - 2, y - h - 5, 6, 5, (i) => 0.7 - i * 0.1, 1, 0, 0);
      for (const [ay, tilt] of [[12, 0], [46, 0.7]]) {
        for (let i = 2; i < 34; i++) for (let j = -3; j <= 3; j++) m.set(x - i, y - h + ay + j - i * tilt * 0.8, i > 24 && i < 28 ? 0.95 : 0.56 - j * 0.05, j < -2 ? 0.9 : 0, 0, 0);
        rect(x + 4, y - h + ay - 3, 5, 6, 0.08, 0, 0, 0); rect(x + 5, y - h + ay - 2, 3, 4, 1, 0, 1, 0); glows.push([x + 6, y - h + ay, 22, 22, 0.8]);
      }
    }
    if (p.kind === 'sign') {
      const t = lettering(s.name, 21), bw = t.w + 22, bh = 30, y = B - 52, x0 = Math.round(x - bw / 2);
      for (const px of [x0 + 7, x0 + bw - 10]) rect(px, y - 4, 4, 78, (i) => 0.5 - i * 0.13, 0.2, 0, 0);
      rect(x0, y, bw, bh, (i, j) => { const e = Math.min(i, j, bw - 1 - i, bh - 1 - j); return e < 2 ? 0.1 : e === 3 ? 0.3 : 1; }, 0, 0, 0);
      for (let j = 0; j < t.h; j++) for (let i = 0; i < t.w; i++) { const a = t.on(i, j); if (a > 0.42) m.set(x0 + 11 + i, y + j - 1, a > 0.66 ? 0 : 0.3, 0, 0, 0); }
      for (let j = 0; j < 4; j++) rect(x0 - 3 + j, y - 1 - j, bw + 6 - j * 2, 1, j ? 0.34 : 0.1, 1, 0, 0);
      glows.push([x, y + bh / 2, bw * 0.75, 34, 0.62, false]);
    }
    if (p.kind === 'bench') { const y = B + 13; rect(x - 17, y - 17, 34, 8, (_i, j) => (j % 3 === 2 ? 0.1 : 0.58), 0.5, 0, 0); rect(x - 18, y - 8, 36, 3, (_i, j) => [0.8, 0.5, 0.15][j], 1, 0, 0); for (const k of [-15, 13]) rect(x + k, y - 17, 2, 18, 0.12, 0, 0, 0); }
    if (p.kind === 'crates') for (let k = 0; k < n('n', 3); k++) { const r = k % 3, q = Math.floor(k / 3), cx = x + r * 19 + q * 8, y = B + 11 - q * 15; rect(cx, y - 15, 17, 15, (i, j) => (i === 0 || j === 0 || i === 16 || j === 14 ? 0.24 : Math.abs(i - j) < 1.5 ? 0.7 : 0.5 - (j % 5 === 0 ? 0.15 : 0)), 0.7, 0, 0.2); }
    if (p.kind === 'logs') for (let q = 0; q < n('rows', 4); q++) for (let k = 0; k < n('rows', 4) - q; k++) { const cx = x + (k + q / 2) * 13 - 30, cy = B + 4 - q * 11; for (let y = -6; y <= 6; y++) for (let i = -6; i <= 6; i++) { const d = Math.hypot(i, y); if (d <= 6.2) m.set(cx + i, cy + y, d > 5.1 ? 0.14 : 0.72 - (Math.floor(d) % 2) * 0.16, y < -3 ? 1 : 0, 0, 0.2); } }
    if (p.kind === 'clock') {
      const y = B - n('h', 60); for (let j = 0; j < n('h', 60) + 14; j++) for (let i = 0; i < 3; i++) m.set(x + i, y + j, 0.3 - i * 0.1, 0, 0, 0);
      for (let j = -10; j <= 10; j++) for (let i = -10; i <= 10; i++) { const d = Math.hypot(i, j); if (d < 10.4) m.set(x + 1 + i, y + j, d > 8.4 ? 0.1 : d > 6.3 && Math.abs(Math.sin(Math.atan2(j, i) * 6)) < 0.3 ? 0.2 : 1, j < -8 ? 1 : 0, d < 8.4 && d <= 6.3 ? 0.78 : 0, 0); }
      glows.push([x, y, 34, 34, 0.5]);
    }
    if (p.kind === 'master') master = { x: x - 11, y: B + 27 - STATION.masterH };
  }
  for (const [x, y, rx, ry, a, air] of glows) m.light(x, y, rx, ry, clamp(a), air ?? true);
  // two poses of the stationmaster, kept off to the side of the painting
  figure(m, w + 9, STATION.masterH - 1, false); figure(m, w + STATION.masterW + 9, STATION.masterH - 1, true);
  return { map: m, w, anchor: ax, extent: half, lamps, master };
}
