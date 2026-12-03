import { clamp, lerp } from '../core/util';
import type { Layout } from './cabin';
import { VOL_SWEEP } from './cabin';

type Handlers = {
  volume: (v: number) => void; volumeHeld: (held: boolean) => void; detent: () => void;
  lamp: () => void; tea: () => void; cord: (down: boolean) => void;
};

/** Native controls laid over the painted ones: keyboard and screen readers get them for free. */
export class Controls {
  private dial = document.createElement('input');
  private lamp = this.button('Cabin lamp');
  private tea = this.button('Glass of tea');
  private cord = this.button('Whistle cord');
  readonly plate = Object.assign(document.createElement('div'), { className: 'plate' });
  readonly tag = Object.assign(document.createElement('div'), { className: 'tag', textContent: '' });
  /** Where we are bound, engraved under the route strip. */
  readonly bound = Object.assign(document.createElement('div'), { className: 'bound', innerHTML: '<span></span><span></span>' });
  journey(from: string, to: string) { const [a, b] = this.bound.children; if (a.textContent !== from) a.textContent = from; if (b.textContent !== to) b.textContent = to; }
  private notch: number;

  constructor(private host: HTMLElement, private on: Handlers, volume: number) {
    const d = this.dial;
    Object.assign(d, { type: 'range', min: '0', max: '100', step: '1', value: String(Math.round(volume * 100)), className: 'spot' });
    d.setAttribute('aria-label', 'Volume');
    this.notch = this.notchOf(volume);
    d.addEventListener('input', () => this.emit(Number(d.value) / 100));
    const turn = (e: PointerEvent) => {
      const r = d.getBoundingClientRect(), a = Math.atan2(e.clientX - r.x - r.width / 2, r.y + r.height / 2 - e.clientY);
      const v = clamp((a + VOL_SWEEP) / (2 * VOL_SWEEP)), now = Number(d.value) / 100;
      if (Math.abs(v - now) > 0.6) return;             // don't leap across the gap at the bottom
      d.value = String(Math.round(v * 100)); this.emit(Number(d.value) / 100);
    };
    d.addEventListener('pointerdown', (e) => { e.preventDefault(); d.focus({ focusVisible: false } as FocusOptions); d.setPointerCapture(e.pointerId); on.volumeHeld(true); turn(e); });
    d.addEventListener('pointermove', (e) => { if (d.hasPointerCapture(e.pointerId)) turn(e); });
    d.addEventListener('lostpointercapture', () => on.volumeHeld(false));
    d.addEventListener('wheel', (e) => { e.preventDefault(); d.value = String(Number(d.value) - Math.sign(e.deltaY) * 3); this.emit(Number(d.value) / 100); }, { passive: false });

    this.lamp.addEventListener('click', on.lamp);
    this.tea.addEventListener('click', on.tea);
    const c = this.cord; let held = false;
    const pull = (v: boolean) => { if (v !== held) { held = v; on.cord(v); } };
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); pull(true); });
    c.addEventListener('lostpointercapture', () => pull(false));
    c.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); pull(true); } });
    c.addEventListener('keyup', () => pull(false)); c.addEventListener('blur', () => pull(false));
    host.append(this.plate, this.bound, this.tag, this.cord, this.lamp, this.tea, d);
  }
  private button(label: string) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'spot press'; b.setAttribute('aria-label', label); return b;
  }
  private notchOf = (v: number) => Math.round(v * 24);
  private emit(v: number) {
    this.on.volume(v); this.dial.setAttribute('aria-valuetext', `${Math.round(v * 100)} percent`);
    const n = this.notchOf(v); if (n !== this.notch) { this.notch = n; this.on.detent(); }
  }
  place(L: Layout, k: number) {
    const put = (el: HTMLElement, x: number, y: number, w: number, h: number) => Object.assign(el.style, { left: `${x * k}px`, top: `${y * k}px`, width: `${w * k}px`, height: `${h * k}px` });
    put(this.dial, L.volume.x - 26, L.volume.y - 26, 52, 52);
    put(this.lamp, L.lamp.x - 26, L.lamp.y - 64, 52, 66);
    put(this.tea, L.tea.x - 12, L.tea.y - 28, 30, 30);
    put(this.cord, L.cord.x - 16, 0, 32, 122);
    put(this.plate, L.plaque.x, L.plaque.y, L.plaque.w, L.plaque.h);
    this.bound.hidden = !L.route; if (L.route) put(this.bound, L.route.x, L.route.y + 17, L.route.w, 14);
    this.bound.style.fontSize = `${8.5 * k}px`; if (!L.route) this.bound.style.display = 'none'; else this.bound.style.display = '';
    this.plate.style.fontSize = `${12.5 * k}px`;
    this.tag.style.fontSize = `${8 * k}px`;
    this.host.style.setProperty('--px', `${k}px`);
  }
  placeTag(b: { x: number; y: number; w: number; h: number }, k: number, show: boolean) {
    Object.assign(this.tag.style, { left: `${b.x * k}px`, top: `${b.y * k}px`, width: `${b.w * k}px`, height: `${b.h * k}px`, opacity: show ? '1' : '0' });
  }
  light(v: number) { this.plate.style.opacity = String(lerp(0.75, 1, v)); }
}
