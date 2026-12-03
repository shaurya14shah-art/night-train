import { INK, Paint, wood } from '../art/canvas';
import { FACE, paintPortrait } from '../art/portrait';
import type { PassengerSpec, TalkNode, WeatherKind } from '../core/content';
import * as ollama from '../core/ollama';
import { SEATS, fill, opening, passenger, person, punch, remember } from '../core/passengers';
import { errand, hear } from '../core/quests';
import { save, type Line, type Seat } from '../core/save';
import { hash, snap } from '../core/util';
import { bite } from '../art/goods';
import { world } from '../core/world';
import type { Layout } from './cabin';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const btn = (cls: string, label: string) => { const b = el('button', cls); b.type = 'button'; if (label) b.setAttribute('aria-label', label); return b; };
const ROOM = { w: 322, h: 198 }, TICKET = { w: 154, h: 46 }, HOLE = { x: 133, y: 25 };
/** A crescent moon to begin with; Moth sells other dies. */
const moon = (dx: number, dy: number) => bite(dx, dy, save.data.worn.punch);

const boardPaint = () => {
  const p = new Paint(106, 28);
  p.rect(0, 0, 106, 28, INK.brass, (i, j) => { const e = Math.min(i, j, 105 - i, 27 - j); return e === 0 ? (j === 0 || i === 0 ? 0.85 : 0.25) : e === 2 ? 0.34 : 0.64 + 0.12 * Math.sin(i * 0.07 + j * 0.2) + (hash(i * 3 + j * 911) - 0.5) * 0.1; });
  for (let k = 0; k < SEATS; k++) p.disc(15 + k * 25, 14, 11.4, INK.brass, (nx, ny, d) => (d > 10.2 ? 0.5 - (nx + ny) * 0.45 : 0.02), 0.3);
  return p.canvas();
};
const roomPaint = () => {
  const { w, h } = ROOM, p = new Paint(w, h), X = 14, Y = 14, W = FACE.w, H = FACE.h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y), door = x < 114;
    let s = wood(x + (door ? 0 : 400), y, 'y', door ? 0.4 : 0.26, 51) + Math.exp(-(((x - 30) / 120) ** 2) - ((y - 30) / 120) ** 2) * 0.2;
    if (e === 0) s = 0; else if (e === 1) s += 0.25;
    if (x === 114 || x === 115) s = 0.02; if (x === 116) s += 0.2;
    const px = Math.min(x - X + 5, X + W + 4 - x), py = Math.min(y - Y + 5, Y + H + 4 - y), f = Math.min(px, py);
    if (door && f >= 0) { if (f < 2) { p.set(x, y, INK.brass, (y < Y || x < X ? 0.78 : 0.36) - f * 0.16); continue; } if (f < 5) s -= 0.26 - f * 0.03; }
    if (door && y > 160 && y < 188 && x > 12 && x < 104) { const q = Math.min(x - 12, 103 - x, y - 160, 187 - y); if (q === 1) s -= 0.3; if (q === 2) s += 0.2; }
    p.set(x, y, INK.wood, s);
  }
  p.rect(14, 128, 88, 30, INK.brass, (i, j) => { const e = Math.min(i, j, 87 - i, 29 - j); return e === 0 ? (j === 0 ? 0.95 : 0.3) : e === 2 ? 0.38 : 0.64 + (hash(i * 3 + j * 911) - 0.5) * 0.1; });
  for (let j = 0; j < 22; j++) for (let i = 0; i < 3; i++) p.set(106 + i, 88 + j, INK.brass, 0.72 - i * 0.26 - (j > 19 ? 0.3 : 0));
  return p.canvas();
};
const paper = (w: number, h: number, seed: number, torn = false) => { const p = new Paint(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (torn && x > w - 2 - hash(y * 7 + seed) * 2.4) continue; p.set(x, y, INK.paper, 0.82 + (hash(x * 5 + y * 977 + seed) - 0.5) * 0.08 - (y === h - 1 ? 0.3 : y === 0 ? -0.08 : 0), 0.3); } return p.canvas(); };
const ticketPaint = (punched: boolean) => {
  const { w, h } = TICKET, p = new Paint(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = Math.min(x, w - 1 - x) + Math.min(y, h - 1 - y); if (c < 3) continue;
    const e = Math.min(x, y, w - 1 - x, h - 1 - y), dx = x - HOLE.x, dy = y - HOLE.y;
    if (punched && moon(dx, dy)) continue;
    const g = Math.abs(Math.sin(x * 0.32 + Math.sin(y * 0.5) * 2.2)) < 0.12 && e > 5;                                    // guilloche, faintly
    p.set(x, y, INK.paper, 0.72 + (hash(x * 5 + y * 977) - 0.5) * 0.07 - (g ? 0.1 : 0) - (c === 3 || e === 0 ? 0.28 : 0), 0.25);
    if (e === 3) p.rgb(x, y, [134, 40, 30], 0.75);
    if (!punched && Math.abs(Math.hypot(dx, dy) - 8.4) < 0.5 && (x + y) % 3) p.rgb(x, y, [134, 40, 30], 0.6);
    if (punched && moon(dx + 1, dy) !== moon(dx - 1, dy)) p.set(x, y, INK.paper, 0.95, 0);
  }
  return p.canvas();
};
const punchTool = (shut: boolean) => {
  const p = new Paint(58, 40), o = shut ? 2.5 : 0;
  for (let x = 14; x < 57; x++) { const u = (x - 14) / 43; for (const s of [-1, 1]) { const y = 18 + s * (3.5 + u * (shut ? 5.5 : 11) + Math.sin(u * 3) * 2); for (let j = -2; j <= 2; j++) p.set(x, y + j, INK.silver, 0.6 - j * 0.16 - (s > 0 ? 0.14 : 0)); } }
  for (let x = 0; x < 18; x++) { for (let j = 0; j < 5; j++) { p.set(x, 9 + o + j, INK.silver, 0.82 - j * 0.14); p.set(x, 24 - o + j, INK.silver, 0.6 - j * 0.12); } }
  p.disc(17, 18, 5.5, INK.brass, (nx, ny) => 0.6 - (nx + ny) * 0.4); p.disc(17, 18, 1.6, INK.wood, () => 0.1, 0); p.rect(3, 13 + o, 6, 5, INK.brass, 0.6);
  return p.canvas();
};

export interface RoomSounds { punch: () => void; door: () => void; paper: () => void }
interface Session { past: Line[]; lines: Line[]; used: Set<string>; node: TalkNode | null; small: number }

/** The call board above the window, and the compartment it opens on to. */
export class Compartments {
  private board = el('div', 'callboard'); private bells: HTMLButtonElement[] = []; private slip = el('div', 'slip');
  private dlg = el('dialog', 'room'); private face = el('div', 'face'); private plate = el('div', 'nameplate'); private role = el('span', '');
  private ticket = btn('ticket', 'Punch the ticket'); private tool = el('div', 'punch'); private speech = el('div', 'speech'); private mine = el('p', 'mine'); private said = el('p', 'said');
  private replies = el('div', 'replies'); private form = el('form', 'say'); private input = el('input', '');
  private seat: Seat | null = null; private who: PassengerSpec | null = null; private live = false; private gone = false;
  private sessions = new Map<string, Session>(); private stop = new AbortController(); private slipTimer = 0; private drawn = '';

  constructor(host: HTMLElement, private snd: RoomSounds, private tip: (x: number, y: number) => void, private now: () => { hour: number; sky: WeatherKind; where: string }) {
    this.board.append(boardPaint());
    for (let k = 0; k < SEATS; k++) { const b = btn('bell', ''); b.addEventListener('click', () => { const s = save.data.aboard[k]; if (s) void this.open(s); }); this.bells.push(b); this.board.append(b); }
    const d = this.dlg, close = btn('ribbon', 'Slide the door shut'), open = punchTool(false), shut = punchTool(true);
    open.className = 'open'; shut.className = 'shut'; this.tool.append(open, shut);
    this.plate.id = 'room-name'; d.setAttribute('closedby', 'any'); d.setAttribute('aria-labelledby', 'room-name');
    close.addEventListener('click', () => d.close()); this.ticket.addEventListener('click', () => void this.press());
    this.said.setAttribute('aria-live', 'polite'); this.speech.append(paper(194, 62, 3), this.mine, this.said);
    Object.assign(this.input, { type: 'text', maxLength: 160, autocomplete: 'off', placeholder: 'say something' }); this.input.setAttribute('aria-label', 'Say something'); this.input.enterKeyHint = 'send';
    this.form.append(paper(194, 18, 9, true), this.input);
    this.form.addEventListener('submit', (e) => { e.preventDefault(); const t = this.input.value.trim(); if (t) { this.input.value = ''; void this.speak(t); } });
    d.append(roomPaint(), this.face, this.plate, this.ticket, this.tool, this.speech, this.replies, this.form, close);
    if (!('closedBy' in HTMLDialogElement.prototype)) d.addEventListener('click', (e) => {      // Safari and older WebViews
      const r = d.getBoundingClientRect();
      if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
    });
    d.addEventListener('close', () => { this.stop.abort(); this.seat = this.who = null; this.snd.door(); });
    host.append(this.board, this.slip, d);
    setInterval(() => { if (!d.open) return; this.face.classList.add('blink'); setTimeout(() => this.face.classList.remove('blink'), 140); }, 4300);
  }
  place(L: Layout, k: number) {
    Object.assign(this.board.style, { left: `${L.call.x * k}px`, top: `${L.call.y * k}px`, width: `${106 * k}px`, height: `${28 * k}px` });
    Object.assign(this.slip.style, { left: `${(L.call.x + 4) * k}px`, top: `${(L.call.y + 30) * k}px` });
    this.dlg.style.setProperty('--r', `${snap(Math.min(k * 1.5, (innerWidth - 16) / ROOM.w, (innerHeight - 24) / ROOM.h))}px`);
  }

  /** Faces at the portholes; a small amber lamp for anyone whose ticket still wants punching. */
  refresh() {
    const key = JSON.stringify([save.data.aboard, save.data.quests]); if (key === this.drawn) return; this.drawn = key;
    this.bells.forEach((b, k) => {
      const s = save.data.aboard[k], p = s && passenger(s.id); b.replaceChildren(); b.disabled = !p; const news = !!p && !!s && !!errand(p, s)?.news; b.classList.toggle('unpunched', !!s && (!s.punched || news));
      b.setAttribute('aria-label', p ? `Compartment ${k + 1}: ${p.name}${news ? ', has something to tell you' : ''}` : `Compartment ${k + 1}, empty`); if (!p) return;
      const f = paintPortrait(p.look, 20, 20, 0.52, 44, 43); for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) { const i = (y * 20 + x) * 4; if (Math.hypot(x - 9.5, y - 9.5) > 9.9) f.data[i + 3] = 0; else for (let n = 0; n < 3; n++) f.data[i + n] = f.data[i + n] * 1.3 + [16, 10, 4][n]; }
      b.append(f.canvas());
    });
  }
  /** Somebody has got down. If you were talking, they say goodbye to your face; if not, through the hatch. */
  farewell(seats: Seat[], left: Record<string, string> = {}) {
    for (const s of seats) {
      const p = passenger(s.id); this.sessions.delete(s.id); if (!p) continue; const bye = left[s.id] ? "I've left a little something in your compartment." : fill(p.bye, s, '');
      if (this.dlg.open && this.seat?.id === s.id) { this.stop.abort(); this.gone = true; this.mine.textContent = ''; this.utter(bye); this.replies.replaceChildren(); this.form.hidden = true; this.ticket.disabled = true; }
      else this.hatch(p, bye);
    }
  }

  /** Something called through the hatch, or said to your face if you are in there. */
  call(id: string, text: string) {
    const p = passenger(id); if (!p || !text) return;
    if (this.dlg.open && this.seat?.id === id) { const e = errand(p, this.seat); if (e?.news) { this.stop.abort(); this.stop = new AbortController(); this.begin(); } else { this.mine.textContent = ''; this.utter(text); } return; }
    this.hatch(p, text);
  }
  private hatch(p: PassengerSpec, text: string) {
    this.slip.replaceChildren(el('b', '', `${p.name.split(' ')[0]} `), text); this.slip.classList.add('out'); clearTimeout(this.slipTimer); this.slipTimer = window.setTimeout(() => this.slip.classList.remove('out'), 9000);
  }

  private session(s: Seat) { let q = this.sessions.get(s.id); if (!q) this.sessions.set(s.id, (q = { past: [...person(s.id).talk], lines: [], used: new Set(), node: null, small: 0 })); return q; }
  private async open(seat: Seat) {
    const p = passenger(seat.id); if (!p) return;
    this.seat = seat; this.who = p; this.gone = false; this.stop = new AbortController(); this.live = false;
    const q = this.session(seat), a = paintPortrait(p.look).canvas(), b = paintPortrait(p.look, FACE.w, FACE.h, 1, 44, 52, true).canvas(); b.className = 'lids';
    this.face.replaceChildren(a, b); this.role.textContent = p.role; this.plate.replaceChildren(el('b', '', p.name), this.role);
    this.drawTicket(); this.mine.textContent = '';
    if (!q.node || errand(p, seat)?.news) this.begin(); else this.utter([...q.lines].reverse().find((l) => l.who === 'them')?.text ?? p.smalltalk[0]);
    this.form.hidden = true; this.offer(); this.dlg.showModal(); this.snd.door();
    const mine = this.stop.signal, ok = (await ollama.ready()) && (await ollama.warm()); if (mine.aborted || this.gone) return;
    this.live = ok; if (ok) this.offer();
  }
  /** They speak first: with news if they have any, otherwise good evening. */
  private begin() {
    const s = this.seat!, p = this.who!, q = this.session(s), e = errand(p, s);
    if (e) hear(e.quest);
    q.node = e ? p.tree[e.stage.node] : opening(p); this.mine.textContent = '';
    const say = fill(q.node.say, s, this.skyLine()); q.lines.push({ who: 'them', text: say }); if (e) remember(p.id, [{ who: 'them', text: say }]);
    this.utter(say); this.refresh(); this.offer();
  }
  private skyLine() { return ({ clear: "It's clear! Oh, it's perfectly clear. Excuse me, I may cry a little.", rain: "Rain. Well. Somebody's field is delighted.", snow: "Snow! Stars you can catch. Cheating, but lovely.", fog: "Fog. They're still up there, you know. They're only being private." })[this.now().sky]; }

  private drawTicket() {
    const s = this.seat!, t = this.ticket, to = s.to ? world.place(s.to).name : 'Somewhere'; t.replaceChildren(ticketPaint(s.punched), el('b', '', to), el('span', 'from', `from ${world.place(s.from).name}`), el('span', 'kind', s.to ? 'night single' : 'open, until found'));
    t.disabled = s.punched; t.setAttribute('aria-label', s.punched ? `Ticket to ${to}, punched` : `Punch the ticket to ${to}`);
  }
  private async press() {
    const s = this.seat, p = this.who; if (!s || !p || s.punched || this.gone || this.ticket.disabled) return; this.ticket.disabled = true;
    const t = this.tool, R = (v: number) => `calc(var(--r) * ${v})`, away = `translate(${R(70)},${R(34)}) rotate(14deg)`;
    t.classList.add('on'); await t.animate([{ transform: away, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.9,.3,1)' }).finished;
    t.classList.add('bite'); this.snd.punch(); punch(s.id); { const r = this.ticket.getBoundingClientRect(); this.tip(r.right - r.width * 0.2, r.top + r.height * 0.5); }
    if (this.seat?.id === s.id) {
      this.seat = { ...s, punched: true }; this.drawTicket(); this.refresh();
      const bit = new Paint(13, 13); for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) if (moon(x - 6, y - 6)) bit.set(x, y, INK.paper, 0.85, 0.2);
      const c = bit.canvas(); c.className = 'bit'; this.dlg.append(c);
      c.animate([{ transform: 'none' }, { transform: `translate(${R(-9)},${R(60)}) rotate(160deg)`, offset: 0.5, easing: 'ease-in' }, { transform: `translate(${R(4)},${R(152)}) rotate(330deg)`, opacity: 1, offset: 0.95 }, { transform: `translate(${R(4)},${R(154)}) rotate(330deg)`, opacity: 0 }], { duration: 1500, easing: 'ease-in' }).finished.then(() => c.remove(), () => c.remove());
      this.ticket.animate([{ translate: '0 0' }, { translate: `0 ${R(2)}` }, { translate: '0 0' }], { duration: 130 });
      this.mine.textContent = ''; this.utter(p.punched); this.session(s).lines.push({ who: 'them', text: p.punched }); this.offer();
    }
    await new Promise((r) => setTimeout(r, 170)); t.classList.remove('bite');
    await t.animate([{ transform: 'none', opacity: 1 }, { transform: away, opacity: 0 }], { duration: 320, easing: 'ease-in' }).finished; t.classList.remove('on');
  }

  private utter(text: string) {
    this.speech.classList.remove('thinking'); this.said.textContent = text; this.said.classList.remove('tight');
    if (this.dlg.open && this.said.scrollHeight > this.said.clientHeight + 1) this.said.classList.add('tight');           // never more than three lines
  }
  /** Lines you might say. With Ollama awake you can also just write your own. */
  private offer() {
    const p = this.who, s = this.seat; if (!p || !s || this.gone) return;
    const q = this.session(s), key = (to: string, line: string) => `${to}|${line}`, fresh = (n: TalkNode | null) => (n?.choices ?? []).filter((c) => !q.used.has(key(c.to, c.line)) && !(s.punched && c.to === 'ticket'));
    const e = errand(p, s), hub = e ? p.tree[e.stage.node] : opening(p);
    let list = fresh(q.node); if (!list.length) list = fresh(hub);
    this.form.hidden = !this.live; this.replies.replaceChildren();
    if (this.live && !e && q.lines.some((l) => l.who === 'you')) list = [];
    for (const c of list.slice(0, this.live ? 2 : 3)) {
      const b = btn('reply', ''); b.append(paper(190, 18, c.line.length, true), el('span', '', c.line));
      b.addEventListener('click', () => { q.used.add(key(c.to, c.line)); if (this.live && !e) { if (c.set) remember(p.id, [], c.set); void this.speak(c.line); return; } const n = p.tree[c.to]; q.node = n; this.snd.paper(); this.exchange(c.line, fill(n.say, s, this.skyLine()), c.set); this.offer(); });
      this.replies.append(b);
    }
    if (!this.live && !list.length) { const b = btn('reply', ''); b.append(paper(190, 18, 5, true), el('span', '', "I'll leave you to the window.")); b.addEventListener('click', () => this.dlg.close()); this.replies.append(b); }
  }
  private exchange(you: string, them: string, flag?: string) {
    const s = this.seat!, q = this.session(s), both: Line[] = [{ who: 'you', text: you }, { who: 'them', text: them }];
    q.lines.push(...both); remember(s.id, both, flag); this.mine.textContent = you; this.utter(them);
  }
  private async speak(text: string) {
    const p = this.who, s = this.seat; if (!p || !s || this.gone || this.speech.classList.contains('thinking')) return;
    const q = this.session(s), mine = this.stop.signal; this.snd.paper(); this.mine.textContent = text; this.said.textContent = ''; this.speech.classList.add('thinking'); this.replies.replaceChildren();
    const e = errand(p, s), knows = e ? `${e.quest.about} ${e.stage.knows}` : undefined;
    const answer = await ollama.reply(p, s, q.past, [...q.lines, { who: 'you', text }], { ...this.now(), knows }, mine);
    if (mine.aborted || this.gone) { return; }
    this.exchange(text, answer ?? p.smalltalk[q.small++ % p.smalltalk.length]);
    if (!answer) this.live = false;                                                             // the model has nodded off: back to written lines
    this.offer(); if (this.live) this.input.focus();
  }
}
