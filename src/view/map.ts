import { INK, Paint } from '../art/canvas';
import { bayer, noise2 } from '../art/raster';
import { content, type TrackSpec } from '../core/content';
import type { Ride } from '../core/ride';
import { save } from '../core/save';
import { clamp, hash, makeRng, smooth, snap } from '../core/util';
import { world } from '../core/world';
import type { Layout } from './cabin';

const M = content.map, [W, H] = M.size;
const INKY = [58, 38, 30], WATER = [74, 92, 104], RAIL = [126, 34, 28];
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });

const fbm = (x: number, y: number, seed: number) => { let s = 0, a = 0.5; for (let o = 0; o < 4; o++) { s += a * noise2(x, y, 99999, seed + o); x *= 2.1; y *= 2.1; a *= 0.5; } return s / 0.9375; };
/** Above zero is dry land. */
export const land = (x: number, y: number) => {
  const L = M.land, dx = (x - L.cx) / L.rx, dy = (y - L.cy) / L.ry;
  return 1 - (dx * dx + dy * dy) ** 0.9 + (fbm(x * 0.022, y * 0.022, L.seed) - 0.5) * 1.15;
};

type Dot = (x: number, y: number, a?: number, c?: number[]) => void;
/** Little pen drawings, a few strokes each. */
const glyphs: Record<string, (d: Dot, x: number, y: number, r: () => number) => void> = {
  pine: (d, x, y) => { for (let j = 0; j < 7; j++) { const w = Math.floor((j % 4) * 0.8 + j * 0.25); for (let i = -w; i <= w; i++) if (i === -w || i === w || i > 0) d(x + i, y - 7 + j, i > 0 ? 0.55 : 0.85); } d(x, y); },
  peak: (d, x, y, r) => { const h = 9 + r() * 8; for (let j = 0; j < h; j++) { const w = j * 0.82; d(x - w, y - h + j, 0.85); d(x + w + (j % 3 === 0 ? 1 : 0), y - h + j, 0.9); for (let i = 1; i < w; i += 1) if ((i + j) % 3 === 0 && j > 2) d(x + i, y - h + j, 0.6); } },
  town: (d, x, y, r) => { const w = 4 + Math.floor(r() * 3), h = 4 + Math.floor(r() * 4); for (let i = 0; i <= w; i++) { d(x + i, y); if (i === 0 || i === w) for (let j = 0; j < h; j++) d(x + i, y - j); } for (let i = -1; i <= w + 1; i++) d(x + i, y - h - Math.min(i + 1, w + 1 - i) * 0.8, 0.9); d(x + w / 2, y - 2, 1, [196, 128, 40]); },
  dune: (d, x, y, r) => { const w = 8 + r() * 8; for (let i = 0; i < w; i++) { const u = i / w; d(x + i, y - Math.sin(u * 3.14) * 3.4, 0.7); if (u > 0.5 && i % 2) d(x + i, y - Math.sin(u * 3.14) * 3.4 + 2, 0.4); } },
  arch: (d, x, y) => { for (let i = 0; i <= 14; i++) { d(x + i, y - 8); d(x + i, y - 10, 0.5); } for (const o of [0, 7]) for (let a = 0; a <= 3.15; a += 0.25) d(x + o + 3.5 - Math.cos(a) * 3, y - 2 - Math.sin(a) * 4, 0.8); for (const o of [0, 7, 14]) for (let j = 0; j < 8; j++) d(x + o, y - j, 0.8); },
  reed: (d, x, y) => { for (const i of [-2, 0, 2]) for (let j = 0; j < 4 - Math.abs(i) * 0.5; j++) d(x + i, y - j, 0.6); for (let i = -4; i <= 4; i++) if (i % 3) d(x + i, y + 1, 0.4); },
};

/** The whole sheet as the cartographer left it, before any fog. */
const drawSheet = () => {
  const p = new Paint(W, H), dot: Dot = (x, y, a = 0.8, c = INKY) => { if (x > 8 && y > 8 && x < W - 9 && y < H - 9) p.rgb(x, y, c, a); };
  const field = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) field[y * W + x] = land(x, y);
  const F = (x: number, y: number) => field[clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const fx = Math.min(Math.abs((x % 115) - 0.5), 9), fy = Math.min(Math.abs((y % 100) - 0.5), 9), v = F(x, y), e = Math.min(x, y, W - 1 - x, H - 1 - y);
    let s = 0.77 + (hash(x * 3 + y * 7121) - 0.5) * 0.07 + (fbm(x * 0.03, y * 0.03, 60) - 0.5) * 0.2 - (fx < 1 && x > 5 ? 0.12 : fx < 3 ? -0.035 : 0) - (fy < 1 && y > 5 ? 0.12 : fy < 3 ? -0.035 : 0) - (v < 0 ? 0.09 : 0) - Math.max(0, 8 - e) * 0.035;
    if (v > 0 && v < 0.07) s += 0.07;
    p.set(x, y, INK.paper, s, 0.35);
    if (v < 0) { const band = -v; for (const [at, a] of [[0.045, 0.5], [0.11, 0.34], [0.2, 0.2]]) if (Math.abs(band - at) < 0.0075 && noise2(x * 0.09, y * 0.09, 99999, 8) > 0.32) dot(x, y, a, WATER); }
    if (v > 0 !== F(x + 1, y) > 0 || v > 0 !== F(x, y + 1) > 0) { dot(x, y, 0.95); dot(x + 1, y, 0.45); }
    if (e === 5 || e === 7) p.rgb(x, y, INKY, e === 5 ? 0.7 : 0.35);
  }
  const rng = makeRng(M.land.seed * 31), keep: [number, number, number][] = [];
  for (const t of M.tracks) for (const [x, y] of world.curve(t)) keep.push([x, y, 9]);
  for (const n of M.nodes) keep.push([n.x + (n.label === 'w' ? -26 : 26), n.y, 17], [n.x + (n.label === 'w' ? -48 : 48), n.y, 12]);
  for (const r of M.regions) if (r.label) keep.push([r.label[0] - 18, r.label[1], 15], [r.label[0] + 18, r.label[1], 15]);
  const marks: { x: number; y: number; g: string }[] = [];
  for (const r of M.regions) for (let i = 0, tries = 0; i < r.count && tries < r.count * 30; tries++) {
    const a = rng() * 6.283, q = Math.sqrt(rng()) * r.r, x = r.x + Math.cos(a) * q * 1.15, y = r.y + Math.sin(a) * q * 0.85, gap = r.glyph === 'peak' || r.glyph === 'arch' ? 13 : r.glyph === 'dune' ? 10 : 7;
    if (F(x, y) < 0.1 || F(x + 8, y) < 0.08 || keep.some(([kx, ky, kr]) => Math.hypot(kx - x, (ky - y) * 1.2) < kr + gap * 0.3) || marks.some((m) => Math.hypot(m.x - x, (m.y - y) * 1.4) < gap)) continue;
    marks.push({ x, y, g: r.glyph }); i++;
  }
  for (const m of marks.sort((a, b) => a.y - b.y)) glyphs[m.g]?.((x, y, a, c) => dot(Math.round(x), Math.round(y), a, c), Math.round(m.x), Math.round(m.y), rng);
  const cx = W - 44, cy = H - 46;                                                                  // compass
  for (let a = 0; a < 16; a++) { const t = (a / 16) * 6.283, l = a % 4 === 0 ? 20 : a % 2 === 0 ? 12 : 5; for (let i = a % 2 ? 8 : 2; i < l; i++) dot(cx + Math.sin(t) * i, cy - Math.cos(t) * i, a % 4 ? 0.5 : 0.9, a === 0 ? RAIL : INKY); }
  for (let t = 0; t < 6.28; t += 0.07) { dot(cx + Math.cos(t) * 14, cy + Math.sin(t) * 14, 0.6); dot(cx + Math.cos(t) * 16, cy + Math.sin(t) * 16, 0.3); }
  return p;
};

/** The continent on paper. Fog lies over everything the train has not yet passed. */
export class MapSheet {
  private btn = el('button', 'spot press'); private card = el('div', 'drawer-card', 'map');
  private dlg = el('dialog', 'chart'); private canvas = el('canvas', 'p'); private labels = el('div', 'names'); private pin = el('canvas', 'p pin');
  private sheet: Paint | null = null;

  constructor(host: HTMLElement, private ride: Ride, private snd: { open: () => void; close: () => void }) {
    this.btn.type = 'button'; this.btn.setAttribute('aria-label', 'Map drawer'); this.btn.addEventListener('click', () => this.open());
    const d = this.dlg, title = el('h2', 'title', M.title), close = el('button', 'ribbon');
    title.id = 'chart-title'; d.setAttribute('closedby', 'any'); d.setAttribute('aria-labelledby', title.id);
    close.type = 'button'; close.setAttribute('aria-label', 'Fold the map away'); close.addEventListener('click', () => d.close());
    this.canvas.width = W; this.canvas.height = H;
    const p = new Paint(9, 13); for (let y = 5; y < 13; y++) p.set(4, y, INK.silver, 0.5, 0); p.disc(4, 4, 4, INK.red, (nx, ny) => 0.6 - (nx + ny) * 0.4);
    this.pin.width = 9; this.pin.height = 13; this.pin.getContext('2d')!.putImageData(new ImageData(p.data, 9, 13), 0, 0);
    d.append(this.canvas, title, this.labels, this.pin, close);
    if (!('closedBy' in HTMLDialogElement.prototype)) d.addEventListener('click', (e) => {      // Safari and older WebViews
      const r = d.getBoundingClientRect();
      if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
    });
    d.addEventListener('close', () => this.snd.close());
    host.append(this.card, this.btn, d);
  }
  place(L: Layout, k: number) {
    const put = (n: HTMLElement, x: number, y: number, w: number, h: number) => Object.assign(n.style, { left: `${x * k}px`, top: `${y * k}px`, width: `${w * k}px`, height: `${h * k}px` });
    put(this.btn, L.map.x, L.map.y, L.map.w, L.map.h); put(this.card, L.map.x, L.map.y + 5.5, L.map.w, 10);
    this.dlg.style.setProperty('--m', `${snap(Math.min(k * 1.5, (innerWidth - 24) / W, (innerHeight - 40) / H))}px`);
  }
  get isOpen() { return this.dlg.open; }
  private open() { this.draw(); this.follow(); this.dlg.showModal(); this.snd.open(); }

  /** Keep the pin with the train, and the fog lifting, while the map lies open. */
  follow() {
    const { ride } = this, t = ride.track, u = ride.from === t.a ? ride.along : 1 - ride.along, [x, y] = world.at(t, u);
    Object.assign(this.pin.style, { left: `calc(var(--m) * ${(x - 4).toFixed(2)})`, top: `calc(var(--m) * ${(y - 12).toFixed(2)})` });
  }
  draw() {
    this.sheet ??= drawSheet();
    const p = new Paint(W, H); p.data.set(this.sheet.data);
    const seen = new Float32Array(W * H), R = 30;
    const lift = (cx: number, cy: number, r = R) => { for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(H, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(W, cx + r); x++) { const v = 1 - Math.hypot(x - cx, y - cy) / r, i = y * W + x; if (v > seen[i]) seen[i] = v; } };
    const all = new URLSearchParams(location.search).get('fog') === 'off', ridden = (t: TrackSpec, u: number) => { const e = save.data.explored[t.id]; if (all) return true; return !!e && ((e.a > 0 && u <= e.a) || (e.b > 0 && 1 - u <= e.b)); };
    for (const t of M.tracks) {
      let last: [number, number] | null = null;
      for (let s = 0; s <= 260; s++) {
        const u = s / 260; if (!ridden(t, u)) { last = null; continue; }
        const [x, y] = world.at(t, u); if (s % 10 === 0) lift(x, y);
        const wob = (noise2(u * 14, 3, 9999, t.id.length) - 0.5) * 0.9;                              // a hand, not a ruler
        p.rgb(x, y + wob, RAIL, 0.95); p.rgb(x, y + wob + 1, RAIL, 0.4);
        if (last && s % 10 === 0) { const dx = x - last[0], dy = y - last[1], l = Math.hypot(dx, dy) || 1; for (let i = -2.5; i <= 2.5; i++) p.rgb(x - (dy / l) * i, y + (dx / l) * i, RAIL, 0.75); }
        last = [x, y];
      }
    }
    this.labels.replaceChildren();
    for (const n of M.nodes) {
      const been = all || (n.kind === 'station' ? !!save.data.stubs[n.id] : world.exits(n.id, null).some((t) => ridden(t, t.a === n.id ? 0 : 1)));
      if (!been) continue;
      lift(n.x, n.y, 36); lift(n.x + (n.label === 'w' ? -26 : 26), n.y, 30);
      const r = n.kind === 'station' ? 3.4 : 2.4;
      for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = n.kind === 'station' ? Math.hypot(x, y) : (Math.abs(x) + Math.abs(y)) * 0.8; if (d <= r) p.rgb(n.x + x, n.y + y, d > r - 1.3 ? INKY : [246, 234, 200]); }
      const l = el('span', `town ${n.label} ${n.kind}`, world.place(n.id).name); l.style.left = `calc(var(--m) * ${n.x + (n.label === 'w' ? -7 : 7)})`; l.style.top = `calc(var(--m) * ${n.y})`; this.labels.append(l);
    }
    for (const r of M.regions) if (r.label && M.tracks.some((t) => t.line === r.line && save.data.explored[t.id])) {
      const [x, y] = r.label, l = el('span', 'region', r.name); lift(x, y, 38); lift(x - 14, y, 30); lift(x + 14, y, 30);
      l.style.left = `calc(var(--m) * ${x})`; l.style.top = `calc(var(--m) * ${y})`; this.labels.append(l);
    }
    if (new URLSearchParams(location.search).get('fog') === 'off') { this.canvas.getContext('2d')!.putImageData(new ImageData(p.data, W, H), 0, 0); return; }   // for drawing new country
    // the fog itself: banked, curling, thinning raggedly where the train has been
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (Math.min(x, y, W - 1 - x, H - 1 - y) < 8) continue;
      const warp = fbm(x * 0.02, y * 0.03, 80) * 5, n = fbm(x * 0.028 + warp, y * 0.05 + warp * 0.6, 90);
      const open = smooth((seen[y * W + x] + (n - 0.5) * 0.5 - 0.04) / 0.3), a = clamp((1 - open) * (0.82 + n * 0.4));
      const q = Math.floor(a * 7 + bayer(x, y)) / 7; if (q <= 0) continue;
      const curl = Math.abs(((n * 9) % 1) - 0.5) < 0.055 ? -20 : 0, v = Math.floor((n - 0.5) * 9 + bayer(x, y)) * 5;
      p.rgb(x, y, [209 + v + curl, 208 + v + curl, 203 + v + curl], Math.min(0.985, q));
    }
    this.canvas.getContext('2d')!.putImageData(new ImageData(p.data, W, H), 0, 0);
  }
}
