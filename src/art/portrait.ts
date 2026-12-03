import { clamp, hash, hex } from '../core/util';
import { Paint } from './canvas';
import { bayer, noise2 } from './raster';

export interface Look {
  skin: string; hair: string; coat: string; scarf: string; w: number;
  style: 'bun' | 'short' | 'bald' | 'curly' | 'bob'; beard?: 'full' | 'moustache' | 'stubble'; hat?: 'cap' | 'nurse' | 'brim'; glasses?: number; age?: number;
}
export const FACE = { w: 88, h: 104 };
type C = [number, number, number];

/** Six tones of one colour: cool in the shadows, lamplit at the top. */
const tones = (h: string): C[] => {
  const b = hex(h).map((v) => v * 255) as C, cool: C = [16, 18, 42], warm: C = [255, 214, 150];
  return [0.2, 0.42, 0.66, 0.88, 1.06, 1.22].map((k, i) => b.map((v, n) => { const x = Math.min(255, v * k); return i < 3 ? x + (cool[n] - x) * (0.42 - i * 0.14) : x + (warm[n] - x) * (i - 2) * 0.085; }) as C);
};
const within = (v: number, a: number, b: number) => v >= a && v <= b;

/**
 * A head and shoulders in lamplight from the left, painted in a 88 x 104 space.
 * `zoom` and `cx, cy` let the same face be drawn small and close for the call board.
 */
export function paintPortrait(L: Look, w = FACE.w, h = FACE.h, zoom = 1, cx = 44, cy = 52, blink = false) {
  const p = new Paint(w, h), skin = tones(L.skin), hair = tones(L.hair), coat = tones(L.coat), scarf = tones(L.scarf), wood = tones('#4a2415');
  const rx = 15.5 * L.w, HX = 44, HY = 43, RY = 20.5;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = (i - w / 2 + 0.5) / zoom + cx, y = (j - h / 2 + 0.5) / zoom + cy;
    let ink = wood, s = 0.24 + (noise2(x * 0.12, y * 0.02, 9999, 2) - 0.5) * 0.2 + Math.exp(-((x - 4) ** 2 + (y - 22) ** 2) / 900) * 0.4;
    const put = (c: C[], v: number) => { ink = c; s = v; };
    const jaw = y > HY ? 1 - Math.pow(clamp((y - HY) / RY), 2.1) * 0.2 : 1, hw = rx * jaw, nx = (x - HX) / hw, ny = (y - HY) / RY, head = nx * nx + ny * ny;
    const grain = noise2(x * 0.5, y * 0.14, 9999, 31), curl = noise2(x * 0.42, y * 0.42, 9999, 7), side = -nx * 0.2;

    // hair behind the head
    const back = Math.hypot((x - HX) / (rx + 4), (y - 38) / 21);
    if (L.style === 'bob' && within(y, 20, 67) && Math.abs(x - HX) < (rx + 5) * Math.sqrt(clamp(1 - Math.max(0, (41 - y) / 21) ** 2)) - Math.max(0, y - 58) * 0.5) put(hair, 0.3 + side + (grain - 0.5) * 0.4);
    if (L.style === 'curly' && Math.hypot((x - HX) / (rx + 7), (y - 36) / 23) + (curl - 0.5) * 0.3 < 1) put(hair, 0.28 + side + (curl - 0.5) * 0.7);
    if (L.style === 'bun' && (back < 0.98 || Math.hypot(x - 50, y - 17) < 8.6)) put(hair, 0.34 + side + (grain - 0.5) * 0.35 + (Math.hypot(x - 48, y - 15) < 4 ? 0.2 : 0));
    // neck and clothes
    if (within(x, HX - 7.5 * L.w, HX + 8 * L.w) && within(y, 56, 80)) put(skin, 0.42 - (x - HX) * 0.02 - (y < 68 ? 0.22 : 0));
    const sh = 70 + Math.pow(Math.abs(x - HX) / (33 * L.w), 2.3) * 21;
    if (y > sh + 3) {
      const fold = noise2(x * 0.09, y * 0.07, 9999, 12), lapel = Math.abs(Math.abs(x - HX) - (3 + (y - 76) * 0.42)) < 0.8 && y > 80;
      put(coat, 0.5 - (x - HX) * 0.0105 + (fold - 0.5) * 0.34 - (y < sh + 5 ? -0.16 : 0) - (lapel ? 0.3 : 0));
      if (Math.abs(x - HX) < 1.6 && within((y + 2) % 11, 0, 2.4) && y > 88) put(tones('#c08f3a'), 0.8);
    }
    const wrap = Math.hypot((x - HX) / (14 * L.w + 1), (y - 73) / 7.4); if (wrap < 1 && y > 65) put(scarf, 0.52 - (x - HX) * 0.016 - (Math.abs(Math.sin(y * 0.9 + x * 0.16)) < 0.28 ? 0.24 : 0) - (y < 69 ? 0.15 : 0));
    if (within(x, 47, 55) && within(y, 76, 99) && Math.abs(x - 51) < 4) put(scarf, 0.44 - (x - 51) * 0.05 - (y > 95 && Math.round(x) % 2 ? 0.4 : 0) - (Math.round(y) % 8 < 2 ? 0.12 : 0));
    // ears
    for (const e of [-1, 1]) { const d = Math.hypot((x - HX - e * (rx + 0.6)) / 2.9, (y - 45) / 5); if (d < 1 && L.style !== 'bob') put(skin, (e < 0 ? 0.62 : 0.26) - (d < 0.5 ? 0.22 : 0)); }
    // the head: a lit egg, then features laid on as light and shadow
    if (head < 1) {
      const nz = Math.sqrt(1 - head); let v = 0.2 + 0.58 * clamp(-nx * 0.56 - ny * 0.32 + nz * 0.74);
      const eyeY = 43.5, gap = 7.1 * L.w;
      v -= 0.13 * Math.exp(-(((x - HX) / (gap * 1.45)) ** 4) - ((y - 41) / 3.6) ** 2);                          // brow shadow
      const nr = (y - 41) / 12; if (within(nr, 0, 1)) { const half = 1.1 + nr * 2.2; if (within(x - HX, -half, 0.2)) v += 0.1; if (within(x - HX, 0.2, half + 1.4)) v -= 0.13 + nr * 0.05; }
      if (within(y, 52.6, 54.2) && Math.abs(x - HX - 0.4) < 3.9) v -= 0.16;                                       // under the nose
      if (Math.hypot(x - HX + gap + 0.5, (y - 51) * 1.2) < 4.4) v += 0.06;
      put(skin, v - (y > 60.5 ? 0.07 : 0));
      if (Math.hypot(x - HX + gap + 1, y - 50.5) < 4 && bayer(i, j) < 0.3) ink = tones('#d0705a').map((c, k) => skin[k].map((q, n) => q * 0.62 + c[n] * 0.38) as C);
      if (L.age) { if (Math.abs(y - 31.5 - Math.sin(x * 0.4) * 0.5) < 0.55 && Math.abs(x - HX) < 8) s -= 0.12; if (Math.abs(Math.abs(x - HX) - (4.6 + (y - 52) * 0.36)) < 0.6 && within(y, 52, 59)) s -= 0.15; if (Math.abs(y - 48.6) < 0.5 && within(Math.abs(x - HX), gap - 3, gap + 3)) s -= 0.12; }
      for (const e of [-1, 1]) {
        const ex = x - HX - e * gap, ey = y - eyeY, lid = blink ? 0 : 1 - (ex / 4.2) ** 2;
        if (!blink && Math.abs(ex) < 3.9 && within(ey, -1.7 * lid, 1.5 * lid)) { put(tones('#e6dccb'), e < 0 ? 0.62 : 0.42); if (Math.abs(ex + 0.3) < 1.7) { ink = tones('#2a1a16'); s = 0.2; } if (Math.abs(ex + 1.1) < 0.55 && Math.abs(ey + 0.7) < 0.55) { ink = tones('#fff2d8'); s = 1; } }
        if (Math.abs(ey + (blink ? -0.6 : 1.9 * Math.max(0, lid))) < 0.62 && Math.abs(ex) < 4.3) { ink = tones('#2a1a16'); s = 0.3; }
        if (Math.abs(ey + 5.6 - Math.abs(ex + e * -0.6) * -0.16) < (L.age ? 0.85 : 1.05) && within(ex * e, -4.4, 4.8)) put(hair, L.age ? 0.5 : 0.22);
      }
      const m = (x - HX) / 6.1; if (Math.abs(m) < 1) { const line = 57.2 - m * m * 0.9; if (Math.abs(y - line) < 0.6) { ink = tones('#5a2420'); s = 0.42; } else if (within(y - line, 0.6, 2.5 * (1 - m * m))) { ink = tones(L.skin).map((c) => [c[0] * 0.98, c[1] * 0.8, c[2] * 0.78] as C); s = 0.56 - m * 0.1; } else if (within(y - line, -1.7 * (1 - Math.abs(m)), -0.6)) s -= 0.13; }
      // beards
      const bn = noise2(x * 0.7, y * 0.32, 9999, 19) - 0.5;
      if (L.beard === 'full' && (y > 53.5 + bn * 2 + Math.max(0, 5.5 - Math.abs(x - HX)) * 0.22 || (Math.abs(x - HX) > hw - 3.6 && y > 43)) && !(Math.abs(x - HX) < 4.4 && within(y, 56.4, 59.2))) put(hair, 0.4 + side * 1.2 + bn * 0.6);
      if (L.beard === 'moustache' && within(y, 53 + Math.abs(x - HX) * 0.12, 56.9 + Math.abs(x - HX) * 0.2 + bn) && Math.abs(x - HX) < 9.4) put(hair, 0.62 + side + bn * 0.5);
      if (L.beard === 'stubble' && y > 53 && (hash(Math.round(x) * 7 + Math.round(y) * 331) < 0.4 + (y - 53) * 0.02)) s -= 0.16;
      // hair over the brow
      const line = L.style === 'bald' ? 99 : L.style === 'bob' ? 33.5 - Math.abs(x - 41) * 0.05 + (Math.abs(x - HX) > hw - 3.8 ? 30 : 0) : L.style === 'bun' ? 29 + Math.abs(x - 40) * 0.22 : L.style === 'curly' ? 30 + (curl - 0.5) * 8 + (Math.abs(x - HX) > hw - 2.5 ? 12 : 0) : 28.5 + Math.abs(x - 40) * 0.12 + (Math.abs(x - HX) > hw - 2.4 ? 14 : 0);
      if (L.style !== 'bald' && y < line) put(hair, 0.46 + side * 1.5 - ny * 0.1 + ((L.style === 'curly' ? curl : grain) - 0.5) * 0.5 + (within(y, 25, 28) && x < 44 ? 0.12 : 0));
      if (L.style === 'bald' && (Math.abs(x - HX) > hw - 2.8 && within(y, 33, 47))) put(hair, 0.6 + side + (grain - 0.5) * 0.4);
    } else if (L.beard === 'full' && Math.hypot((x - HX) / (rx * 0.8), (y - 59) / 10.5) < 1 && y > 57) put(hair, 0.3 + side + (noise2(x * 0.7, y * 0.32, 9999, 19) - 0.5) * 0.6);
    if (L.style === 'short' && head >= 1 && Math.hypot((x - HX) / (rx + 1.6), (y - 40) / 21) < 1 && y < 38) put(hair, 0.4 + side + (grain - 0.5) * 0.4);
    // hats
    if (L.hat === 'cap') { const d = Math.hypot((x - HX) / (rx + 5), (y - 30) / 14.5); if (d < 1 && y < 30) put(coat, 0.58 - (x - HX) * 0.018 + (Math.abs((x - HX) % 8) < 0.8 ? -0.16 : 0) - (y > 27 ? 0.12 : 0)); if (within(y, 29.5 + Math.abs(x - 38) * 0.06, 33 + Math.abs(x - 38) * 0.04) && within(x, HX - rx - 8, HX + rx)) put(coat, y < 31 ? 0.66 : 0.12); }
    if (L.hat === 'brim') { if (within(y, 13 + Math.abs(x - HX) * 0.1, 29) && Math.abs(x - HX) < rx - 1 + (y - 13) * 0.14 - (Math.abs(x - HX) < 4 && y < 15 ? 99 : 0)) put(coat, 0.56 - (x - HX) * 0.022 - (within(y, 25, 29) ? 0.34 : 0)); if (Math.abs(y - 30.5 + ((x - HX) / 26) ** 2 * 3) < 1.9 && Math.abs(x - HX) < 26) put(coat, y < 30 ? 0.72 : 0.16); }
    if (L.hat === 'nurse' && within(y, 19 + Math.abs(x - HX) * 0.14, 29.5 - Math.abs(x - HX) * 0.05) && Math.abs(x - HX) < rx + 0.5) put(tones('#dcd9d4'), 0.68 - (x - HX) * 0.018 - (Math.abs(y - 27.5) < 0.6 ? 0.2 : 0));
    if (L.hat === 'nurse' && Math.abs(x - HX) < rx + 0.2 && within(y, 22.6 + Math.abs(x - HX) * 0.04, 24.6 + Math.abs(x - HX) * 0.04)) put(tones('#34548a'), 0.6 - (x - HX) * 0.016);
    // spectacles last, catching the lamp
    if (L.glasses) for (const e of [-1, 1]) { const d = Math.hypot(x - HX - e * 7.1 * L.w, (y - 44) * 1.05); if (Math.abs(d - 5.7) < 0.6) put(tones('#c08f3a'), 0.66 - e * 0.2); else if (d < 5.1 && Math.abs(x - HX - e * 7.1 * L.w + (y - 44) + 3.6) < 0.7) { ink = tones('#fff2d8'); s = 0.7; } if (e > 0 && Math.abs(y - 43.2) < 0.6 && Math.abs(x - HX) < 1.8 * L.w) put(tones('#c08f3a'), 0.6); if (Math.abs(y - 43) < 0.55 && within((x - HX) * e, 12.6 * L.w, rx)) put(tones('#c08f3a'), 0.5); }
    p.rgb(i, j, ink[clamp(Math.floor(clamp(s) * 5 + 0.5 + (bayer(i, j) - 0.5) * 0.55), 0, 5)]);
  }
  return p;
}
