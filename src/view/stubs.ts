import { INK, Paint, wood } from '../art/canvas';
import { content, type StationSpec } from '../core/content';
import { lineDone, world } from '../core/world';
import { save, type StubRecord } from '../core/save';
import { clamp, hash, hex, snap } from '../core/util';
import type { Layout } from './cabin';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const seedOf = (id: string) => [...id].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) | 0;
export const CARD = { w: 98, h: 58 };

const cardCanvas = (s: StationSpec) => {
  const p = new Paint(CARD.w, CARD.h), base = hex(s.card).map((v) => v * 255), ink = hex(s.ink).map((v) => v * 255), seed = seedOf(s.id);
  for (let y = 0; y < CARD.h; y++) for (let x = 0; x < CARD.w; x++) {
    if (x === 0 && y % 4 < 2) continue;                                                            // torn perforation
    if (x > CARD.w - 4 && Math.min(y, CARD.h - 1 - y) < x - (CARD.w - 4)) continue;
    const k = 1 + (hash(x * 131 + y * 7919 + seed) - 0.5) * 0.07 - (y === CARD.h - 1 || x === CARD.w - 1 ? 0.24 : 0) + (y === 0 ? 0.08 : 0);
    p.rgb(x, y, base.map((v) => v * k));
  }
  const dot = (x: number, y: number, a = 0.75) => p.rgb(x, y, ink, a);
  for (let y = 2; y < CARD.h - 2; y += 2) dot(7, y, 0.45);
  for (let x = 11; x < CARD.w - 4; x++) { dot(x, 3); dot(x, 5, 0.4); dot(x, CARD.h - 4); dot(x, CARD.h - 6, 0.4); }
  for (let y = 4; y < CARD.h - 4; y++) { dot(11, y, 0.6); dot(CARD.w - 5, y, 0.6); }
  return p.canvas();
};

/** The station's emblem as rubber-stamp ink: uneven, a little starved at the edges. */
const emblem = (s: StationSpec) => {
  const h = s.stamp.length, w = s.stamp[0].length, p = new Paint(w, h), ink = hex(s.ink).map((v) => v * 255), seed = seedOf(s.id);
  s.stamp.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') { const n = hash(x * 57 + y * 911 + seed); if (n > 0.05) p.rgb(x, y, ink, n < 0.22 ? 0.55 : 0.92); } }));
  return p.canvas();
};

const when = (ms: number) => new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

function card(s: StationSpec, r: StubRecord, lineName: string, stamped: boolean) {
  const c = el('div', 'stub'), ring = el('div', 'ring'), ink = el('div', 'ink');
  ink.append(emblem(s));
  c.append(cardCanvas(s), el('b', 'name', s.name), el('span', 'line', lineName), el('span', 'date', when(r.first)), ring, ink);
  c.style.setProperty('--ink', s.ink); c.classList.toggle('stamped', stamped);
  return c;
}

const stampTool = () => {
  const p = new Paint(26, 42), c = 12.5;
  for (let y = 0; y < 42; y++) {
    const r = y < 13 ? 6.5 * Math.sqrt(1 - ((y - 6.5) / 7) ** 2) : y < 25 ? 2.6 + Math.max(0, y - 20) * 0.5 : y < 28 ? 6 : y < 38 ? 11 : 10;
    const ink = y >= 25 && y < 28 ? INK.brass : y >= 38 ? INK.red : INK.wood;
    for (let x = Math.ceil(c - r); x <= c + r; x++) { const n = (x - c) / (r + 0.1); p.set(x, y, ink, (y >= 38 ? 0.3 : 0.64) - n * 0.42 + (Math.abs(n + 0.4) < 0.16 ? 0.24 : 0) + (y === 28 ? 0.25 : 0) - (y === 37 ? 0.2 : 0)); }
  }
  return p.canvas();
};
const albumShut = () => {
  const p = new Paint(62, 18);
  for (let y = 0; y < 18; y++) for (let x = 0; x < 62; x++) {
    const page = y > 3 && y < 13 && x > 4 && x < 60;
    if (y >= 16) { p.rgb(x, y, [10, 4, 5], 0.5); continue; }
    if (page) p.set(x, y, INK.paper, 0.62 + (y % 2 ? -0.2 : 0) + (hash(x + y * 99) - 0.5) * 0.15); else p.set(x, y, INK.red, (y < 4 ? 0.5 - y * 0.1 : 0.26 - (y - 13) * 0.08) + (x < 5 ? 0.12 - Math.abs(x - 2) * 0.1 : 0));
    if (x === 10 || x === 11) if (!page) p.set(x, y, INK.brass, 0.75);
  }
  return p.canvas();
};
export const BOOK = { w: 318, h: 206 };
const bookOpen = () => {
  const { w, h } = BOOK, p = new Paint(w, h), mid = w / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y);
    if (e < 6) { if (Math.min(x, w - 1 - x) + Math.min(y, h - 1 - y) > 2) p.set(x, y, INK.red, 0.36 + wood(x, y, 'x', 0, 3) * 0.3 + (e === 0 ? -0.2 : e === 4 ? -0.2 : 0) + (y < 2 ? 0.12 : 0)); continue; }
    const d = Math.abs(x + 0.5 - mid), gutter = Math.exp(-d / 9) * 0.5, edge = e < 9 && e % 2 === 0 ? 0.2 : 0;
    p.set(x, y, INK.paper, 0.78 - gutter - edge - (y / h) * 0.06 + (hash(x * 3 + y * 7121) - 0.5) * 0.07, 0.35);
  }
  return p.canvas();
};

export interface StubSounds { stamp: () => void; paper: () => void; page: () => void }

/** The stub on the ledge, the hand stamp, and the collector's album. */
export class Stubs {
  private tool = el('button', 'spot press thing');
  private bookBtn = el('button', 'spot press thing');
  private live: HTMLElement | null = null;
  private spec: StationSpec | null = null;
  private busy = false;
  private album = el('dialog', 'album');
  private slots = el('div', 'slots');
  private head = el('h2', 'head');
  private L!: Layout; private k = 2; private lit = -1;

  private page = 0; private prev = el('button', 'corner prev'); private next = el('button', 'corner next');
  /** One spread for each line that is open to you. */
  private get books() { return [...content.lines.values()].filter((l) => !l.opens || lineDone(l.opens)).map((l) => ({ name: l.name, stations: content.stations.get(l.id) ?? [] })); }
  private lineOf = (s: StationSpec) => content.lines.get(world.lineAt(s.id))?.name ?? '';
  constructor(private host: HTMLElement, private snd: StubSounds) {
    this.tool.type = this.bookBtn.type = 'button';
    this.tool.setAttribute('aria-label', 'Hand stamp'); this.bookBtn.setAttribute('aria-label', 'Stub album');
    this.tool.append(stampTool()); this.bookBtn.append(albumShut());
    this.tool.addEventListener('click', () => void this.press());
    this.bookBtn.addEventListener('click', () => this.open());

    const a = this.album, close = el('button', 'ribbon');
    a.setAttribute('closedby', 'any'); a.setAttribute('aria-labelledby', 'album-head'); this.head.id = 'album-head';
    close.type = 'button'; close.setAttribute('aria-label', 'Close album'); close.addEventListener('click', () => a.close());
    this.prev.type = this.next.type = 'button'; this.prev.setAttribute('aria-label', 'Previous line'); this.next.setAttribute('aria-label', 'Next line');
    const turn = (d: number) => { const n = Math.max(0, Math.min(this.books.length - 1, this.page + d)); if (n !== this.page) { this.page = n; this.snd.page(); this.fill(); } };
    this.prev.addEventListener('click', () => turn(-1)); this.next.addEventListener('click', () => turn(1)); a.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') turn(1); if (e.key === 'ArrowLeft') turn(-1); });
    a.append(bookOpen(), this.head, this.slots, this.prev, this.next, close);
    if (!('closedBy' in HTMLDialogElement.prototype)) a.addEventListener('click', (e) => {     // Safari and older WebViews
      const r = a.getBoundingClientRect();
      if (e.target === a && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) a.close();
    });
    a.addEventListener('close', () => this.snd.page());
    host.append(this.bookBtn, this.tool, a);
  }

  place(L: Layout, k: number) {
    this.L = L; this.k = k;
    const put = (n: HTMLElement, x: number, y: number, w: number, h: number) => Object.assign(n.style, { left: `${x * k}px`, top: `${y * k}px`, width: `${w * k}px`, height: `${h * k}px` });
    put(this.tool, L.stamp.x - 13, L.stamp.y - 42, 26, 42);
    put(this.bookBtn, L.album.x - 31, L.album.y - 16, 62, 18);
    this.album.style.setProperty('--px', `${snap(Math.min(k * 1.5, (innerWidth - 12) / BOOK.w, (innerHeight - 24) / BOOK.h))}px`);
    if (this.live) this.putLive();
  }
  private putLive() { Object.assign(this.live!.style, { left: `${(this.L.stub.x - CARD.w / 2) * this.k}px`, top: `${(this.L.stub.y - CARD.h) * this.k}px` }); }

  /** Lamplight falls on paper and brass too. */
  light(v: number) {
    v = Math.round(clamp(v, 0.3, 1.04) * 50) / 50;
    if (v !== this.lit) { this.lit = v; this.host.style.setProperty('--lit', String(v)); }
  }

  /** Lay a fresh stub on the ledge, waiting for its stamp. */
  offer(s: StationSpec) {
    this.live?.remove();
    const r = save.data.stubs[s.id]; if (!r) return;
    this.spec = s; this.busy = false;
    const c = (this.live = card(s, { ...r, first: r.last }, this.lineOf(s), false));
    c.classList.add('live'); c.addEventListener('click', () => void this.press());
    this.host.insertBefore(c, this.tool); this.putLive();
    c.animate([{ transform: `translateY(${70 * this.k}px)`, opacity: 0 }, { transform: 'translateY(0) rotate(0deg)', opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards' });
    this.snd.paper();
  }
  get waiting() { return !!this.live && !this.busy; }

  async press() {
    const t = this.tool, k = this.k;
    if (!this.live || this.busy) {                                                             // nothing to stamp: it still feels like a stamp
      if (!this.busy) { t.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-9 * k}px)`, offset: 0.6 }, { transform: 'translateY(0)' }], { duration: 260, easing: 'ease-in' }); setTimeout(() => this.snd.stamp(), 235); }
      return;
    }
    this.busy = true;
    const c = this.live, s = this.spec!;
    save.patch({ unstamped: null });
    const tx = (this.L.stub.x + 27 - this.L.stamp.x) * k, ty = (this.L.stub.y - 10 - this.L.stamp.y) * k;
    const up = `translate(${tx}px,${ty - 34 * k}px)`, down = `translate(${tx}px,${ty}px)`;
    await t.animate([{ transform: 'none' }, { transform: up }], { duration: 380, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'forwards' }).finished;
    await t.animate([{ transform: up }, { transform: down }], { duration: 110, easing: 'cubic-bezier(.7,0,1,.6)', fill: 'forwards' }).finished;
    this.snd.stamp(); c.classList.add('stamped');
    c.animate([{ translate: '0 0' }, { translate: `0 ${1.5 * k}px` }, { translate: '0 0' }], { duration: 130 });
    await t.animate([{ transform: down }, { transform: down, offset: 0.35 }, { transform: up }], { duration: 420, easing: 'ease-out', fill: 'forwards' }).finished;
    t.animate([{ transform: up }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    await new Promise((r) => setTimeout(r, 2300));
    if (this.live !== c) return;
    this.snd.paper();
    const ax = (this.L.album.x - this.L.stub.x) * k, ay = (this.L.album.y - 10 - this.L.stub.y + CARD.h / 2) * k;
    await c.animate([{ transform: 'rotate(0deg)', opacity: 1 }, { transform: `translate(${ax * 0.6}px,${ay - 46 * k}px) rotate(5deg) scale(.8)`, opacity: 1, offset: 0.6 }, { transform: `translate(${ax}px,${ay}px) scale(.45,.1)`, opacity: 0 }], { duration: 900, easing: 'ease-in-out', fill: 'forwards' }).finished;
    c.remove(); if (this.live === c) { this.live = null; this.spec = null; this.busy = false; }
    if (this.album.open) this.fill();
    void s;
  }

  private fill() {
    const books = this.books, book = books[Math.min(this.page, books.length - 1)], got = book.stations.filter((s) => save.data.stubs[s.id]).length;
    this.prev.hidden = this.page === 0; this.next.hidden = this.page >= books.length - 1;
    this.head.textContent = `${book.name}, ${got} of ${book.stations.length}`;
    this.slots.replaceChildren(...book.stations.map((s) => {
      const r = save.data.stubs[s.id], slot = el('div', 'slot');
      if (r) {
        const c = card(s, r, book.name, !(save.data.unstamped === s.id && r.count === 1));
        slot.append(c, el('p', 'note', r.count > 1 ? `${s.note} (${r.count}\u00a0times)` : s.note));
      } else { slot.classList.add('empty'); slot.append(emblem(s)); slot.setAttribute('aria-label', 'Not yet found'); }
      return slot;
    }));
  }
  private open() { this.fill(); this.album.showModal(); this.snd.page(); }
}
