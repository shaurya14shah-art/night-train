import { INK, Paint } from '../art/canvas';
import { content, type QuestSpec, type SightingSpec } from '../core/content';
import { begun, finished, stages } from '../core/quests';
import { save } from '../core/save';
import { clamp, hash, snap } from '../core/util';
import type { Layout } from './cabin';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const SK = { w: 112, h: 76 }, BOOK = { w: 300, h: 196 };
const PENCIL = [58, 54, 62], FAINT = [132, 124, 122], BODY = [222, 212, 186], WARM = [226, 158, 62];

/** Pencil on paper, or, before you have seen it, a smudge of its shape. */
const sketch = (s: { sketch: string[] }, seen: boolean) => {
  const p = new Paint(SK.w, SK.h);
  s.sketch.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '.') return; const n = hash(x * 91 + y * 6151);
    if (!seen) { if (c !== '-') p.rgb(x, y, [92, 80, 70], 0.34 + n * 0.14); return; }
    if (c === '#') p.rgb(x, y, PENCIL, 0.72 + n * 0.28); else if (c === '+') { if (n > 0.12) p.rgb(x, y, PENCIL, 0.42 + n * 0.3); }
    else if (c === '-') { if (n > 0.2) p.rgb(x, y, FAINT, 0.35 + n * 0.3); } else if (c === 's') p.rgb(x, y, BODY, 0.75); else p.rgb(x, y, WARM, 0.8);
  }));
  return p.canvas();
};

const bookShut = () => {
  const p = new Paint(56, 14);
  for (let y = 0; y < 14; y++) for (let x = 0; x < 56; x++) { const page = y > 2 && y < 10 && x > 3; if (y > 12) { p.rgb(x, y, [10, 4, 5], 0.4); continue; } p.set(x, y, page ? INK.paper : INK.velvet, page ? 0.66 + (y % 2 ? -0.18 : 0) + (hash(x + y * 77) - 0.5) * 0.14 : y < 3 ? 0.62 - y * 0.12 : 0.34 - (y - 10) * 0.1); }
  for (let x = 12; x < 46; x++) { p.set(x, 0, INK.tea, 0.95); p.set(x, 1, INK.tea, 0.62); }                // the pencil, always on top
  p.set(46, 0, INK.paper, 0.8); p.set(47, 1, INK.wood, 0); p.set(46, 1, INK.paper, 0.5); p.set(11, 0, INK.red, 0.7); p.set(11, 1, INK.red, 0.4); p.set(10, 1, INK.red, 0.5);
  return p.canvas();
};
const bookOpen = () => {
  const { w, h } = BOOK, p = new Paint(w, h), mid = w / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y), d = Math.abs(x + 0.5 - mid);
    if (e < 5) { if (Math.min(x, w - 1 - x) + Math.min(y, h - 1 - y) > 2) p.set(x, y, INK.velvet, 0.42 + (hash(x * 7 + y * 31) - 0.5) * 0.16 + (e === 0 ? -0.22 : e === 4 ? -0.25 : 0) + (y < 2 ? 0.14 : 0)); continue; }
    p.set(x, y, INK.paper, 0.84 - Math.exp(-d / 8) * 0.42 - (e < 8 && e % 2 ? 0.16 : 0) + (hash(x * 3 + y * 7121) - 0.5) * 0.08, 0.35);
  }
  for (let y = 12; y < h - 8; y += 9) { p.disc(mid, y, 2.4, INK.wood, () => 0.08, 0); for (let a = 0; a < 3.2; a += 0.2) p.set(mid - 5 * Math.cos(a), y - 3 * Math.sin(a), INK.silver, 0.5 + Math.sin(a) * 0.4, 0); }
  return p.canvas();
};
const when = (ms: number) => new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false });
const weatherWords: Record<string, string> = { clear: 'clear sky', rain: 'rain', snow: 'snow', fog: 'fog' };

export interface JournalSounds { page: () => void; pencil: () => void; paper: () => void }

/** The sketchbook: quick drawings of things that only stayed a moment. */
export class Journal {
  private btn = el('button', 'spot press thing'); private dlg = el('dialog', 'journal');
  private pages = [el('section', 'leaf left'), el('section', 'leaf right')]; private turner = el('div', 'turner');
  private prev = el('button', 'corner prev'); private next = el('button', 'corner next');
  private spread = 0; private L!: Layout; private k = 2;
  /** Sightings first, then a whole spread for each errand you have taken on. */
  private get entries(): ({ sighting: SightingSpec } | { quest: QuestSpec } | null)[] {
    const pages = content.sightings.map((sighting) => ({ sighting }));
    return [...pages, ...(pages.length % 2 ? [null] : []), ...begun().flatMap((quest) => [{ quest }, { quest }])];
  }
  private get spreads() { return Math.ceil(this.entries.length / 2); }

  constructor(private host: HTMLElement, private snd: JournalSounds) {
    this.btn.type = this.prev.type = this.next.type = 'button';
    this.btn.setAttribute('aria-label', 'Field journal'); this.btn.append(bookShut()); this.btn.addEventListener('click', () => this.open());
    const d = this.dlg, title = el('h2', 'sr', 'Field journal'), close = el('button', 'ribbon');
    title.id = 'journal-title'; d.setAttribute('closedby', 'any'); d.setAttribute('aria-labelledby', title.id);
    close.type = 'button'; close.setAttribute('aria-label', 'Close journal'); close.addEventListener('click', () => d.close());
    this.prev.setAttribute('aria-label', 'Previous page'); this.next.setAttribute('aria-label', 'Next page');
    this.prev.addEventListener('click', () => this.turn(-1)); this.next.addEventListener('click', () => this.turn(1));
    d.append(bookOpen(), title, ...this.pages, this.turner, this.prev, this.next, close);
    d.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') this.turn(1); if (e.key === 'ArrowLeft') this.turn(-1); });
    if (!('closedBy' in HTMLDialogElement.prototype)) d.addEventListener('click', (e) => {      // Safari and older WebViews
      const r = d.getBoundingClientRect();
      if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
    });
    d.addEventListener('close', () => this.snd.page());
    host.append(this.btn, d);
  }
  place(L: Layout, k: number) {
    this.L = L; this.k = k;
    this.dlg.style.setProperty('--px', `${snap(Math.min(k * 1.5, (innerWidth - 12) / BOOK.w, (innerHeight - 24) / BOOK.h))}px`);
    Object.assign(this.btn.style, { left: `${(L.journal.x - 28) * k}px`, top: `${(L.journal.y - 14) * k}px`, width: `${56 * k}px`, height: `${14 * k}px` });
  }
  private open() { this.fill(); this.dlg.showModal(); this.snd.page(); }
  private turn(by: number) {
    const to = clamp(this.spread + by, 0, this.spreads - 1); if (to === this.spread) return;
    this.spread = to; this.snd.page(); this.fill();
    this.turner.classList.toggle('back', by < 0);
    this.turner.animate([{ transform: `scaleX(${by > 0 ? 1 : -1})`, opacity: 1 }, { transform: 'scaleX(0)', opacity: 1, offset: 0.5 }, { transform: `scaleX(${by > 0 ? -1 : 1})`, opacity: 1, offset: 0.98 }, { opacity: 0 }], { duration: 420, easing: 'ease-in-out' });
  }
  private fill() {
    this.pages.forEach((pg, i) => {
      pg.classList.remove('done');
      const e = this.entries[this.spread * 2 + i]; pg.replaceChildren(); if (!e) return;
      if ('quest' in e) { this.writeUp(pg, e.quest, i); return; }
      const s = e.sighting;
      const r = save.data.journal[s.id], pic = el('div', 'pic'); pic.append(sketch(s, !!r));
      pg.append(pic, el('h3', r ? '' : 'blank', r ? s.name : '. . .'));
      if (r) pg.append(el('p', 'seen', `${when(r.first)}, ${weatherWords[r.weather] ?? r.weather}`), el('p', 'seen', r.where), el('p', 'remark', s.note), ...(r.count > 1 ? [el('p', 'seen', `seen ${r.count} times`)] : []));
      else pg.append(el('p', 'hint', `seen ${s.hint}`));
      pg.append(el('span', 'rarity', s.rarity));
    });
    this.prev.hidden = this.spread === 0; this.next.hidden = this.spread === this.spreads - 1;
  }

  private writeUp(pg: HTMLElement, q: QuestSpec, side: number) {
    const done = finished(q), r = save.data.quests[q.id], all = stages(q).map((s, i) => ({ note: s.note, on: when(r.when[i]) }));
    const here = done ? (side ? all.slice(0, -1) : all.slice(-1)) : side ? all.slice(1) : all.slice(0, 1);       // the last word goes under the drawing
    if (!side) { if (done) { const pic = el('div', 'pic'); pic.append(sketch(q, true)); pg.append(pic); } pg.append(el('h3', done ? '' : 'errand', q.title)); }
    for (const s of here) pg.append(el('p', 'seen on', s.on), el('p', 'step', s.note));
    pg.classList.toggle('done', done && !side);
  }

  /** Draw it there and then on a loose sheet, then tuck the sheet into the book. */
  async snap(s: SightingSpec, at: { x: number; y: number }) {
    const { k, L } = this, w = SK.w + 14, h = SK.h + 26, c = el('div', 'loose');
    const x = clamp(at.x - w / 2, L.win.x + 8, L.win.x + L.win.w - w - 8), y = clamp(at.y - h / 2, L.win.y + 10, L.ledge - h - 6);
    const paper = new Paint(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if (j === 0 && i % 7 < 3) continue; paper.set(i, j, INK.paper, 0.84 + (hash(i * 5 + j * 977) - 0.5) * 0.08 - (i === w - 1 || j === h - 1 ? 0.3 : 0), 0.3); }
    const pic = el('div', 'pic'); pic.append(sketch(s, true)); c.append(paper.canvas(), pic, el('span', '', s.name));
    Object.assign(c.style, { left: `${x * k}px`, top: `${y * k}px`, width: `${w * k}px`, height: `${h * k}px` });
    this.host.append(c); this.snd.pencil();
    c.animate([{ transform: 'scale(.7) rotate(-6deg)', opacity: 0 }, { transform: 'scale(1) rotate(0deg)', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,1.2,.4,1)', fill: 'forwards' });
    pic.animate([{ clipPath: 'polygon(0 0,0 0,-30% 100%,0 100%)' }, { clipPath: 'polygon(0 0,130% 0,100% 100%,0 100%)' }], { duration: 1150, easing: 'steps(14)', fill: 'forwards' });
    await new Promise((r) => setTimeout(r, 3100));
    this.snd.paper();
    const dx = (L.journal.x - x - w / 2) * k, dy = (L.journal.y - 8 - y - h / 2) * k;
    await c.animate([{ transform: 'rotate(0deg)', opacity: 1 }, { transform: `translate(${dx * 0.7}px,${dy * 0.55}px) rotate(7deg) scale(.7)`, opacity: 1, offset: 0.6 }, { transform: `translate(${dx}px,${dy}px) scale(.4,.06)`, opacity: 0 }], { duration: 850, easing: 'ease-in-out', fill: 'forwards' }).finished;
    c.remove(); if (this.dlg.open) this.fill();
  }
}
