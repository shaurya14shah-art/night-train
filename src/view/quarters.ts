import { INK, Paint, wood, type Ink } from '../art/canvas';
import { decorIcon, decorPaint } from '../art/decor';
import { inkOf } from '../art/goods';
import { bayer } from '../art/raster';
import { content } from '../core/content';
import { PLANKS, ROOM, firstFree, put, settleAt, things, unseen, type Thing } from '../core/decor';
import { worn } from '../core/market';
import { save } from '../core/save';
import { hash, snap } from '../core/util';
import type { Layout } from './cabin';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const btn = (cls: string, label: string) => { const b = el('button', cls); b.type = 'button'; b.setAttribute('aria-label', label); return b; };
const px = (v: number) => `calc(var(--r) * ${v})`;

const keyPaint = () => {
  const p = new Paint(40, 26); p.disc(20, 4, 2.4, INK.brass, (nx, ny) => 0.6 - (nx + ny) * 0.3, 0); p.line(20, 5, 20, 8, INK.rope, 0.8);
  for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.hypot(x, y); if (d < 4.4 && d > 2) p.set(11 + x, 13 + y, INK.brass, 0.7 - (x + y) * 0.05, 0); }
  p.rect(10, 17, 3, 8, INK.brass, (i) => 0.85 - i * 0.2); p.rect(13, 21, 3, 1, INK.brass, 0.7); p.rect(13, 23, 3, 1, INK.brass, 0.6); p.line(13, 10, 20, 7, INK.rope, 0.6); p.line(20, 7, 25, 9, INK.rope, 0.6);
  p.rect(20, 9, 18, 14, INK.wood, (i, j) => { const e = Math.min(i, j, 17 - i, 13 - j); return e === 0 ? 0.15 : 0.66 + (hash(i * 7 + j * 31) - 0.5) * 0.12 - j * 0.01; }); p.disc(24, 12, 1, INK.wood, () => 0, 0); return p.canvas();
};
const roomPaint = (velvet: Ink) => {
  const { w, h, hole: H } = ROOM, p = new Paint(w, h);
  for (let y = 0; y < 246; y++) for (let x = 0; x < w; x++) {
    const inHole = x >= H.x && x < H.x + H.w && y >= H.y && y < H.y + H.h; if (inHole) continue;
    const e = Math.min(x, y, w - 1 - x), glow = Math.exp(-(((x - 172) / 170) ** 2) - ((y - 40) / 130) ** 2) * 0.16;
    if (y < 190) {
      const f = Math.min(x - H.x + 5, H.x + H.w + 4 - x), g = Math.min(y - H.y + 5, H.y + H.h + 4 - y), q = Math.min(f, g);
      if (q >= 0) { p.set(x, y, q > 3 ? INK.brass : INK.wood, q > 3 ? (y < H.y || x < H.x ? 0.4 : 0.8) : 0.5 + Math.sin((q / 3) * 2) * 0.16); continue; }
      const dado = y > 150; let s = dado ? wood(x, y, 'y', 0.3, 91) + glow - (x % 26 === 0 ? 0.2 : x % 26 === 1 ? -0.1 : 0) : 0.27 + glow + (Math.abs((x % 18) - 9) + Math.abs((y % 22) - 11) * 0.9 < 4 ? 0.13 : 0) + (hash(x * 7 + y * 911) - 0.5) * 0.05;
      if (y < 5) s = 0.6 - y * 0.1; if (y === 150) s = 0.85; if (y === 149 || y === 151) s = 0.5; if (y > 184) s = 0.5 - (y - 184) * 0.05; if (e === 0) s = 0; p.set(x, y, dado || y < 5 || y >= 149 ? INK.wood : velvet, s, 0.5);
    } else p.set(x, y, INK.wood, wood(x + Math.floor((y - 190) / 14) * 60, y, 'x', 0.36, 95) - ((y - 190) % 14 === 0 ? 0.22 : 0) + glow - (e === 0 ? 1 : 0));
  }
  for (const P of PLANKS) {
    const t = P.on === 'ledge' ? 5 : 4; for (let x = P.x0 - 3; x < P.x1 + 3; x++) { for (let k = 0; k < t; k++) p.set(x, P.y + k, INK.wood, [0.92, 0.7, 0.5, 0.25, 0.12][k] + (hash(x * 3) - 0.5) * 0.06); p.rgb(x, P.y + t, [4, 5, 8], 0.5); p.rgb(x, P.y + t + 1, [4, 5, 8], 0.28); }
    if (P.on === 'shelf') for (const x of [P.x0 + 8, P.x1 - 10]) for (let k = 0; k < 8; k++) for (let i = 0; i < 2; i++) p.set(x + i, P.y + 4 + k, INK.brass, 0.7 - k * 0.06 - i * 0.2);
  }
  for (const s of [0, 1]) for (let y = H.y - 2; y < H.y + H.h + 1; y++) for (let i = 0; i < 13; i++) p.set(s ? H.x + H.w + 1 - i : H.x - 2 + i, y, velvet, 0.42 + Math.sin(i * 1.3 + Math.sin(y * 0.06) * 0.5) * 0.28 - (i === 12 ? 0.3 : 0));
  for (let x = H.x - 8; x < H.x + H.w + 8; x++) { p.set(x, H.y - 4, INK.brass, 0.95); p.set(x, H.y - 3, INK.brass, 0.4); }
  // the bunk, made properly
  const bx = 6, bw = 110; for (let y = 160; y < 238; y++) for (let x = bx; x < bx + bw; x++) {
    const post = x < bx + 5 || x > bx + bw - 6, rail = y > 205 && y < 219;
    if (post) { p.set(x, y, INK.wood, 0.72 - ((x - bx) % (bw - 5)) * 0.09 - (y > 234 ? 0.3 : 0) + (y < 163 ? 0.2 : 0)); continue; }
    if (rail) { p.set(x, y, INK.wood, 0.66 - (y - 206) * 0.03 + (y === 206 ? 0.25 : 0)); continue; }
    if (y >= 219) { p.set(x, y, INK.wood, 0.04); continue; }
    if (y < 180) continue; const pillow = x < bx + 32 && y > 178 && y < 192 && Math.hypot((x - bx - 18) / 14, (y - 186) / 7) < 1.15;
    if (pillow) p.set(x, y, INK.enamel, 0.78 - (y - 180) * 0.03 - (x - bx) * 0.004); else if (y > 185) p.set(x, y, x < bx + 40 ? INK.enamel : INK.red, x < bx + 40 ? 0.62 - (y - 186) * 0.014 : 0.5 + ((x % 14 < 3 ? 0.16 : 0) + (y % 10 < 2 ? 0.16 : 0)) - (y - 186) * 0.012);
  }
  for (let y = 246; y < h; y++) for (let x = 0; x < w; x++) { const e = Math.min(x, w - 1 - x, y - 246, h - 1 - y); p.set(x, y, e < 3 ? INK.wood : INK.tea, e < 3 ? 0.66 - e * 0.14 : 0.12 + (hash(x * 5 + y * 77) - 0.5) * 0.06 + (y < 252 ? -0.08 : 0)); }
  return p.canvas();
};
const glowPaint = () => { const p = new Paint(150, 130); for (let y = 0; y < 130; y++) for (let x = 0; x < 150; x++) { const a = Math.floor(Math.max(0, 1 - Math.hypot((x - 75) / 75, (y - 65) / 65)) ** 1.8 * 10 + bayer(x, y)) / 10; if (a > 0) p.rgb(x, y, [255, 176, 92], a * 0.5); } return p.canvas(); };

export interface QuarterSounds { door: () => void; set: () => void; lift: () => void; back: () => void; bell: () => void; cuckoo: () => void; click: () => void; dial: () => void; tune: (id: string) => void }

/** Your own compartment. The window is a real hole: the night you are riding through shows in it. */
export class Quarters {
  private key = btn('cabin-key thing2', 'Your compartment'); private dlg = el('dialog', 'quarters'); private bg = el('div', 'qbg'); private room = el('div', 'qroom'); private tray = el('div', 'qtray'); private about = el('p', 'qabout');
  constructor(host: HTMLElement, private snd: QuarterSounds) {
    this.key.append(keyPaint()); this.key.addEventListener('click', () => this.open());
    const d = this.dlg, close = btn('ribbon', 'Back to work'), title = el('h2', 'sr', 'Your compartment'); title.id = 'quarters-title'; d.setAttribute('closedby', 'any'); d.setAttribute('aria-labelledby', title.id); close.addEventListener('click', () => d.close());
    this.about.setAttribute('aria-live', 'polite'); d.append(title, this.bg, this.room, this.tray, this.about, close);
    if (!('closedBy' in HTMLDialogElement.prototype)) d.addEventListener('click', (e) => {      // Safari and older WebViews
      const r = d.getBoundingClientRect();
      if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
    });
    d.addEventListener('close', () => this.snd.door()); host.append(this.key, d);
  }
  place(L: Layout, k: number) {
    Object.assign(this.key.style, { left: `${L.key.x * k}px`, top: `${L.key.y * k}px`, width: `${40 * k}px`, height: `${26 * k}px` });
    this.dlg.style.setProperty('--r', `${snap(Math.min(k * 1.5, (innerWidth - 12) / ROOM.w, (innerHeight - 20) / ROOM.h))}px`);
  }
  /** A small lamp on the key when something new is waiting in there. */
  refresh() { this.key.classList.toggle('unpunched', unseen()); }
  private open() {
    const v = worn('curtains'); this.bg.replaceChildren(roomPaint(v ? inkOf(v.ramp!) : INK.velvet)); const fresh = unseen(); save.patch({ looked: things().length }); this.refresh();
    this.draw(); this.about.textContent = fresh ? 'Something new in the trunk.' : things().length ? '' : 'Bare, but yours. Things will turn up.'; this.dlg.showModal(); this.snd.door();
  }
  private size = (id: string) => { const p = decorPaint(id); return { w: p.w, h: p.h }; };

  private draw() {
    const all = things(), out = all.filter((t) => save.data.decor[t.id]), depth = (t: Thing) => { const p = save.data.decor[t.id]; return p.on === 'wall' ? 0 : p.on === 'floor' ? (this.size(t.id).h < 20 ? 2 : 3) : 1; };
    this.room.replaceChildren();
    for (const t of out.sort((a, b) => depth(a) - depth(b))) {
      const p = save.data.decor[t.id], { w, h } = this.size(t.id), lit = t.does === 'light' && !save.data.dark.includes(t.id), b = btn(`piece ${p.on}`, `${t.name}, on the ${p.on}`);
      if (lit) { const g = glowPaint(); g.className = 'glow'; Object.assign(g.style, { left: px(p.x - 75), top: px(p.y - h / 2 - 65), width: px(150), height: px(130) }); this.room.append(g); }
      Object.assign(b.style, { left: px(Math.round(p.x - w / 2)), top: px(p.y - h), width: px(w), height: px(h) }); if (t.does === 'light' && !lit) b.classList.add('unlit'); b.append(decorPaint(t.id).canvas());
      this.drag(b, t, () => this.use(t, b));
      b.addEventListener('keydown', (e) => {
        const d = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key]; if (e.key === 'Delete' || e.key === 'Backspace') { put(t.id, null); this.snd.back(); this.draw(); return; }
        if (!d) return; e.preventDefault(); const to = settleAt(t, w, h, p.x + d[0], p.y + d[1]); if (to) { put(t.id, to); this.draw(); (this.room.querySelector(`[aria-label^="${t.name},"]`) as HTMLElement | null)?.focus(); }
      });
      this.room.append(b);
    }
    this.tray.replaceChildren(...all.filter((t) => !save.data.decor[t.id]).map((t) => {
      const b = btn('cell', `${t.name}, in the trunk`); b.append(decorIcon(t.id)); b.addEventListener('pointerenter', () => this.tell(t)); b.addEventListener('focus', () => this.tell(t));
      this.drag(b, t, () => { const { w, h } = this.size(t.id), at = firstFree(t, w, h, this.size); if (at) { put(t.id, at); this.snd.set(); this.tell(t); this.draw(); } }); return b;
    }));
  }
  private tell(t: Thing) { this.about.textContent = `${t.name}. ${t.text}`; }
  private use(t: Thing, b: HTMLElement) {
    this.tell(t); b.animate([{ translate: '0 0' }, { translate: `0 ${px(-3)}` }, { translate: '0 0' }], { duration: 190, easing: 'ease-out' });
    if (t.does === 'light') { const d = save.data.dark; save.patch({ dark: d.includes(t.id) ? d.filter((x) => x !== t.id) : [...d, t.id] }); this.snd.click(); this.draw(); }
    else if (t.does === 'radio') { const S = content.radio, i = (S.findIndex((s) => s.id === save.data.station) + 1) % S.length; save.patch({ station: S[i].id }); this.snd.dial(); this.snd.tune(S[i].id); this.about.textContent = `Radio: ${S[i].name}`; }
    else if (t.does === 'bell') this.snd.bell(); else if (t.does === 'clock') this.snd.cuckoo(); else this.snd.set();
  }

  /** Pick a thing up, see where it may go, let it go. A press without moving is a click. */
  private drag(b: HTMLButtonElement, t: Thing, tap: () => void) {
    let x0 = 0, y0 = 0, held = false, ghost: HTMLElement | null = null; const { w, h } = this.size(t.id);
    const at = (e: PointerEvent) => { const r = this.dlg.getBoundingClientRect(), k = r.width / ROOM.w; return { x: (e.clientX - r.x) / k, y: (e.clientY - r.y) / k }; };
    b.addEventListener('pointerdown', (e) => { if (e.button) return; held = true; x0 = e.clientX; y0 = e.clientY; b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointermove', (e) => {
      if (!held) return; if (!ghost) { if (Math.hypot(e.clientX - x0, e.clientY - y0) < 6) return; ghost = el('div', 'ghost'); ghost.append(decorPaint(t.id).canvas()); Object.assign(ghost.style, { width: px(w), height: px(h) }); this.dlg.append(ghost); b.style.opacity = '0.25'; this.dlg.dataset.may = t.on.join(' '); this.snd.lift(); this.tell(t); }
      const p = at(e), s = settleAt(t, w, h, p.x, p.y + h / 2); Object.assign(ghost.style, { left: px(Math.round(p.x - w / 2)), top: px(Math.round(p.y - h / 2)) }); ghost.classList.toggle('no', !s);
    });
    b.addEventListener('lostpointercapture', (e) => {
      if (!held) return; held = false; if (!ghost) return; ghost.remove(); ghost = null; delete this.dlg.dataset.may; b.dataset.dragged = '1'; setTimeout(() => delete b.dataset.dragged, 0);
      const p = at(e), to = settleAt(t, w, h, p.x, p.y + h / 2); if (to) { put(t.id, to); this.snd.set(); } else { if (p.y > ROOM.tray - 8) put(t.id, null); this.snd.back(); } this.draw();      // anywhere odd: it goes back where it was
    });
    b.addEventListener('click', () => { if (!b.dataset.dragged) tap(); });
  }
}
