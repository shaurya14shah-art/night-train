import type { LayerSpec } from '../core/content';
import { clamp, lerp, makeRng, smooth, type Rng } from '../core/util';
import { IndexMap, noise2 } from './raster';

type Generator = (m: IndexMap, p: Record<string, number>, rng: Rng, spec: LayerSpec) => void;

/** Mountains and hills: a height field drawn back to front in slices, lit from the left. */
const terrain: Generator = (m, p, rng, spec) => {
  const { w, h } = m, S = 110;
  const cells = Math.round((w / 170) * (p.rough / 2.6));
  const height = (x: number, t: number) => {
    let sum = 0, amp = 0.5, f = 1, norm = 0;
    for (let o = 0; o < 6; o++) {
      let n = noise2((x / w) * cells * f, t * 3.1 * f + o * 9, cells * f, spec.seed + o);
      if (p.ridged) { n = 1 - Math.abs(n * 2 - 1); n *= n; }
      sum += n * amp; norm += amp; amp *= 0.5; f *= 2;
    }
    return sum / norm;
  };
  const spots = Array.from({ length: p.villages ?? 0 }, () => ({ x: rng() * w, t: 0.45 + rng() * 0.4 }));
  for (let s = 0; s <= S; s++) {
    const t = s / S;
    const env = p.ridged ? Math.pow(1 - t, 0.75) * (0.72 + 0.28 * smooth(t * 6)) : Math.pow(1 - t, 0.6) * smooth(t * 5 + 0.25);
    for (let x = 0; x < w; x++) {
      const e = height(x, t);
      const top = h - 1 - (1 - t) * p.floor - e * p.amp * env;
      const dx = height(x + 2, t) - height(x - 2, t);
      let shade = clamp(0.36 + dx * (p.ridged ? 4.6 : 5.5));
      let snow = 0.25 + 0.5 * e;
      if (spec.snowline !== undefined) {
        const up = e * env - spec.snowline + (noise2((x / w) * 90, t * 40, 90, 77) - 0.5) * 0.16;
        shade = up > 0 ? (dx > -0.004 ? 0.84 : 0.5) + clamp(dx * 4, -0.2, 0.16) : 0.08 + shade * 0.5;
        snow = up > -0.1 ? 1 : 0.6;
      }
      for (let y = Math.max(0, Math.round(top)), k = 0; y < h && k < 7; y++, k++) m.set(x, y, shade, snow, 0, 0.4);
      if (p.forest && t > 0.12) {
        const grove = noise2((x / w) * cells * 5, t * 14, cells * 5, 301);
        if (grove > 0.46 && rng() < 0.16) {
          const th = 2 + t * 4.5 * (0.6 + rng() * 0.7);
          for (let k = 0; k < th; k++) {
            const half = Math.floor((k / th) * (1 + t * 1.3));
            for (let i = -half; i <= half; i++) m.set(x + i, top - th + k, i < 0 ? 0.3 : 0.1, k < th * 0.5 ? 0.6 : 0.2);
          }
        }
      }
    }
    for (const v of spots) if (Math.abs(v.t - t) < 0.5 / S) {
      for (let i = 0; i < 9; i++) {
        const x = Math.round(v.x + (rng() - 0.5) * 34), y = Math.round(h - 1 - (1 - t) * p.floor - height(x, t) * p.amp * env);
        for (let k = -1; k <= 2; k++) { m.set(x + k, y - 2, 0.05, 0.9); m.set(x + k, y - 1, 0.1); m.set(x + k, y, 0.1); }
        if (rng() < 0.85) for (let q = 0; q < 1 + rng() * 2; q++) m.set(x + q, y - 1, 0.4, 0, 0.75 + rng() * 0.25);
      }
    }
  }
};

/** One conifer, branch by branch. Low boughs first so upper ones overlap them. */
export const pine = (m: IndexMap, cx: number, ground: number, H: number, rng: Rng) => {
  const W = H * (0.17 + rng() * 0.06), lean = (rng() - 0.5) * 0.05;
  for (let y = 0; y < H * 0.97; y++) {
    const r = Math.max(0.4, (1 - y / H) * H * 0.018);
    for (let i = -Math.ceil(r); i <= r; i++) m.set(cx + i + y * lean, ground - y, i < 0 ? 0.42 : 0.16, 0.1);
  }
  const tiers = Math.round(6 + H / 7);
  const bare = 0.1 + rng() * 0.1;
  for (let k = 0; k < tiers; k++) {
    const t = k / (tiers - 1), y0 = ground - H * lerp(bare, 0.97, t);
    const reach = W * Math.pow(1 - t, 0.82) + 1.2;
    const n = 4 + Math.round(reach / 5);
    for (let b = 0; b < n; b++) {
      const a = (b + rng() * 0.7) / n * 2 - 1;             // -1 far left .. 1 far right
      const L = reach * (0.72 + rng() * 0.42) * Math.abs(a) + reach * 0.16;
      const dir = Math.sign(a) || 1, droop = 0.34 + rng() * 0.22, front = 1 - Math.abs(a);
      const steps = Math.ceil(L);
      for (let s = 0; s <= steps; s++) {
        const u = s / Math.max(1, steps);
        const x = cx + dir * s + (y0 - ground) * -lean;
        const y = y0 + s * droop + front * H * 0.03 - Math.pow(u, 3) * L * 0.2;
        const needles = 1 + (H / 42) * (1.1 - u * 0.6) * (0.5 + rng());
        for (let q = 0; q < needles; q++) {
          const lit = (dir < 0 ? 0.56 : 0.3) + front * 0.07 - (q / needles) * 0.42 + (rng() - 0.5) * 0.12;
          m.set(x, y + q, lit, q < 1 ? 0.95 - rng() * 0.45 : q < 2 ? 0.45 : 0.06, 0, 0.5);
        }
      }
    }
  }
};

/** A bare birch: pale stem, dark nicks, a haze of twigs. */
export const birch = (m: IndexMap, cx: number, ground: number, H: number, rng: Rng) => {
  const limb = (x: number, y: number, a: number, len: number, r: number, depth: number) => {
    for (let s = 0; s < len; s++) {
      x += Math.cos(a); y -= Math.sin(a); a += (rng() - 0.5) * 0.1;
      const rr = r * (1 - (s / len) * 0.55);
      for (let i = -Math.floor(rr); i <= Math.floor(rr); i++) {
        const nick = depth === 0 && rng() < 0.13;
        m.set(x + i, y, nick ? 0.1 : depth === 0 ? (i <= 0 ? 0.98 : 0.66) : depth === 1 ? 0.42 : 0.24, depth ? 0.5 : 0.1, 0, 0.3);
      }
      if (depth < 3 && s > len * (depth ? 0.2 : 0.38) && rng() < (depth ? 0.2 : 0.22))
        limb(x, y, a + (rng() < 0.5 ? -1 : 1) * (0.4 + rng() * 0.5), len * (depth ? 0.42 : 0.26) * (0.7 + rng() * 0.6), rr * 0.5, depth + 1);
    }
  };
  limb(cx, ground, Math.PI / 2 + (rng() - 0.5) * 0.14, H, Math.max(0.6, H / 44), 0);
};

const pines: Generator = (m, p, rng, spec) => {
  const { w, h } = m;
  const trees = [];
  for (let i = 0; i < p.count; i++) {
    // trees gather in groves and leave gaps to look through
    let x = 0;
    for (let k = 0; k < 14; k++) { x = rng() * w; if (noise2((x / w) * 9, 0.5, 9, spec.seed) > p.clump - k * 0.02) break; }
    trees.push({ x, size: lerp(p.min, p.max, Math.pow(rng(), 1.3)), birch: rng() < p.birch, z: rng() });
  }
  for (let x = 0; x < w; x++) {
    const n = noise2((x / w) * 60, 3, 60, spec.seed) * 0.6 + noise2((x / w) * 240, 5, 240, spec.seed) * 0.4;
    const top = h - 1 - n * p.bank;
    for (let y = Math.floor(top); y < h; y++) m.set(x, y, 0.34 - (y - top) * 0.05 + (rng() - 0.5) * 0.2, y - top < 2 ? 1 : 0.7);
  }
  trees.sort((a, b) => a.z - b.z);
  for (const t of trees) {
    const g = h - 2 - (1 - t.z) * p.bank * 0.6;
    (t.birch ? birch : pine)(m, t.x, g, t.birch ? t.size * 0.82 : t.size, rng);
    for (let i = 0; i < t.size * 0.3; i++) m.set(t.x + (rng() - 0.5) * t.size * 0.32, g + rng() * 2 - 0.5, 0.06 + rng() * 0.18, 0.5);
  }
};

const fence: Generator = (m, p, rng) => {
  const { w, h } = m;
  for (let x0 = 0; x0 + p.gap / 2 < w; x0 += p.gap) {
    const tall = 14 + rng() * 3, lean = (rng() - 0.5) * 0.16;
    for (const rail of [0.8, 0.42]) {
      if (rng() < 0.1) continue;
      const sag = (rng() - 0.5) * 3;
      for (let i = 0; i < p.gap; i++) {
        const y = h - 1 - 14 * rail + sag * Math.sin((i / p.gap) * Math.PI) * 0.6;
        m.set(x0 + i, y, 0.62, 1, 0, 0.2); m.set(x0 + i, y + 1, 0.2, 0, 0, 0.2);
      }
    }
    for (let y = 0; y < tall; y++) for (let i = 0; i < 3; i++) m.set(x0 + i + y * lean, h - 1 - y, [0.75, 0.42, 0.12][i], y > tall - 2 ? 1 : 0, 0, 0.2);
    for (let i = 0; i < 12; i++) { const gx = x0 + rng() * p.gap, gh = 1 + rng() * 5; for (let y = 0; y < gh; y++) m.set(gx + y * 0.3, h - 1 - y, 0.3 + rng() * 0.3, 0.6); }
  }
};

const poles: Generator = (m, p) => {
  const { w, h } = m;
  const arms = [10, 24], half = 23, pins = [-21, -13, 13, 21];
  for (let x0 = 0; x0 < w; x0 += p.gap) {
    arms.forEach((ay, a) => pins.forEach((px) => {
      for (let i = 0; i < p.gap; i++) {
        const u = i / p.gap, y = ay - 4 + 4 * u * (1 - u) * (26 + a * 5 + px * 0.16);
        m.set(x0 + px + i, y, px < 0 ? 0.42 : 0.2, 0.4, 0, 0);
      }
    }));
  }
  for (let x0 = 0; x0 < w; x0 += p.gap) {
    for (let y = 2; y < h; y++) for (let i = -3; i <= 3; i++) m.set(x0 + i, y, [0.5, 0.95, 0.74, 0.5, 0.36, 0.2, 0.06][i + 3] + (((y * 7 + i * 3) % 23) === 0 ? -0.25 : 0), y < 4 ? 1 : i < -1 ? 0.3 : 0, 0, 0.3);
    for (const ay of arms) {
      for (let i = -half; i <= half; i++) { m.set(x0 + i, ay, 0.85, 1, 0, 0.1); m.set(x0 + i, ay + 1, 0.5, 0, 0, 0.1); m.set(x0 + i, ay + 2, 0.12, 0, 0, 0.1); }
      for (const px of pins) { for (let k = 1; k <= 4; k++) m.set(x0 + px, ay - k, k > 1 ? 1 : 0.5, 0, 0, 0); m.set(x0 + px + 1, ay - 3, 0.7, 0, 0, 0); m.set(x0 + px - 1, ay - 3, 0.7, 0, 0, 0); }
      for (let k = 0; k < 12; k++) { m.set(x0 - 14 + k, ay + 3 + k, 0.4, 0, 0, 0); m.set(x0 + 14 - k, ay + 3 + k, 0.2, 0, 0, 0); }
    }
  }
};

/** Dark grasses and brambles right by the track. */
const brush: Generator = (m, p, rng) => {
  const { w, h } = m;
  for (let c = 0; c < p.clumps; c++) {
    const cx = rng() * w, R = 22 + rng() * 60, H = h * (0.45 + rng() * 0.5);
    for (let i = 0; i < R * 5; i++) {
      const u = (rng() + rng() - 1), x = cx + u * R;
      const len = H * (1 - u * u) * (0.35 + rng() * 0.65), bend = (rng() - 0.35) * 0.7;
      const tone = rng() * 0.42;
      for (let s = 0; s < len; s++) {
        const q = s / len;
        m.set(x + bend * s * q, h - 1 - s, tone + q * 0.4, q > 0.75 ? 0.9 : 0.15, 0, 0.4);
        if (len > 14 && q > 0.5 && rng() < 0.22) m.set(x + bend * s * q + (rng() < 0.5 ? -1 : 1), h - 1 - s, tone + 0.4, 0.8, 0, 0.4);
      }
    }
  }
};

/** Fishermen's huts on stilts, upturned boats, net poles. */
const huts: Generator = (m, p, rng) => {
  const { w, h } = m, g = h - 1;
  for (let k = 0; k < p.count; k++) {
    const x0 = Math.round((k + rng() * 0.6) * (w / p.count)), kind = rng();
    if (kind < 0.45) {
      const hw = 24 + Math.round(rng() * 12), hh = 16 + Math.round(rng() * 6), stilt = 8 + Math.round(rng() * 6), top = g - stilt - hh;
      for (const s of [2, hw - 3]) for (let y = g - stilt; y <= g; y++) { m.set(x0 + s, y, 0.3, 0, 0, 0.2); m.set(x0 + s + 1, y, 0.1, 0, 0, 0.2); }
      for (let y = top; y < g - stilt; y++) for (let x = 0; x < hw; x++) m.set(x0 + x, y, 0.46 + (x % 5 === 0 ? -0.2 : 0) - (x > hw - 5 ? 0.16 : 0), 0, 0, 0.3);
      for (let j = 0; j < 8; j++) for (let x = -2 + j; x < hw + 2 - j; x++) m.set(x0 + x, top - 1 - j * 0.5, j === 0 ? 0.8 : 0.24 + (x % 3 === 0 ? 0.1 : 0), 1, 0, 0.3);
      if (rng() < 0.6) { for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) m.set(x0 + 6 + x, top + 5 + y, 0.3, 0, 1, 0); m.light(x0 + 8, top + 7, 12, 10, 0.5); }
      for (let x = -4; x < hw + 6; x++) m.set(x0 + x, g - stilt, 0.62, 0.8, 0, 0.2);
    } else if (kind < 0.8) {
      const bw = 26 + Math.round(rng() * 10);
      for (let x = 0; x < bw; x++) { const u = x / bw, hgt = Math.sin(u * Math.PI) * 9 + 1; for (let y = 0; y < hgt; y++) m.set(x0 + x, g - y, 0.5 - y * 0.03 + (y > hgt - 2 ? 0.3 : 0) - (u > 0.7 ? 0.1 : 0), y > hgt - 2 ? 1 : 0, 0, 0.3); }
      for (let x = 2; x < bw - 2; x += 7) m.set(x0 + x, g - 1, 0.1, 0, 0, 0);
    } else {
      for (let s = 0; s < 3; s++) { const px = x0 + s * 22, ph = 26 + Math.round(rng() * 10); for (let y = 0; y < ph; y++) m.set(px, g - y, 0.35, y > ph - 2 ? 1 : 0, 0, 0.2); if (s < 2) for (let i = 0; i < 22; i++) for (let j = 0; j < 12; j++) if ((i + j) % 4 === 0 || (i - j + 40) % 4 === 0) m.set(px + i, g - ph + 6 + j + Math.sin((i / 22) * Math.PI) * 3, 0.55, 0, 0, 0.1); }
    }
  }
};

const generators: Record<string, Generator> = { terrain, pines, fence, poles, brush, huts };

export function paintLayer(spec: LayerSpec) {
  const gen = generators[spec.generator];
  if (!gen) throw new Error(`No scenery generator called "${spec.generator}" (layer "${spec.id}")`);
  const map = new IndexMap(spec.width, spec.height);
  gen(map, spec.params, makeRng(spec.seed), spec);
  return map.texture();
}
