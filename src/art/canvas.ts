import { Texture } from 'pixi.js';
import { clamp, hex, makeRng } from '../core/util';
import { bayer, noise2 } from './raster';

const toRGB = (h: string) => hex(h).map((v) => v * 255) as [number, number, number];
const ramp = (...c: string[]) => c.map(toRGB);
export const INK = {
  wood: ramp('#1a0b0a', '#2b120e', '#451e14', '#63301c', '#86482a', '#ac683e'),
  brass: ramp('#2a1509', '#573413', '#8d5f22', '#c08f3a', '#e8c468', '#fff0b4'),
  velvet: ramp('#06120f', '#0c211b', '#15362a', '#22513e', '#3a7357', '#62987a'),
  enamel: ramp('#6d5f49', '#9b8a6b', '#c9b88f', '#e6d9b4', '#f4ebcd', '#fffbe8'),
  silver: ramp('#1c1d25', '#3b3d49', '#666975', '#979aa2', '#cbccca', '#f7f4ea'),
  tea: ramp('#2c0f07', '#57200b', '#8a3a10', '#bd5f1b', '#dd8a35', '#f5bd6c'),
  shade: ramp('#3c1a10', '#6b3018', '#a05327', '#c97d3d', '#e5a65c', '#f6cf8d'),
  paper: ramp('#7c6746', '#a89066', '#cdb88a', '#e2d2a8', '#efe3c0', '#faf2d8'),
  rope: ramp('#2a1d10', '#4d3820', '#7a5d37', '#a38453', '#c9ac78', '#e6d0a0'),
  red: ramp('#2d0808', '#560f0e', '#861c16', '#b2352a', '#d35c48', '#ee9a84'),
};
export type Ink = (typeof INK)[keyof typeof INK];

/** A small RGBA painting in art pixels, always shaded through a six-tone ink ramp. */
export class Paint {
  readonly data: Uint8ClampedArray<ArrayBuffer>;
  constructor(readonly w: number, readonly h: number) { this.data = new Uint8ClampedArray(w * h * 4); }
  rgb(x: number, y: number, c: ArrayLike<number>, a = 1) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4, d = this.data, k = d[i + 3] ? a : 1;
    for (let n = 0; n < 3; n++) d[i + n] = d[i + n] * (1 - k) + c[n] * k;
    d[i + 3] = Math.max(d[i + 3], a * 255);
  }
  set(x: number, y: number, ink: Ink, s: number, dither = 0.6) {
    x = Math.round(x); y = Math.round(y);
    this.rgb(x, y, ink[clamp(Math.floor(clamp(s) * 5 + 0.5 + (bayer(x, y) - 0.5) * dither), 0, 5)]);
  }
  rect(x: number, y: number, w: number, h: number, ink: Ink, s: number | ((x: number, y: number) => number), dither = 0.6) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, ink, typeof s === 'number' ? s : s(i, j), dither);
  }
  line(x0: number, y0: number, x1: number, y1: number, ink: Ink, s: number) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, ink, s, 0);
  }
  disc(cx: number, cy: number, r: number, ink: Ink, s: (nx: number, ny: number, d: number) => number, dither = 0.6) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
      if (d <= r) this.set(x, y, ink, s(dx / r, dy / r, d), dither);
    }
  }
  canvas() {
    const c = document.createElement('canvas'); c.width = this.w; c.height = this.h;
    c.getContext('2d')!.putImageData(new ImageData(this.data, this.w, this.h), 0, 0);
    return c;
  }
  texture() { const t = Texture.from(this.canvas(), true); t.source.scaleMode = 'nearest'; return t; }
}

/** Varnished timber; `along` picks the grain direction. */
export const wood = (x: number, y: number, along: 'x' | 'y', tone: number, seed = 1) => {
  const [a, b] = along === 'x' ? [x, y] : [y, x];
  const bend = noise2(a * 0.012, b * 0.05, 9999, seed) * 9;
  const fig = noise2(a * 0.022, (b + bend) * 0.42, 9999, seed + 1), fine = noise2(a * 0.09, b * 1.1, 9999, seed + 2);
  return tone + (fig - 0.5) * 0.3 + (fine - 0.5) * 0.14;
};
export const rngFor = makeRng;
