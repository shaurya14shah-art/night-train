import { content, type DecorSpec } from '../core/content';
import { hex } from '../core/util';
import { INK, Paint } from './canvas';

const cache = new Map<string, Paint>();
const textArt = (d: DecorSpec) => {
  const p = new Paint(d.art[0].length, d.art.length), ink = Object.fromEntries(Object.entries(d.ink).map(([k, v]) => [k, hex(v).map((c) => c * 255)]));
  d.art.forEach((row, y) => [...row].forEach((c, x) => ink[c] && p.rgb(x, y, ink[c]))); return p;
};
/** A journal sketch at half size, behind glass. */
const print = (id: string) => {
  const s = content.sightings.find((x) => x.id === id)!, w = 64, h = 46, p = new Paint(w, h), tone: Record<string, number> = { '.': 0.95, '-': 0.78, s: 0.82, '+': 0.36, '#': 0.06, '*': 0.6 };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y);
    if (e < 4) { p.set(x, y, INK.wood, 0.82 - e * 0.14 - (x + y) * 0.003); continue; }
    const i = x - 4, j = y - 4; let v = 0, warm = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const c = s.sketch[j * 2 + b]?.[i * 2 + a] ?? '.'; v += tone[c] / 4; if (c === '*') warm++; }
    if (warm > 1) p.set(x, y, INK.tea, 0.85, 0); else p.set(x, y, INK.paper, v < 0.7 ? v * 0.5 : v, 0.1);
  }
  return p;
};
export const PRINT = 'print:';
export const decorPaint = (id: string): Paint => { let p = cache.get(id); if (!p) cache.set(id, (p = id.startsWith(PRINT) ? print(id.slice(PRINT.length)) : textArt(content.decor.find((d) => d.id === id)!))); return p; };
/** Fitted into 30 x 30 by dropping whole rows, never by blurring. */
export const decorIcon = (id: string, box = 30) => {
  const a = decorPaint(id), k = Math.max(1, Math.ceil(Math.max(a.w, a.h) / box)), w = Math.floor(a.w / k), h = Math.floor(a.h / k), p = new Paint(box, box), ox = Math.floor((box - w) / 2), oy = Math.floor((box - h) / 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let n = 0; const c = [0, 0, 0]; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const q = ((y * k + j) * a.w + x * k + i) * 4; if (a.data[q + 3]) { n++; for (let z = 0; z < 3; z++) c[z] += a.data[q + z]; } } if (n * 2 >= k * k) p.rgb(ox + x, oy + y, c.map((v) => v / n)); }
  return p.canvas();
};
