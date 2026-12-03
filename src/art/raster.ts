import { BufferImageSource, Texture } from 'pixi.js';
import { clamp, hash, mod } from '../core/util';

export const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21].map((v) => (v + 0.5) / 64);
export const bayer = (x: number, y: number) => BAYER[(y & 7) * 8 + (x & 7)];

/**
 * An index painting: R = shade along the layer's ramp, G = lit window, B = how readily snow settles.
 * Colour is decided later by the shader from the hour and the weather. Wraps horizontally.
 */
export class IndexMap {
  data: Uint8Array;
  constructor(public w: number, public h: number) { this.data = new Uint8Array(w * h * 4); }

  /** shade 0..1 is dithered to a handful of tones, like ink passes on a woodblock. */
  set(x: number, y: number, shade: number, snow = 0, light = 0, dither = 0.75) {
    y = Math.round(y); x = mod(Math.round(x), this.w);
    if (y < 0 || y >= this.h) return;
    const LV = 7;
    const s = clamp(Math.floor(clamp(shade) * LV + (bayer(x, y) - 0.5) * dither + 0.5) / LV);
    const i = (y * this.w + x) * 4, d = this.data;
    d[i] = s * 255; d[i + 1] = light * 255; d[i + 2] = snow * 255; d[i + 3] = 255;
  }
  /** Pour lamplight over what is already painted; where there is nothing, leave a halo in the air. */
  light(x0: number, y0: number, rx: number, ry: number, amount: number, air = true) {
    for (let y = Math.floor(y0 - ry); y <= y0 + ry; y++) for (let x = Math.floor(x0 - rx); x <= x0 + rx; x++) {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) continue;
      const r = Math.hypot((x - x0) / rx, (y - y0) / ry); if (r >= 1) continue;
      const i = (y * this.w + x) * 4, d = this.data, solid = d[i + 3] > 200;
      if ((!solid && !air) || (solid && d[i + 1] > 180)) continue;
      const add = Math.floor((1 - r) ** 2 * amount * (solid ? 1 : 0.5) * 14 + bayer(x, y)) / 14;
      if (add <= 0) continue;
      d[i + 1] = Math.min(170, d[i + 1] + add * 170);
      if (!solid) d[i + 3] = 128;
    }
  }
  texture() {
    return new Texture({
      source: new BufferImageSource({
        resource: this.data, width: this.w, height: this.h, format: 'rgba8unorm',
        alphaMode: 'no-premultiply-alpha', scaleMode: 'nearest', addressMode: 'repeat',
      }),
    });
  }
}

/** Value noise that repeats every `px` cells in x. */
export const noise2 = (x: number, y: number, px: number, seed: number) => {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const g = (a: number, b: number) => hash(mod(a, px) * 73 + b * 19349 + seed * 8317);
  const a = g(xi, yi), b = g(xi + 1, yi), c = g(xi, yi + 1), d = g(xi + 1, yi + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};
