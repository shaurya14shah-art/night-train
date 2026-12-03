import { INK, Paint } from '../art/canvas';
import type { Choice } from '../core/ride';
import { save } from '../core/save';
import { clamp } from '../core/util';
import { world, type Side } from '../core/world';
import type { Layout } from './cabin';

const W = 150, H = 136, PX = 75, PY = 118, THROW = 0.5;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string) => Object.assign(document.createElement(tag), { className: cls });

const paint = (a: number) => {
  const p = new Paint(W, H), dx = Math.sin(a), dy = -Math.cos(a);
  for (let y = PY - 40; y <= PY + 4; y++) for (let x = PX - 42; x <= PX + 42; x++) {            // toothed brass quadrant
    const ex = x - PX, ey = y - PY, d = Math.hypot(ex, ey), t = Math.atan2(ex, -ey);
    if (Math.abs(t) > 0.86 || d > 40 || d < 29) continue;
    if (d > 37.6 && Math.sin(t * 46) > 0.1) continue;
    const notch = Math.abs(Math.abs(t) - THROW) < 0.05 && d > 34;
    p.set(x, y, INK.brass, notch ? 0.05 : 0.56 - t * 0.28 + (d > 36 ? 0.2 : d < 30.5 ? -0.3 : 0));
  }
  for (const s of [-1, 1]) for (let k = 0; k < 38; k++) for (let i = 0; i < 4; i++) p.set(PX + s * (4 + k * 0.72) + i - 2, PY + 4 - k * 0.72, INK.silver, 0.34 - i * 0.07);
  for (let y = 0; y < 110; y++) {                                                                // iron shaft, then a worn wooden grip
    const grip = y > 82, r = y > 106 ? 2.4 : grip ? 4.6 + Math.sin(((y - 82) / 26) * Math.PI) * 1.4 : y > 79 ? 5 : 3.4 - y * 0.012;
    for (let i = -r; i <= r; i += 0.5) {
      const n = i / r, ink = grip ? INK.wood : y > 79 ? INK.brass : INK.silver;
      p.set(PX + dx * y - dy * i, PY + dy * y + dx * i, ink, (grip ? 0.66 : y > 79 ? 0.6 : 0.42) - n * 0.4 + (Math.abs(n + 0.4) < 0.2 ? 0.2 : 0), 0.4);
    }
  }
  for (let y = 46; y < 96; y++) p.set(PX + dx * y - dy * 8, PY + dy * y + dx * 8, INK.silver, 0.72, 0); // the catch you squeeze
  for (let i = 3; i < 9; i++) p.set(PX + dx * 48 - dy * i, PY + dy * 48 + dx * i, INK.silver, 0.5, 0);
  p.disc(PX, PY, 7.5, INK.brass, (nx, ny) => 0.55 - (nx + ny) * 0.42); p.disc(PX, PY, 2.4, INK.wood, () => 0.1, 0);
  p.rect(PX - 47, PY + 5, 95, 11, INK.silver, (i, j) => (j === 0 ? 0.6 : j > 8 ? 0.06 : 0.26 - Math.abs(i - 47) * 0.002), 0.3);
  for (const x of [-41, -14, 14, 41]) p.disc(PX + x, PY + 10, 1.6, INK.brass, () => 0.6, 0);
  return p;
};
const platePaint = () => { const p = new Paint(84, 24); p.rect(0, 0, 84, 24, INK.enamel, (i, j) => { const e = Math.min(i, j, 83 - i, 23 - j); return e === 0 ? 0 : e === 2 ? 0.16 : (i === 4 || i === 79) && j > 10 && j < 13 ? 0.1 : 0.82 - j * 0.006; }, 0.4); return p.canvas(); };

/** The signalman's lever. It rises before a fork and sinks away once the wheels are over the points. */
export class Lever {
  private box = el('div', 'lever'); private canvas = el('canvas', 'p'); private handle = el('div', 'grip');
  private plates: Record<Side, HTMLButtonElement>;
  private angle = 0; private aim = 0; private drawn = NaN; private held = false; private k = 2; private up = false; private notch = 0;

  constructor(host: HTMLElement, private on: { pick: (s: Side) => void; tick: () => void; rise: () => void }) {
    this.canvas.width = W; this.canvas.height = H;
    const plate = (side: Side) => {
      const b = el('button', `lplate ${side}`); b.type = 'button';
      b.append(platePaint(), el('span', '')); b.addEventListener('click', () => on.pick(side)); return b;
    };
    this.plates = { left: plate('left'), right: plate('right') };
    this.box.append(this.canvas, this.handle, this.plates.left, this.plates.right);
    this.box.inert = true; host.append(this.box);
    const h = this.handle;
    h.addEventListener('pointerdown', (e) => { h.setPointerCapture(e.pointerId); this.held = true; });
    h.addEventListener('pointermove', (e) => {
      if (!this.held) return;
      const r = this.canvas.getBoundingClientRect(), a = clamp(Math.atan2(e.clientX - r.x - PX * this.k, r.y + PY * this.k - e.clientY), -THROW, THROW);
      this.angle = a; const n = Math.round(a * 14); if (n !== this.notch) { this.notch = n; on.tick(); }
      if (Math.abs(a) > THROW * 0.86) on.pick(a < 0 ? 'left' : 'right');
    });
    h.addEventListener('lostpointercapture', () => { this.held = false; });
  }
  place(L: Layout, k: number) {
    this.k = k; const tight = L.W < 480;
    Object.assign(this.box.style, { left: `${(L.W / 2 - PX) * k}px`, top: `${(L.ledge + 10 - H) * k}px`, width: `${W * k}px`, height: `${H * k}px` });
    this.box.classList.toggle('tight', tight);
  }
  /** Follow the ride: show the lever with its two plates, or put it away. */
  sync(c: Choice | null, dt: number) {
    if (!!c !== this.up) {
      this.up = !!c; this.box.classList.toggle('up', this.up); this.box.inert = !this.up;
      if (c) {
        this.angle = this.aim = 0; this.on.rise();
        for (const side of ['left', 'right'] as Side[]) {
          const to = c.ways[side], b = this.plates[side], s = world.leadsTo(c.at, to), known = s && save.data.stubs[s.id], label = s ? (known ? s.name : s.hint) : 'who knows';
          const span = b.querySelector('span')!; span.textContent = label; span.className = known ? '' : 'chalk';
          b.setAttribute('aria-label', `Take the ${side} line: ${label}`);
        }
      }
    }
    if (c) this.aim = c.picked === 'left' ? -THROW : c.picked === 'right' ? THROW : 0;
    for (const side of ['left', 'right'] as Side[]) { this.plates[side].classList.toggle('on', c?.picked === side); this.plates[side].setAttribute('aria-pressed', String(c?.picked === side)); }
    if (!this.held) this.angle += (this.aim - this.angle) * (1 - Math.exp(-dt * 20));
    const a = Math.round(this.angle * 70) / 70;
    if (this.up && a !== this.drawn) {
      this.drawn = a; const p = paint(a), g = this.canvas.getContext('2d')!;
      g.putImageData(new ImageData(p.data, W, H), 0, 0);
      Object.assign(this.handle.style, { left: `${(PX + Math.sin(a) * 94 - 15) * this.k}px`, top: `${(PY - Math.cos(a) * 94 - 20) * this.k}px`, width: `${30 * this.k}px`, height: `${48 * this.k}px` });
    }
  }
}
