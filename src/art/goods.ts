import { content } from '../core/content';
import type { Coupler, Signal, Wagon } from '../core/smallhours';
import { clamp, hash, hex } from '../core/util';
import { INK, Paint, type Ink } from './canvas';

const rgb = (h: string) => hex(h).map((v) => v * 255) as [number, number, number];
export const inkOf = (c: string[]): Ink => c.map(rgb);
const ramp = (h: string): Ink => [0.3, 0.55, 0.8, 1.05, 1.3, 1.6].map((k) => rgb(h).map((v) => Math.min(255, v * k + (k > 1 ? 10 : 0))) as [number, number, number]);

/** The shape a ticket punch cuts. */
export function bite(dx: number, dy: number, die?: string): boolean {
  const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
  if (die === 'punch-star') return r < 3.9 + 2.9 * Math.cos(5 * (a + Math.PI / 2));
  if (die === 'punch-key') return (Math.hypot(dx + 3.4, dy) < 3.1 && Math.hypot(dx + 3.6, dy) > 1.2) || (Math.abs(dy) < 1 && dx > -1 && dx < 6.4) || (dy > 0 && dy < 3.6 && (Math.abs(dx - 3) < 0.8 || Math.abs(dx - 5.6) < 0.8));
  if (die === 'punch-moth') return (Math.abs(dx) < 0.9 && Math.abs(dy) < 4.6) || (Math.hypot((Math.abs(dx) - 3.5) / 1.25, dy + 1.7) < 2.7) || (Math.hypot(Math.abs(dx) - 2.6, dy - 2.7) < 2);
  return r < 6.2 && Math.hypot(dx - 3.1, dy + 1.6) > 5;
}

/** A wagon in profile, 40 x 22, buffers at both ends. */
export function drawWagon(p: Paint, x: number, y: number, w: Wagon) {
  const c = ramp(w.paint), t = w.top, B = y + 18, box = (a: number, b: number, ww: number, h: number, ink: Ink, s: number | ((i: number, j: number) => number)) => p.rect(x + a, y + b, ww, h, ink, s, 0.3);
  box(2, 15, 36, 2, INK.wood, (_i, j) => (j ? 0 : 0.3)); box(0, 14, 2, 2, INK.silver, 0.5); box(38, 14, 2, 2, INK.silver, 0.4);
  for (const k of [8, 14, 26, 32]) { p.disc(x + k, B, 2.7, INK.silver, (_a, _b, d) => (d > 1.7 ? 0.28 : 0.06), 0); p.set(x + k, B, INK.brass, 0.7, 0); }
  if (t === 'coal') { box(3, 8, 34, 7, c, (i, j) => 0.5 - j * 0.04 - (i % 7 === 0 ? 0.2 : 0)); for (let i = 0; i < 32; i++) { const h = 2 + Math.sin(i * 0.1) * 3.4 + hash(i * 7) * 2; for (let j = 0; j < h; j++) p.set(x + 4 + i, y + 7 - j, INK.silver, hash(i * 31 + j * 7) * 0.35, 0); } return; }
  if (t === 'bars') { box(3, 4, 34, 2, c, 0.8); box(3, 12, 34, 3, c, 0.45); box(3, 6, 34, 6, INK.wood, 0.05); for (let i = 3; i < 37; i += 3) box(i, 6, 1, 6, INK.brass, 0.6); box(13, 8, 8, 4, INK.tea, 0.55); box(19, 6, 4, 3, INK.tea, 0.7); return; }
  box(3, 5, 34, 10, c, (i, j) => 0.56 - j * 0.03 + (j === 1 ? 0.16 : 0) - (i === 0 || i === 33 ? 0.2 : 0)); box(2, 3, 36, 2, c, (_i, j) => (j ? 0.12 : 0.92));
  if (t === 'van') { box(15, 6, 10, 9, c, (i, j) => (i === 0 || i === 9 || j === 0 ? 0.18 : 0.72 - (i % 3) * 0.06)); box(6, 8, 4, 3, INK.tea, 0.85); box(30, 8, 4, 3, INK.tea, 0.85); }
  else if (t === 'glass') { box(8, 0, 24, 3, INK.silver, 0.85); for (let i = 5; i < 35; i += 5) box(i, 6, 4, 6, INK.silver, (_a, j) => 0.94 - j * 0.07); }
  else { for (let i = 6; i < 34; i += 6) box(i, 7, 4, 4, INK.tea, (_a, j) => 0.96 - j * 0.08); box(10, 2, 20, 1, c, 0.5); }
  if (t === 'lamp') { box(18, -1, 4, 4, INK.tea, 1); box(17, -2, 6, 1, INK.brass, 0.8); }
}
export function drawEngine(p: Paint, x: number, y: number) {
  const b = (a: number, c: number, w: number, h: number, ink: Ink, s: number | ((i: number, j: number) => number)) => p.rect(x + a, y + c, w, h, ink, s, 0.3), G = ramp('#274438');
  b(2, 4, 12, 14, G, (i, j) => 0.6 - i * 0.02 - j * 0.02); b(1, 2, 14, 2, G, (_i, j) => (j ? 0.1 : 0.9)); b(4, 6, 6, 5, INK.tea, 0.95); b(14, 8, 25, 9, G, (_i, j) => 0.82 - j * 0.08); b(20, 8, 1, 9, INK.brass, 0.7); b(29, 8, 1, 9, INK.brass, 0.7);
  b(33, 2, 4, 6, G, 0.4); b(32, 1, 6, 1, INK.brass, 0.85); p.disc(x + 25, y + 7, 2.4, INK.brass, (nx, ny) => 0.7 - (nx + ny) * 0.3, 0); b(39, 9, 2, 7, INK.silver, 0.2); p.disc(x + 41, y + 8, 1.5, INK.tea, () => 1, 0);
  for (const [k, r] of [[8, 4.2], [18, 4.2], [28, 4.2], [37, 2.5]]) { p.disc(x + k, y + 20 - (r > 3 ? 1 : -0.6), r, INK.red, (_a, _b, d) => (d > r - 1.2 ? 0.5 : 0.18), 0); p.set(x + k, y + 19, INK.brass, 0.9, 0); } b(8, 19, 21, 1, INK.silver, 0.8);
}
export const CARD = { w: 47, h: 66 };
const TAB: Record<Coupler | 'unknown', string[]> = {
  hook: ['..#.', '..#.', '..#.', '..#.', '#.#.', '#.#.', '.#..'], chain: ['.##.', '#..#', '#..#', '.##.', '#..#', '#..#', '.##.'],
  buffer: ['####', '.##.', '.##.', '.##.', '.##.', '.##.', '####'], unknown: ['....', '.##.', '...#', '..#.', '.#..', '....', '.#..'],
};
const TABINK: Record<Coupler | 'unknown', Ink> = { hook: INK.brass, chain: INK.silver, buffer: INK.red, unknown: INK.paper };
/** A coupling tab on the card's edge: what this end of the wagon will hook on to. */
const tab = (p: Paint, x: number, c: Coupler | 'unknown') => { p.rect(x, 9, 6, 11, INK.wood, (i, j) => (Math.min(i, j, 5 - i, 10 - j) === 0 ? 0.05 : 0.2)); TAB[c].forEach((row, j) => [...row].forEach((ch, i) => ch === '#' && p.set(x + 1 + i, 11 + j, TABINK[c], 0.82, 0))); };
/** Signals are played, not coupled: a lamp on a post, on a dark card. */
export function signalCard(s: Signal) {
  const p = new Paint(CARD.w, CARD.h), lamp = hex(s.lamp).map((v) => v * 255);
  for (let y = 0; y < CARD.h; y++) for (let x = 0; x < CARD.w; x++) { const e = Math.min(x, y, CARD.w - 1 - x, CARD.h - 1 - y), k = Math.min(x, CARD.w - 1 - x) + Math.min(y, CARD.h - 1 - y); if (k < 2) continue; if (y < 30 && e > 2) { p.rgb(x, y, [14 + y * 0.6, 20 + y * 0.6, 34 + y]); continue; } p.set(x, y, INK.enamel, 0.8 + (hash(x * 5 + y * 977) - 0.5) * 0.06 - (e === 0 ? 0.5 : 0), 0.3); if (e === 2 && y > 30) p.rgb(x, y, lamp, 0.4); }
  p.rect(22, 9, 3, 19, INK.silver, (i) => 0.6 - i * 0.2); p.rect(17, 6, 13, 9, INK.wood, (i, j) => (Math.min(i, j, 12 - i, 8 - j) === 0 ? 0.3 : 0.05)); p.disc(23.5, 10.5, 2.8, INK.paper, () => 1, 0);
  for (let y = 0; y < 30; y++) for (let x = 3; x < 44; x++) { const d = Math.hypot(x - 23.5, y - 10.5); if (d < 2.8) p.rgb(x, y, lamp); else if (d < 12 && hash(x * 7 + y * 13) < (12 - d) / 24) p.rgb(x, y, lamp, 0.35); }
  for (let i = 0; i < (s.rare ?? 0); i++) p.disc(6 + i * 4, 6, 1.5, INK.brass, () => 0.9, 0);
  return p.canvas();
}
export function wagonCard(w: Wagon, couple?: [Coupler, Coupler] | null, gilt = 0) {
  const p = new Paint(CARD.w, CARD.h), c = ramp(w.paint), rare = w.rare ?? 0;
  for (let y = 0; y < CARD.h; y++) for (let x = 0; x < CARD.w; x++) {
    const e = Math.min(x, y, CARD.w - 1 - x, CARD.h - 1 - y), k = Math.min(x, CARD.w - 1 - x) + Math.min(y, CARD.h - 1 - y); if (k < 2) continue;
    if (y > 2 && y < 30 && e > 2) { const t = (y - 3) / 27; p.rgb(x, y, rare === 3 ? [58 - t * 22, 34 + t * 8, 74 + t * 30] : rare === 2 ? [26 + t * 40, 52 + t * 48, 82 + t * 30] : [22 + t * 70, 32 + t * 46, 70 + t * 26]); if (hash(x * 31 + y * 977 + rare) > 0.975 && t < 0.6) p.rgb(x, y, [240, 232, 205]); continue; }
    p.set(x, y, INK.paper, 0.84 + (hash(x * 5 + y * 977) - 0.5) * 0.07 - (e === 0 ? 0.42 : 0), 0.3); if (e === 2 && y > 30) p.rgb(x, y, c[1], 0.35);
  }
  p.rect(3, 27, 41, 1, INK.silver, 0.65, 0); p.rect(3, 28, 41, 2, INK.wood, (i) => (i % 4 < 2 ? 0.3 : 0.02), 0);
  drawWagon(p, 4, 7, w); for (let i = 0; i < rare; i++) p.disc(6 + i * 4, 6, 1.5, INK.brass, () => 0.9, 0);
  if (couple !== undefined) { tab(p, 0, couple?.[0] ?? 'unknown'); tab(p, CARD.w - 6, couple?.[1] ?? 'unknown'); }
  if (gilt) for (let y = 0; y < CARD.h; y++) for (let x = 0; x < CARD.w; x++) { const e = Math.min(x, y, CARD.w - 1 - x, CARD.h - 1 - y); if ((e === 0 || e === 1) && Math.min(x, CARD.w - 1 - x) + Math.min(y, CARD.h - 1 - y) > 1) p.set(x, y, INK.brass, e ? 0.55 : 0.95); }
  return p.canvas();
}

/** A 30 x 30 picture of anything Moth sells. */
export function icon(id: string) {
  const p = new Paint(30, 30), g = content.market.goods.find((x) => x.id === id), c = content.market.charms.find((x) => x.id === id), k = c?.icon;
  if (g?.ramp) for (let y = 3; y < 27; y++) for (let x = 4; x < 26; x++) { const edge = y > 23 + Math.sin(x) * 1.4; if (!edge) p.set(x, y, inkOf(g.ramp), 0.4 + Math.sin(x * 1.15 + y * 0.05) * 0.3 + (y < 5 ? -0.2 : 0)); if (y === 3) p.set(x, y, INK.brass, 0.85); }
  if (g?.shade) { for (let y = 4; y < 18; y++) { const r = 4 + (y - 4) * 0.55; for (let x = -r; x <= r; x++) p.set(15 + x, y, inkOf(g.shade), 0.95 - Math.abs(x / r) * 0.5 - Math.abs(y - 12) * 0.02); } p.rect(14, 18, 3, 7, INK.brass, 0.7); p.rect(10, 25, 11, 2, INK.brass, 0.6); }
  if (g?.kind === 'punch') { p.rect(3, 3, 24, 24, INK.paper, (i, j) => (Math.min(i, j, 23 - i, 23 - j) === 0 ? 0.4 : 0.78)); for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) if (bite((x - 15) / 1.5, (y - 15) / 1.5, id)) p.set(x, y, INK.wood, 0.04, 0); }
  if (g?.kind === 'tip') for (let y = -8; y <= 8; y++) for (let x = -13; x <= 13; x++) { const lid = 7.5 * (1 - (x / 13) ** 2); if (Math.abs(y) <= lid) p.set(15 + x, 15 + y, Math.hypot(x, y) < 5 ? INK.tea : INK.enamel, Math.hypot(x, y) < 2.2 ? 0 : Math.hypot(x, y) < 5 ? 0.75 - y * 0.05 : lid - Math.abs(y) < 1.2 ? 0.1 : 0.75, 0); }
  if (g?.wagon) { const w = content.market.wagons.find((x) => x.id === g.wagon)!, q = new Paint(40, 24); drawWagon(q, 0, 3, w); for (let y = 0; y < 24; y++) for (let x = 0; x < 30; x++) { const i = (y * 40 + x + 5) * 4; if (q.data[i + 3]) p.rgb(x, y + 4, [q.data[i], q.data[i + 1], q.data[i + 2]]); } }
  if (k === 'foot') for (let y = 3; y < 27; y++) { const t = (y - 3) / 24, r = 3.2 + Math.sin(t * 3) * 1.6 + (t > 0.75 ? 1.6 : 0); for (let x = -r; x <= r; x++) p.set(16 - t * 4 + x, y, y < 7 ? INK.brass : INK.rope, 0.68 - (x / r) * 0.25 + (hash(x * 7 + y * 31) - 0.5) * 0.3); }
  if (k === 'link') for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) for (const [cx, cy] of [[11, 11], [19, 19]]) { const d = Math.hypot(x - cx, y - cy); if (d > 4.6 && d < 8) p.set(x, y, INK.silver, 0.6 - (x + y - cx - cy) * 0.035); }
  if (k === 'whistle') { p.rect(4, 9, 17, 7, INK.brass, (_i, j) => 0.85 - j * 0.09); p.disc(20, 17, 7, INK.brass, (nx, ny) => 0.6 - (nx + ny) * 0.3); p.disc(20, 17, 2.4, INK.wood, () => 0, 0); p.rect(10, 9, 3, 3, INK.wood, 0); p.line(17, 11, 23, 22, INK.wood, 0.05); }
  if (k === 'paper') { p.rect(6, 3, 18, 24, INK.paper, (i, j) => (Math.min(i, j, 17 - i, 23 - j) === 0 ? 0.4 : j % 4 === 2 && i > 2 && i < 15 - (hash(j) > 0.5 ? 4 : 0) ? 0.2 : 0.8)); p.disc(19, 22, 3.4, INK.red, () => 0.5, 0); }
  if (k === 'ember') { p.disc(15, 18, 9, INK.silver, (nx, ny) => 0.16 + (hash(Math.round(nx * 9) * 7 + Math.round(ny * 9) * 31) - 0.5) * 0.2); for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) { const d = Math.hypot(x - 15, y - 18); if (d < 8 && Math.abs(Math.sin(x * 0.9 + Math.sin(y) * 1.3) + Math.cos(y * 0.8)) < 0.34) p.set(x, y, INK.tea, clamp(1.05 - d * 0.05), 0); } p.set(13, 5, INK.tea, 0.9, 0); p.set(18, 3, INK.tea, 0.7, 0); p.set(16, 7, INK.tea, 1, 0); }
  return p.canvas();
}
