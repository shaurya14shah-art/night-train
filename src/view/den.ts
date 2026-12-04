import { INK, Paint, wood } from '../art/canvas';
import { CARD, drawEngine, icon, signalCard, wagonCard } from '../art/goods';
import { paintPortrait } from '../art/portrait';
import { content } from '../core/content';
import { away, blueprints, buy, earn, inUse, itemOf, restock, thing, use } from '../core/market';
import { decorIcon } from '../art/decor';
import { save } from '../core/save';
import * as sh from '../core/smallhours';
import { clamp, hash, snap } from '../core/util';
import type { Layout } from './cabin';

const M = content.market, ROOM = { w: 344, h: 216 }, SLOT = 48;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const btn = (cls: string, label = '', text = '') => { const b = el('button', cls, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); return b; };
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)], wagonOf = (id: string) => M.wagons.find((w) => w.id === id)!;
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), coins = (n: number) => `${n} glim${n === 1 ? '' : 's'}`;

const hatchPaint = (open: boolean) => {
  const p = new Paint(46, 24);
  p.rect(0, 0, 46, 24, INK.silver, (i, j) => { const e = Math.min(i, j, 45 - i, 23 - j); return e === 0 ? (j === 0 || i === 0 ? 0.62 : 0.06) : 0.26 + (hash(i * 7 + j * 331) - 0.5) * 0.1; });
  for (const x of [3, 42]) for (const y of [3, 20]) p.disc(x, y, 1.3, INK.brass, () => 0.6, 0);
  p.rect(7, 7, 32, 10, INK.wood, (_i, j) => (j === 0 ? 0 : 0.02));
  if (open) for (const x of [16, 29]) { for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) if ((i / 4.6) ** 2 + (j / 2.6) ** 2 < 1) p.set(x + i, 12 + j, INK.enamel, 0.72, 0); p.rect(x - 1, 11, 2, 3, INK.velvet, 0.1, 0); p.set(x - 1, 11, INK.enamel, 1, 0); }
  else { p.rect(8, 8, 30, 8, INK.silver, (i, j) => (j === 0 ? 0.72 : 0.4 - j * 0.03 + (i % 9 === 0 ? -0.12 : 0))); p.rect(31, 10, 4, 4, INK.brass, (_i, j) => 0.85 - j * 0.2); }
  return p.canvas();
};
const roomPaint = () => {
  const { w, h } = ROOM, p = new Paint(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y), glow = Math.exp(-(((x - 172) / 150) ** 2) - ((y - 60) / 95) ** 2);
    let s = wood(x, y, 'y', 0.12, 71) + glow * 0.26 - (x % 34 === 0 ? 0.16 : x % 34 === 1 ? -0.06 : 0); if (e === 0) s = 0; else if (e === 1) s += 0.24;
    p.set(x, y, INK.wood, s);
  }
  const crate = (x: number, y: number, ww: number, hh: number, lit: number) => p.rect(x, y, ww, hh, INK.wood, (i, j) => { const e = Math.min(i, j, ww - 1 - i, hh - 1 - j); return e === 0 ? 0 : e < 4 ? 0.46 + lit : Math.abs(i / ww - j / hh) < 0.05 ? 0.42 + lit : 0.26 + lit + (j % 6 === 0 ? -0.1 : 0); });
  crate(266, 66, 66, 52, 0.02); crate(284, 30, 42, 36, -0.04); crate(4, 118, 26, 34, -0.06);
  p.rect(2, 150, w - 4, h - 152, INK.wood, (i, j) => (j < 3 ? 0.85 - j * 0.2 : wood(i, j * 1.6, 'x', 0.36 + Math.exp(-(((i - 170) / 130) ** 2)) * 0.2 - j * 0.004, 77)));       // a trunk lid for a table
  for (const x of [20, w - 28]) p.rect(x, 150, 8, h - 152, INK.brass, (i, j) => 0.6 - i * 0.05 - (j % 14 === 6 ? 0.3 : 0));
  return p.canvas();
};
const feltPaint = () => { const { w, h } = ROOM, p = new Paint(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = Math.min(x, y, w - 1 - x, h - 1 - y); p.set(x, y, e < 5 ? INK.wood : INK.velvet, e === 0 ? 0 : e < 5 ? 0.5 - e * 0.05 + (y < 3 ? 0.2 : 0) : 0.36 + Math.exp(-(((x - 172) / 150) ** 2) - ((y - 80) / 90) ** 2) * 0.2 - (e === 5 ? 0.3 : 0) + (hash(x * 7 + y * 911) - 0.5) * 0.09, 0.4); }
  for (let x = 8; x < w - 8; x++) for (const [y, s] of [[112, 0.7], [113, 0.2]]) p.set(x, y, INK.silver, s, 0); for (let x = 8; x < w - 8; x += 6) p.rect(x, 114, 3, 2, INK.wood, 0.3); return p.canvas(); };
const casePaint = () => { const { w, h } = ROOM, p = new Paint(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = Math.min(x, y, w - 1 - x, h - 1 - y), hinge = x > 222 && x < 230; p.set(x, y, e < 7 || hinge ? INK.tea : INK.red, e < 7 ? 0.32 + (hash(x + y * 77) - 0.5) * 0.12 - (e === 6 ? 0.25 : e === 0 ? 0.3 : 0) : hinge ? 0.2 : 0.2 + (Math.sin((x + y) * 0.22) + Math.sin((x - y) * 0.22)) * 0.055 + Math.exp(-(((x - 150) / 150) ** 2) - ((y - 70) / 90) ** 2) * 0.14, 0.5); } return p.canvas(); };
const deckPaint = () => { const p = new Paint(62, 74); for (let k = 5; k >= 0; k--) p.rect(4 + k, 4 + k, CARD.w, CARD.h - 2, k ? INK.paper : INK.velvet, (i, j) => { const e = Math.min(i, j, 46 - i, 63 - j); return k ? 0.6 : e === 0 ? 0.9 : e === 3 ? 0.75 : Math.abs(Math.sin(i * 0.4) * Math.sin(j * 0.4)) > 0.72 ? 0.6 : 0.28; }, 0.2); for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) if (Math.hypot(x, y) < 8 && Math.hypot(x - 4, y + 2) > 6.4) p.set(27 + x, 35 + y, INK.tea, 0.92, 0); return p.canvas(); };
const suitcasePaint = () => { const p = new Paint(92, 66); p.rect(34, 6, 24, 3, INK.wood, 0.4); p.rect(34, 6, 3, 10, INK.wood, 0.4); p.rect(55, 6, 3, 10, INK.wood, 0.25); p.rect(2, 14, 88, 50, INK.tea, (i, j) => { const e = Math.min(i, j, 87 - i, 49 - j); return e === 0 ? 0 : j === 20 || j === 21 ? 0.05 : 0.36 - j * 0.003 + (hash(i * 3 + j * 71) - 0.5) * 0.1 + (j < 3 ? 0.2 : 0); }); for (const x of [16, 68]) { p.rect(x, 14, 8, 50, INK.wood, (i) => 0.42 - i * 0.03); p.rect(x + 1, 31, 6, 7, INK.brass, (_i, j) => 0.9 - j * 0.1); } p.rect(34, 42, 22, 13, INK.paper, (i, j) => (Math.min(i, j, 21 - i, 12 - j) === 0 ? 0.4 : 0.72)); return p.canvas(); };
const brass = (w: number, h: number) => { const p = new Paint(w, h); p.rect(0, 0, w, h, INK.brass, (i, j) => { const e = Math.min(i, j, w - 1 - i, h - 1 - j); return e === 0 ? (j === 0 || i === 0 ? 0.95 : 0.25) : e === 2 ? 0.4 : 0.64 + (hash(i * 3 + j * 911) - 0.5) * 0.1; }); return p.canvas(); };
const engine = () => { const p = new Paint(46, 26); drawEngine(p, 1, 0); return p.canvas(); };
const tag = (w: number, h: number) => { const p = new Paint(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = x + Math.min(y, h - 1 - y); if (c < 5) continue; p.set(x, y, INK.paper, 0.76 + (hash(x * 5 + y * 77) - 0.5) * 0.08 - (c === 5 || Math.min(y, h - 1 - y, w - 1 - x) === 0 ? 0.36 : 0), 0.3); } p.disc(8, h / 2, 1.8, INK.wood, () => 0, 0); return p.canvas(); };

export interface DenSounds { knock: () => void; coin: () => void; deal: () => void; clack: (n: number) => void; horn: () => void; bell: () => void; stamp: () => void; paper: () => void }

/** Through the hatch: Moth, a deck of wagons, and a suitcase that is different every station. */
export class Den {
  private hatch = btn('hatch', 'Knock at the hatch'); private dlg = el('dialog', 'den'); private say = el('p', 'moth-says'); private purse = el('div', 'purse'); private scene = el('div', 'scene'); private face = el('div', 'mface');
  private where: 'lobby' | 'cards' | 'goods' = 'lobby'; private train: number[] = []; private busy = false; private told = '';
  constructor(host: HTMLElement, private snd: DenSounds, private changed: () => void) {
    const shut = hatchPaint(false), open = hatchPaint(true); open.className = 'eyes'; this.hatch.append(shut, open); this.hatch.addEventListener('click', () => this.open());
    const d = this.dlg, close = btn('ribbon', 'Back to your cabin'), title = el('h2', 'sr', 'The baggage car'); title.id = 'den-title';
    const room = roomPaint(), felt = feltPaint(), kase = casePaint(); room.className = 'bg lobby'; felt.className = 'bg cards'; kase.className = 'bg goods';
    this.face.append(paintPortrait(M.moth.look).canvas()); this.say.setAttribute('aria-live', 'polite'); d.setAttribute('closedby', 'any'); d.setAttribute('aria-labelledby', title.id);
    close.addEventListener('click', () => (this.where === 'lobby' ? d.close() : this.go('lobby')));
    d.append(title, room, felt, kase, this.face, this.say, this.scene, this.purse, close);
    if (!('closedBy' in HTMLDialogElement.prototype)) d.addEventListener('click', (e) => {      // Safari and older WebViews
      const r = d.getBoundingClientRect();
      if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
    });
    host.append(this.hatch, d);
    if (!save.data.stock.length) restock();
  }
  place(L: Layout, k: number) {
    Object.assign(this.hatch.style, { left: `${L.hatch.x * k}px`, top: `${L.hatch.y * k}px`, width: `${46 * k}px`, height: `${24 * k}px` });
    this.dlg.style.setProperty('--r', `${snap(Math.min(k * 1.5, (innerWidth - 14) / ROOM.w, (innerHeight - 22) / ROOM.h))}px`);
  }
  /** A coin or two turning over on its way to your pocket. Only the show: whoever calls this has already paid you. */
  toss(n: number, x: number, y: number) {
    if (n <= 0) return; this.snd.coin(); this.count();
    const c = el('div', 'coin', `+${n}`); Object.assign(c.style, { left: `${x}px`, top: `${y}px` }); (this.dlg.parentElement!.querySelector('dialog[open]') ?? this.dlg.parentElement!).append(c);
    c.animate([{ transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-170%) rotateY(360deg)', opacity: 1, offset: 0.35 }, { transform: 'translate(-50%,-210%) rotateY(720deg)', opacity: 1, offset: 0.75 }, { transform: 'translate(-50%,-260%)', opacity: 0 }], { duration: 1500, easing: 'ease-out' }).finished.then(() => c.remove(), () => c.remove());
  }
  get isOpen() { return this.dlg.open; }
  private open() { this.snd.knock(); this.told = save.data.wins || save.data.run || save.data.best ? pick(M.moth.hello) : M.moth.rules; this.where = 'lobby'; this.draw(); this.dlg.showModal(); }
  private go(w: 'lobby' | 'cards' | 'goods') { if (this.busy) return; this.where = w; this.train = []; this.snd.paper(); this.draw(); }
  private tell(t: string) { this.told = t; this.say.textContent = t; }
  private count() { this.purse.textContent = coins(save.data.glims); }
  private draw() { this.dlg.dataset.scene = this.where; this.say.textContent = this.told; this.count(); this.scene.replaceChildren(); this[this.where](); }

  // ---------- the lobby ----------
  private lobby() {
    const deck = btn('prop deck'), kase = btn('prop case'), run = save.data.run; deck.append(deckPaint(), el('span', '', run ? `Small Hours, stop ${run.stop + 1}` : 'Small Hours')); kase.append(suitcasePaint(), el('span', '', 'The suitcase'));
    deck.addEventListener('click', () => { if (!save.data.run) this.keep(sh.begin(M, blueprints(), save.data.charms, Math.random, save.data.wins)); this.tell(M.moth.rules); this.go('cards'); this.snd.deal(); });
    kase.addEventListener('click', () => { this.tell('Today only. Tomorrow, other things, today only.'); this.go('goods'); });
    this.scene.append(deck, kase); if (save.data.wins || save.data.best) this.scene.append(el('p', 'record', save.data.wins ? `${save.data.wins} full night${save.data.wins > 1 ? 's' : ''}` : `furthest: stop ${save.data.best}`));
  }

  // ---------- the table ----------
  private keep(run: sh.Run | null) { save.patch({ run }); }
  private sel: number | null = null;
  /** A card in the hand or on the rail; a bare id is a card not yet dealt (couplings unknown). */
  private cardFor(c: sh.Card | string) {
    const id = typeof c === 'string' ? c : c.id, sig = M.signals.find((s) => s.id === id), x = sig ?? wagonOf(id), b = btn(`wcard${sig ? ' signal' : ''}`, `${x.name}. ${x.text}${typeof c !== 'string' && !sig ? ` Couplings: ${c.couple.join(' and ')}.${c.gilt ? ' Gilded.' : ''}` : ''}`);
    b.append(sig ? signalCard(sig) : wagonCard(wagonOf(id), typeof c === 'string' ? null : c.couple, typeof c === 'string' ? 0 : c.gilt ?? 0), el('b', '', x.name), el('i', '', x.text)); return b;
  }
  private head(run: sh.Run, T: ReturnType<typeof sh.terms>) {
    const S = this.scene, place = M.places.find((p) => p.id === run.place), tw = M.twists.find((t) => t.id === run.twist) ?? M.bosses.find((t) => t.id === run.twist);
    const road = el('div', 'road'), bar = el('div', 'bar'); bar.style.width = `${clamp(run.miles / T.target) * 100}%`; road.append(bar, el('span', '', `${run.miles} of ${T.target} miles`));
    S.append(el('p', 'stopname', `Stop ${run.stop + 1} of ${M.stops.length}`), el('p', 'placename', `${run.place === 'town' ? '' : place?.name ?? ''}${run.heat ? `${run.place === 'town' ? '' : ', '}night ${run.heat + 1}` : ''}`), road, el('p', 'steam', `${run.steam} steam`));
    if (tw) S.append(el('p', 'twist', `${tw.name}. ${tw.text}`));
  }
  private cards() {
    let run = save.data.run; if (!run) { this.where = 'lobby'; this.draw(); return; }
    if (!run.deck[0]?.couple || run.place === undefined) { run = sh.mend(run); this.keep(run); }
    const T = sh.terms(M, run), S = this.scene;
    this.train = this.train.filter((u) => run!.hand.some((c) => c.uid === u));
    this.head(run, T);
    if (run.over) {
      S.append(el('p', 'prompt', run.over === 'win' ? 'All six stops.' : `Out of steam at stop ${run.stop + 1}.`), el('p', 'tally', `You made ${coins(run.earned)}.`));
      const again = this.plate('Deal again', 60, () => { this.keep(sh.begin(M, blueprints(), save.data.charms, Math.random, save.data.wins)); this.snd.deal(); this.tell(M.moth.rules); this.draw(); }), leave = this.plate('Enough', 46, () => { this.keep(null); this.go('lobby'); });
      again.classList.add('again'); leave.classList.add('leave'); S.append(again, leave); return;
    }
    if (run.offer) {
      S.append(el('p', 'prompt', 'Take one for your train.')); const row = el('div', 'offer'), r = run;
      for (const id of run.offer) { const c = this.cardFor(id); c.addEventListener('click', () => { sh.choose(M, r, id); this.keep(r); this.snd.deal(); this.tell(pick(M.moth.hello.slice(2).concat(M.moth.good))); this.draw(); }); row.append(c); }
      const none = this.plate('Take none', 62, () => { sh.choose(M, r, null); this.keep(r); this.snd.paper(); this.draw(); }); none.classList.add('none'); S.append(row, none); return;
    }
    if (run.route) { this.fork(run); return; }
    if (run.stall === 'works') { this.works(run); return; }
    if (run.stall === 'market') { this.market(run); return; }
    const r = run, e = engine(), rail = el('div', 'rail'); e.className = 'engine'; rail.append(e);
    for (let i = 0; i < T.slots; i++) { const s = el('div', 'slot2'); s.style.left = `calc(var(--r) * ${50 + i * SLOT})`; rail.append(s); }
    S.append(rail); const hand = el('div', 'hand'), rest = run.hand.filter((c) => !this.train.includes(c.uid)); S.append(hand);
    const cars = this.train.map((u) => r.hand.find((h) => h.uid === u)!);
    let back: sh.Coupler = 'hook';
    cars.forEach((card, i) => {
      const c = this.cardFor(card); c.style.left = `calc(var(--r) * ${50 + i * SLOT})`; this.handle(c, card.uid, true, T.slots); rail.append(c);
      const l = el('span', `link${run!.clear || card.couple[0] === back ? ' on' : ''}`); l.style.left = `calc(var(--r) * ${47 + i * SLOT})`; rail.append(l); back = card.couple[1];
    });
    const gap = Math.min(SLOT, (ROOM.w - 16 - CARD.w) / Math.max(1, rest.length - 1)), x0 = (ROOM.w - (gap * (rest.length - 1) + CARD.w)) / 2;
    rest.forEach((h, i) => {
      const c = this.cardFor(h); c.style.left = `calc(var(--r) * ${x0 + i * gap})`; hand.append(c);
      if (sh.isSignal(M, h.id)) c.addEventListener('click', () => { if (this.busy) return; const s = sh.play(M, r, h.uid); if (!s) { this.tell('Not here. The line is closed to signals.'); return; } this.keep(r); this.snd.bell(); this.tell(`${s.name}. ${s.text}`); this.draw(); });
      else this.handle(c, h.uid, false, T.slots);
    });
    const m = M.manifests.find((x) => x.id === r.manifest), chit = el('div', `chit${r.met ? ' met' : ''}`); if (m) { chit.append(el('b', '', r.met ? 'Delivered' : 'Manifest'), el('span', '', m.text)); S.append(chit); }
    const h = cars.length ? sh.haul(M, r, cars, rest.length, away()) : null, will = h && !r.met && sh.meets(M, r, cars, h.clean);
    const go = this.plate(`Depart (${r.departures})`, 62, () => void this.leave()), sw = this.plate(`Shunt (${r.shunts})`, 56, () => { sh.shunt(M, r, this.train); this.train = []; this.keep(r); this.snd.deal(); this.draw(); });
    go.classList.add('go'); sw.classList.add('sw'); go.disabled = !cars.length; sw.disabled = !cars.length || !r.shunts; go.setAttribute('aria-label', `Depart, ${r.departures} left`); sw.setAttribute('aria-label', `Swap these wagons, ${r.shunts} left`);
    const boosts = [r.boost !== 1 ? `x${r.boost}` : '', r.clear ? 'clear road' : ''].filter(Boolean).join(', ');
    S.append(el('p', 'guess', h ? `${h.miles} miles${will ? ', delivers' : ''}` : boosts ? `next train: ${boosts}` : ''), go, sw);
  }

  /** Which way on? A ticket for each. */
  private fork(run: sh.Run) {
    const S = this.scene, row = el('div', 'route'); S.append(el('p', 'prompt', 'Which way now?'), row);
    for (const id of run.route!) {
      const p = M.places.find((x) => x.id === id)!, b = btn('ticket2', `${p.name}. ${p.text}`); b.append(tag(102, 66), el('b', '', p.name), el('i', '', p.text));
      b.addEventListener('click', () => { sh.go(M, run, id); this.keep(run); this.snd.clack(1); this.tell(id === 'works' ? 'The works. Mind your fingers.' : id === 'market' ? 'The siding market. Everything fell off something.' : id === 'fog' ? 'Fog halt. Keep the lamps lit.' : id === 'express' ? 'Express. Hold on to your hat.' : pick(M.moth.hello)); this.draw(); }); row.append(b);
    }
  }
  private works(run: sh.Run) {
    const S = this.scene, list = el('div', 'yard'); S.append(el('p', 'prompt small', 'The engine works'), list);
    if (this.sel !== null && !run.deck.some((d) => d.uid === this.sel)) this.sel = null;
    for (const c of run.deck) {
      const sig = sh.isSignal(M, c.id), x = sig ? M.signals.find((s) => s.id === c.id)! : wagonOf(c.id), b = btn(`yardcard${this.sel === c.uid ? ' on' : ''}${sig ? ' sig' : ''}`, `${x.name}${sig ? '' : `, ${c.couple.join(' to ')}`}${c.gilt ? `, gilded ${c.gilt}` : ''}`);
      b.append(el('b', '', `${x.name}${c.gilt ? ' *'.repeat(c.gilt) : ''}`), el('i', '', sig ? 'signal' : `${c.couple[0]} . ${c.couple[1]}`)); b.addEventListener('click', () => { this.sel = c.uid; this.snd.paper(); this.draw(); }); list.append(b);
    }
    const act = (what: 'gild' | 'recouple' | 'scrap', label: string, x: number) => { const p = this.plate(`${label} (${M.works[what]})`, 62, () => { if (this.sel !== null && sh.fettle(M, run, this.sel, what)) { this.keep(run); this.snd.stamp(); if (what === 'scrap') this.sel = null; this.tell(what === 'gild' ? 'Gold leaf. It goes faster now. Probably.' : what === 'scrap' ? 'Scrapped. Nobody will miss it.' : 'New couplings. Luck of the yard.'); this.draw(); } else this.tell(this.sel === null ? 'Pick a wagon first.' : run.steam < M.works[what] ? 'Not enough steam.' : 'Not that one.'); }); p.classList.add('yardact'); p.style.left = `calc(var(--r) * ${x})`; S.append(p); };
    act('gild', 'Gild', 12); act('recouple', 'Recouple', 78); act('scrap', 'Scrap', 144);
    const on = this.plate('Onward', 52, () => { sh.onward(M, run); this.sel = null; this.keep(run); this.snd.clack(1); this.draw(); }); on.classList.add('onward'); S.append(on);
  }
  private market(run: sh.Run) {
    const S = this.scene, row = el('div', 'offer'); S.append(el('p', 'prompt small', 'The siding market'), row);
    for (const id of run.wares) { const c = this.cardFor(id), price = sh.priceOf(M, id); c.append(el('u', 'price', `${price} steam`)); c.addEventListener('click', () => { if (sh.buyWare(M, run, id)) { this.keep(run); this.snd.stamp(); this.tell('Yours. Into the deck.'); this.draw(); } else this.tell('Not enough steam.'); }); row.append(c); }
    if (!run.wares.length) S.append(el('p', 'tally', 'Sold out.'));
    const on = this.plate('Onward', 52, () => { sh.onward(M, run); this.keep(run); this.snd.clack(1); this.draw(); }); on.classList.add('onward'); S.append(on);
  }
  private plate(text: string, w: number, on: () => void) { const b = btn('bplate'); b.style.width = `calc(var(--r) * ${w})`; b.append(brass(w, 16), el('span', '', text)); b.addEventListener('click', () => { if (!this.busy) on(); }); return b; }

  /** Click to couple or uncouple; drag to set the order; arrow keys shuffle a coupled wagon along. */
  private handle(c: HTMLButtonElement, uid: number, coupled: boolean, slots: number) {
    let x = 0, y = 0, dragged = false, held = false;
    const couple = (at?: number) => { this.train = this.train.filter((u) => u !== uid); if (at !== undefined) { if (this.train.length >= slots) { this.draw(); return; } this.train.splice(clamp(at, 0, this.train.length), 0, uid); } this.snd.clack(at === undefined ? 0.7 : 1); this.draw(); };
    c.addEventListener('pointerdown', (e) => { if (this.busy) return; held = true; dragged = false; x = e.clientX; y = e.clientY; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => { if (!held) return; const dx = e.clientX - x, dy = e.clientY - y; if (Math.hypot(dx, dy) > 6) { dragged = true; c.classList.add('drag'); } if (dragged) c.style.transform = `translate(${dx}px,${dy}px) rotate(${clamp(dx * 0.04, -6, 6)}deg)`; });
    c.addEventListener('lostpointercapture', (e) => {
      if (!held) return; held = false; if (!dragged) return; const r = this.dlg.getBoundingClientRect(), k = r.width / ROOM.w, px = (e.clientX - r.x) / k, py = (e.clientY - r.y) / k;
      if (py < 120 && px > 40) couple(Math.floor((px - 50) / SLOT)); else couple(undefined);
    });
    c.addEventListener('click', () => { if (this.busy || dragged) { dragged = false; return; } couple(coupled ? undefined : this.train.length); });
    if (coupled) c.addEventListener('keydown', (e) => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (!d) return; e.preventDefault(); const i = this.train.indexOf(uid); couple(clamp(i + d, 0, this.train.length - 1)); (this.scene.querySelectorAll('.rail .wcard')[clamp(i + d, 0, this.train.length - 1)] as HTMLElement | undefined)?.focus(); });
  }
  private async leave() {
    const run = save.data.run!, before = run.miles, T = sh.terms(M, run), res = sh.depart(M, run, this.train, away()); if (!res) return;
    if (run.over === 'win') save.patch({ wins: save.data.wins + 1 }); save.patch({ best: Math.max(save.data.best, run.stop + 1) }); this.keep(run); earn(res.coins);     // settled first; the rest is theatre
    this.busy = true; const cards = [...this.scene.querySelectorAll<HTMLElement>('.rail .wcard')], links = [...this.scene.querySelectorAll<HTMLElement>('.rail .link')], bar = this.scene.querySelector<HTMLElement>('.bar')!, lab = this.scene.querySelector('.road span')!; this.snd.horn();
    for (const [i, s] of res.steps.entries()) {
      const c = cards[i]; if (!c || !this.dlg.open) break;
      if (s.link && links[i]) { const lp = el('em', 'pop link-pop', `+${s.link}`); links[i].append(lp); this.snd.clack(1.3 + i * 0.05); await pause(160); }
      this.snd.clack(0.9 + i * 0.07); const pop = el('em', 'pop', s.times !== 1 ? `x${+s.times.toFixed(2)}` : `+${s.add}`); if (s.times !== 1) pop.classList.add('hot'); c.append(pop);
      c.animate([{ translate: '0 0' }, { translate: '0 calc(var(--r) * -5)' }, { translate: '0 0' }], { duration: 260, easing: 'ease-out' }); bar.style.width = `${clamp((before + s.total) / T.target) * 100}%`; lab.textContent = `${before + s.total} of ${T.target} miles`; await pause(330);
    }
    await pause(350); const rail = this.scene.querySelector('.rail'); if (this.dlg.open && rail) await rail.animate([{ transform: 'none' }, { transform: 'translateX(10px)', offset: 0.15 }, { transform: 'translateX(-120%)' }], { duration: 750, easing: 'cubic-bezier(.6,0,.9,.6)', fill: 'forwards' }).finished;
    this.busy = false; this.train = []; if (res.cleared) this.snd.bell(); if (res.coins) this.snd.coin();
    this.tell(run.over === 'win' ? M.moth.win[0] : run.over ? pick(M.moth.bust) : res.cleared ? `${pick(M.moth.clear)}${res.steam ? ` ${res.steam} steam to spare.` : ''}` : res.met ? 'Manifest delivered. The stop will pay half again.' : res.miles > T.target * 0.5 ? pick(M.moth.good) : this.told); this.draw();
  }

  // ---------- the suitcase ----------
  private goods() {
    const S = this.scene, about = el('p', 'about');
    save.data.stock.forEach((id, i) => {
      const it = id ? itemOf(id) : null, x = thing(it), b = btn('good'); Object.assign(b.style, { left: `calc(var(--r) * ${12 + (i % 2) * 105})`, top: `calc(var(--r) * ${40 + Math.floor(i / 2) * 70})` });
      if (!x) { b.disabled = true; b.classList.add('sold'); b.append(el('span', '', 'gone')); S.append(b); return; }
      b.setAttribute('aria-label', `${x.name}, ${coins(x.price)}. ${x.text}`); const pr = el('u', '', coins(x.price)); b.append(tag(102, 66), it!.decor ? decorIcon(id) : icon(id), el('b', '', x.name), el('i', '', x.text), pr); if (save.data.glims < x.price) b.classList.add('dear');
      b.addEventListener('click', () => { if (buy(id)) { this.snd.stamp(); this.snd.coin(); this.tell(it!.decor ? 'It will be in your cabin. Do not ask which door it used.' : pick(M.moth.buy)); this.changed(); this.draw(); } else { this.tell(pick(M.moth.poor)); b.animate([{ translate: '0 0' }, { translate: '3px 0' }, { translate: '-3px 0' }, { translate: '0 0' }], { duration: 160 }); } });
      S.append(b);
    });
    S.append(el('p', 'yours', `Yours${save.data.charms.length ? `, ${save.data.charms.length} of 3 charms` : ''}`));
    const shelf = el('div', 'shelf'); for (const id of save.data.owned) {
      const it = itemOf(id), x = it?.charm ?? it?.good; if (!x) continue; const on = inUse(id), b = btn(`have${on ? ' on' : ''}`, `${x.name}, ${on ? 'in use' : 'put away'}`); b.append(icon(id)); b.setAttribute('aria-pressed', String(on));
      const tell = () => { about.textContent = `${x.name}. ${x.text}`; }; b.addEventListener('pointerenter', tell); b.addEventListener('focus', tell); b.addEventListener('click', () => { use(id); this.snd.stamp(); this.changed(); this.draw(); }); shelf.append(b);
    }
    if (!save.data.owned.length) about.textContent = 'Nothing yet. Pockets are for filling.'; S.append(shelf, about);
  }
}
