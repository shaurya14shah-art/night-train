import { Container, Sprite, Texture } from 'pixi.js';
import { INK, Paint, wood, type Ink } from '../art/canvas';
import { clamp, hash, lerp, type RGB } from '../core/util';
import { bayer } from '../art/raster';
import { Quad, f, v3 } from './quad';

export interface Rect { x: number; y: number; w: number; h: number }
export interface Layout {
  W: number; H: number; win: Rect; ledge: number; board: number; plaque: Rect;
  lamp: { x: number; y: number }; tea: { x: number; y: number }; cord: { x: number; y: number };
  stub: { x: number; y: number }; stamp: { x: number; y: number }; album: { x: number; y: number };
  /** The compartment call board, up beside the name plate. */
  call: { x: number; y: number };
  /** The key to your own compartment, on its hook. */
  key: { x: number; y: number };
  /** The sliding hatch through to the baggage car. */
  hatch: { x: number; y: number };
  /** The field journal, lying on the album. */
  journal: { x: number; y: number };
  /** The map drawer, let into the instrument board. */
  map: Rect;
  /** Brass strip showing the line; null when there is no room for it. */
  route: Rect | null;
  clock: { x: number; y: number }; speed: { x: number; y: number }; glass: { x: number; y: number }; volume: { x: number; y: number };
}

export function layoutFor(W: number, H: number): Layout {
  const board = H - 67, ledge = board - 24, side = W < 480 ? 16 : 30;
  const win = { x: side, y: 34, w: W - side * 2, h: ledge - 42 };
  const tight = W < 480, gap = tight ? 54 : 66, cy = board + 33, cx = tight ? 34 + gap : Math.round(W / 2);
  return {
    W, H, win, ledge, board,
    plaque: { x: Math.round(W / 2) - 62, y: 5, w: 124, h: 20 },
    lamp: { x: win.x + (tight ? 64 : 92), y: ledge + 5 }, tea: { x: win.x + (tight ? 112 : 152), y: ledge + 7 },
    cord: { x: win.x + win.w - (tight ? 62 : 92), y: 0 },
    stub: { x: Math.round(W / 2), y: ledge + 12 }, stamp: { x: Math.round(W / 2) + 70, y: ledge + 10 }, album: { x: Math.round(W / 2) + (tight ? 118 : 128), y: ledge + 10 },
    key: tight ? { x: win.x + 4, y: win.y + 8 } : { x: Math.round((side + 106 + W / 2 - 62) / 2) - 20, y: 4 },
    hatch: { x: tight ? W - 58 : Math.round((W / 2 + 62 + win.x + win.w - 92) / 2) - 23, y: 5 },
    call: { x: tight ? 3 : side, y: 3 },
    journal: { x: Math.round(W / 2) + (tight ? 116 : 126), y: ledge - 4 },
    map: (() => { const a = cx + gap + 29, b = W - (tight ? 34 : 66) - 32, w = Math.min(104, b - a - 6); return { x: Math.round((a + b - w) / 2), y: cy - 15, w, h: 31 }; })(),
    route: cx - gap - 30 - 22 > 100 ? { x: 22, y: cy - 14, w: Math.min(230, cx - gap - 30 - 22), h: 14 } : null,
    clock: { x: cx - gap, y: cy }, speed: { x: cx, y: cy }, glass: { x: cx + gap, y: cy },
    volume: { x: W - (tight ? 34 : 66), y: cy },
  };
}

const R = 23;
const bezel = (p: Paint, cx: number, cy: number, r: number) => {
  p.disc(cx, cy + 2, r + 2, INK.wood, () => 0.02, 0);
  p.disc(cx, cy, r, INK.brass, (nx, ny, d) => { const k = d / r; return k > 0.9 ? 0.5 - (nx + ny) * 0.42 : 0.5 + (nx + ny) * 0.4; });
};
const face = (p: Paint, cx: number, cy: number, r: number) =>
  p.disc(cx, cy, r, INK.enamel, (nx, ny, d) => (d > r - 1.2 ? 0.18 : 0.74 - (nx + ny) * 0.1 - (ny < -0.6 ? 0.15 : 0)), 0.4);

/** A round instrument whose hands are redrawn pixel by pixel only when they have moved. */
class Gauge {
  readonly sprite: Sprite;
  private key = '';
  constructor(x: number, y: number, private draw: (p: Paint, v: number[]) => void, private w = 55, private h = 55) {
    this.sprite = new Sprite(Texture.EMPTY);
    this.sprite.position.set(x - Math.floor(w / 2), y - Math.floor(h / 2));
  }
  set(...v: number[]) {
    const key = v.join();
    if (key === this.key) return;
    this.key = key;
    const p = new Paint(this.w, this.h); this.draw(p, v);
    const old = this.sprite.texture; this.sprite.texture = p.texture();
    if (old !== Texture.EMPTY) old.destroy(true);
  }
}
const C = 27;
const hand = (p: Paint, a: number, len: number, back: number, ink: Ink, s: number, fat = false) => {
  const dx = Math.sin(a), dy = -Math.cos(a);
  p.line(C - dx * back, C - dy * back, C + dx * len, C + dy * len, ink, s);
  if (fat) p.line(C - dx * back + dy * 0.8, C - dy * back - dx * 0.8, C + dx * (len - 3) + dy * 0.8, C + dy * (len - 3) - dx * 0.8, ink, s);
};

const drawClock = (p: Paint, [min]: number[]) => {
  bezel(p, C, C, R); face(p, C, C, R - 4);
  for (let i = 0; i < 60; i += 5) { const a = (i / 60) * 6.2832, l = i % 15 ? 2 : 4; for (let k = 0; k < l; k++) p.set(C + Math.sin(a) * (17 - k), C - Math.cos(a) * (17 - k), INK.wood, 0.1, 0); }
  hand(p, ((min / 720) % 1) * 6.2832, 9, 2, INK.wood, 0.05, true);
  hand(p, ((min / 60) % 1) * 6.2832, 15, 3, INK.wood, 0.05);
  p.disc(C, C, 1.5, INK.brass, () => 0.7, 0);
};
const SWEEP = 2.2;
const drawSpeed = (p: Paint, [v]: number[]) => {
  bezel(p, C, C, R); face(p, C, C, R - 4);
  for (let k = 0; k <= 10; k++) { const a = lerp(-SWEEP, SWEEP, k / 10), l = k % 5 ? 2 : 5; for (let i = 0; i < l; i++) p.set(C + Math.sin(a) * (17 - i), C - Math.cos(a) * (17 - i), k > 8 ? INK.red : INK.wood, k > 8 ? 0.5 : 0.1, 0); }
  // a tiny wheel, so you know what it is counting
  for (let a = 0; a < 6.28; a += 0.2) p.set(C + Math.cos(a) * 3.6, C + 9 + Math.sin(a) * 3.6, INK.wood, 0.25, 0);
  p.line(C - 3, C + 9, C + 3, C + 9, INK.wood, 0.25); p.line(C, C + 6, C, C + 12, INK.wood, 0.25);
  hand(p, lerp(-SWEEP, SWEEP, v / 100), 15, 4, INK.red, 0.45, true);
  p.disc(C, C, 2, INK.brass, (nx, ny) => 0.6 - (nx + ny) * 0.3, 0);
};
const GLYPH: Record<string, string[]> = {
  clear: ['..##.', '.##..', '##...', '.##.#', '..##.'],
  fog: ['.....', '####.', '.....', '.####', '.....'],
  rain: ['..#..', '.###.', '#####', '#####', '.###.'],
  snow: ['#.#.#', '.###.', '#####', '.###.', '#.#.#'],
};
export const DIALS = ['clear', 'fog', 'rain', 'snow'] as const;
const drawGlass = (p: Paint, [v]: number[]) => {
  bezel(p, C, C, R); face(p, C, C, R - 4);
  DIALS.forEach((k, i) => {
    const a = lerp(-1.65, 1.65, i / 3), gx = Math.round(C + Math.sin(a) * 12.5), gy = Math.round(C - Math.cos(a) * 12.5);
    GLYPH[k].forEach((row, y) => [...row].forEach((c, x) => c === '#' && p.set(gx + x - 2, gy + y - 2, INK.wood, 0.15, 0)));
  });
  p.line(C - 5, C + 11, C + 5, C + 11, INK.wood, 0.3);
  hand(p, lerp(-1.65, 1.65, v / 3), 9, 5, INK.wood, 0.05, true);
  p.disc(C, C, 2, INK.brass, (nx, ny) => 0.6 - (nx + ny) * 0.3, 0);
};
export const VOL_SWEEP = 2.35;
const drawVolume = (p: Paint, [v, down]: number[]) => {
  for (let k = 0; k <= 12; k++) {
    const a = lerp(-VOL_SWEEP, VOL_SWEEP, k / 12), on = k / 12 <= v + 0.01 && v > 0, r = 0.5 + k / 14;
    p.disc(C + Math.sin(a) * 24, C - Math.cos(a) * 24, r, on ? INK.brass : INK.wood, () => (on ? 0.95 : 0.02), 0);
  }
  const a0 = lerp(-VOL_SWEEP, VOL_SWEEP, v), o = down ? 1 : 0;
  p.disc(C, C + 3, 19, INK.wood, () => 0.0, 0);
  p.disc(C, C + o, 18, INK.brass, (nx, ny, d) => {
    const a = Math.atan2(ny, nx);
    if (d > 14.5) return 0.42 - (nx + ny) * 0.42 + (Math.sin((a - a0) * 26) > 0 ? 0.14 : -0.16);  // knurled rim turns with the hand
    if (d > 13.3) return 0.1;
    return 0.5 + 0.36 * Math.cos(2 * (a + 0.9)) * (d / 14) - (nx + ny) * 0.12;                       // turned-brass sheen stays put
  }, 0.5);
  for (let i = 6; i < 13; i++) { p.set(C + Math.sin(a0) * i, C + o - Math.cos(a0) * i, INK.wood, 0, 0); p.set(C + Math.sin(a0 + 0.1) * i, C + o - Math.cos(a0 + 0.1) * i, INK.brass, 1, 0); }
  p.disc(C, C + o, 2.5, INK.brass, (nx, ny) => 0.55 - (nx + ny) * 0.45, 0);
};

/** A slotted brass rule: a pin for each station and a little red marker that creeps along it. */
const drawRoute = (n: number) => (p: Paint, [px]: number[]) => {
  const w = p.w, x0 = 7, x1 = w - 8;
  p.rect(0, 3, w, 10, INK.brass, (i, j) => (j === 0 ? 0.85 : j === 9 ? 0.2 : 0.58 + 0.12 * Math.sin(i * 0.07)));
  for (let x = x0; x <= x1; x++) { p.set(x, 7, INK.wood, 0, 0); p.set(x, 8, INK.wood, 0.1, 0); }
  for (let k = 0; k < n; k++) { const x = x0 + Math.round((k / (n - 1)) * (x1 - x0)); p.disc(x, 7.5, 2.6, INK.brass, (nx, ny) => 0.6 - (nx + ny) * 0.5, 0); p.set(x, 7, INK.wood, 0.1, 0); p.set(x, 8, INK.wood, 0.1, 0); }
  const m = x0 + px; for (let j = 0; j < 8; j++) for (let i = -3 + Math.floor(j / 2); i <= 3 - Math.floor(j / 2); i++) p.set(m + i, j, INK.red, 0.62 - i * 0.12 - j * 0.03, 0);
};

export class Cabin {
  readonly root = new Container();
  private base: Sprite; private lit: Sprite; private shadeOn: Sprite; private teaSprite: Sprite; private steam: Quad; private halo: Quad;
  private cordC = new Container(); private tag: Sprite;
  private clock: Gauge; private speed: Gauge; private glass: Gauge; private volume: Gauge; private route: Gauge | null = null;
  private textures: Texture[] = [];
  private cordPull = 0; private cordVel = 0; private sway = 0; private swayV = 0; private teaHop = 0; private needle = 0;
  lamp = 1; litAtLedge = 1; pulling = 0; volumeDown = false; tagOn = true;

  /** What the lamp gives off, relative to plain amber. */
  private glowRGB: RGB; private velvet: Ink; private shadeInk: Ink;
  constructor(readonly L: Layout, stations: number, style: { velvet?: Ink; shade?: Ink; light?: RGB } = {}) {
    this.glowRGB = style.light ?? [1.25, 0.86, 0.5]; this.velvet = style.velvet ?? INK.velvet; this.shadeInk = style.shade ?? INK.shade;
    const still = new Paint(L.W, L.H);
    this.paintWalls(still); this.paintCurtains(still); this.paintLamp(still);
    this.base = this.sprite(still);
    this.lit = this.sprite(this.lampLight(still)); this.lit.blendMode = 'add';
    this.shadeOn = this.sprite(this.glowingShade()); this.shadeOn.position.set(L.lamp.x - 32, L.lamp.y - 66);
    this.teaSprite = this.sprite(this.paintTea()); this.teaSprite.position.set(L.tea.x - 15, L.tea.y - 27);
    this.steam = new Quad(26, 46, `uniform float uTime,uAmt; void main(){ vec2 p=floor(vUV*uSize); float h=1.-vUV.y;
      float x=p.x-13.+sin(h*5.-uTime*.8)*3.*h+(noise(vec2(h*3.-uTime*.5,2.))-.5)*9.*h; float w=1.3+4.*h;
      float a=exp(-x*x/(w*w))*smoothstep(1.,.35,h)*smoothstep(0.,.1,h)*noise(vec2(p.x*.2,p.y*.12+uTime*1.1));
      a=floor(a*5.+bayer(p))/5.*uAmt; finalColor=vec4(vec3(.8,.82,.88)*a,a); }`, { uTime: f(), uAmt: f(0.3) });
    this.steam.mesh.position.set(L.tea.x - 13, L.tea.y - 68);

    this.halo = new Quad(280, 240, `uniform float uAmt; uniform vec3 uTone; void main(){ vec2 p=floor(vUV*uSize); vec2 d=(p-uSize*.5)/vec2(1.1,.95); float r=length(d);
      float a=exp(-r/30.)*.30*smoothstep(118.,40.,r); a=floor(a*26.+bayer(p))/26.*uAmt; finalColor=vec4(uTone*a,0.); }`, { uAmt: f(1), uTone: v3(this.glowRGB.map((v, i) => v * [0.8, 0.72, 0.56][i])) });
    this.halo.mesh.position.set(L.lamp.x - 140, L.lamp.y - 168);

    this.clock = new Gauge(L.clock.x, L.clock.y, drawClock); this.speed = new Gauge(L.speed.x, L.speed.y, drawSpeed);
    this.glass = new Gauge(L.glass.x, L.glass.y, drawGlass); this.volume = new Gauge(L.volume.x, L.volume.y, drawVolume);

    if (L.route) { const r = L.route; this.route = new Gauge(r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2), drawRoute(stations), r.w, r.h); }

    const rope = this.sprite(this.paintRope()); rope.anchor.set(0.5, 0); rope.y = -40;
    this.tag = this.sprite(this.paintTag()); this.tag.position.set(-55, 86);
    this.cordC.addChild(this.tag, rope); this.cordC.position.set(L.cord.x, 0);
    this.root.addChild(this.base, this.lit, this.shadeOn, this.halo.mesh, this.steam.mesh, this.teaSprite, this.clock.sprite, this.speed.sprite, this.glass.sprite, this.volume.sprite, this.cordC);
    if (this.route) this.root.addChild(this.route.sprite);
  }
  private sprite(p: Paint) { const t = p.texture(); this.textures.push(t); return new Sprite(t); }

  private paintWalls(p: Paint) {
    const { W, H, win, ledge, board } = this.L;
    const corner = (x: number, y: number, grow: number) => {       // signed distance to the rounded pane
      const r = 13 + grow, hx = win.w / 2 + grow - r, hy = win.h / 2 + grow - r;
      const qx = Math.abs(x + 0.5 - win.x - win.w / 2) - hx, qy = Math.abs(y + 0.5 - win.y - win.h / 2) - hy;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
    };
    for (let y = 0; y < ledge; y++) for (let x = 0; x < W; x++) {
      const d = corner(x, y, 0);
      if (d < 0) {                                                  // a whisper of shade where glass meets frame
        if (d > -5) p.rgb(x, y, [4, 5, 12], [0.75, 0.5, 0.34, 0.2, 0.1][Math.floor(-d)] * (y < win.y + win.h / 2 ? 1 : 0.6));
        continue;
      }
      const up = y < win.y + win.h / 2, left = x < win.x + win.w / 2;
      const nearY = Math.min(Math.abs(y - win.y), Math.abs(y - win.y - win.h)) < Math.min(Math.abs(x - win.x), Math.abs(x - win.x - win.w)) || (x > win.x + 10 && x < win.x + win.w - 10);
      if (d < 3) { p.set(x, y, INK.brass, (nearY ? (up ? 0.3 : 0.82) : left ? 0.42 : 0.72) + (d < 1 ? -0.15 : d < 2 ? 0.2 : -0.2) + (((x + y) * 7) % 31 === 0 ? -0.2 : 0)); continue; }
      if (d < 11) {                                                 // rounded moulding
        const k = (d - 3) / 8, roll = Math.sin(k * 3.1416);
        p.set(x, y, INK.wood, wood(x, y, nearY ? 'x' : 'y', 0.2 + roll * 0.42 + (nearY ? (up ? -0.1 : 0.16) : 0) - (k > 0.9 ? 0.25 : 0), 5)); continue;
      }
      
      let s = wood(x, y, 'y', 0.34, 9);
      if (d < 13) s -= 0.22;
      if (y === 29 || y === 2) s += 0.25; if (y === 30 || y === 3) s -= 0.3;
      p.set(x, y, INK.wood, s);
    }
    // brass screws in the frame
    for (const x of [win.x + 18, win.x + win.w - 18]) for (const y of [win.y - 7, win.y + win.h + 6]) p.disc(x, y, 1.6, INK.brass, (nx, ny) => 0.6 - (nx + ny) * 0.3, 0);
    // curtain rail
    for (let x = win.x - 8; x < win.x + win.w + 8; x++) for (let k = 0; k < 4; k++) p.set(x, win.y + 3 + k, INK.brass, [0.72, 0.95, 0.5, 0.12][k]);
    // the ledge: a polished top and a rounded nosing
    for (let y = ledge; y < board; y++) for (let x = 0; x < W; x++) {
      const k = y - ledge;
      let s = k < 13 ? wood(x, y * 2.2, 'x', 0.5 + k * 0.012, 21) : k < 20 ? wood(x, y, 'x', [0.95, 0.82, 0.66, 0.5, 0.36, 0.22, 0.1][k - 13], 22) : 0.02;
      if (k < 2) s -= 0.35;
      p.set(x, y, INK.wood, s, k >= 13 ? 0.35 : 0.6);
    }
    // the instrument board, with an inlaid brass line
    for (let y = board; y < H; y++) for (let x = 0; x < W; x++) {
      let s = wood(x, y, 'x', 0.27, 31) - (y - board < 5 ? 0.22 - (y - board) * 0.04 : 0);
      const ex = Math.min(x - 10, W - 11 - x), ey = Math.min(y - board - 7, H - 5 - y), e = Math.min(ex, ey);
      if (e === 0 && !(ex < 4 && ey < 4)) { p.set(x, y, INK.brass, 0.55 + (y < board + 10 ? 0.15 : 0)); continue; }
      if (e === 1) s -= 0.2;
      p.set(x, y, INK.wood, s);
    }
    // the map drawer: a panel, a brass card-holder and a pull
    const d = this.L.map;
    p.rect(d.x, d.y, d.w, d.h, INK.wood, (i, j) => { const e = Math.min(i, j, d.w - 1 - i, d.h - 1 - j); return e === 0 ? 0 : e === 1 ? (j === 1 || i === 1 ? 0.7 : 0.16) : wood(i + 300, j + 70, 'x', 0.44, 41); });
    const mx = d.x + Math.floor(d.w / 2);
    p.rect(mx - 23, d.y + 4, 47, 13, INK.brass, (i, j) => (Math.min(i, j, 46 - i, 12 - j) === 0 ? (j === 0 ? 0.95 : 0.5) : 0.25)); p.rect(mx - 21, d.y + 6, 43, 9, INK.paper, (i, j) => 0.72 + (hash(i * 7 + j * 331) - 0.5) * 0.12);
    p.rect(mx - 8, d.y + 22, 17, 4, INK.brass, (_i, j) => [0.9, 0.65, 0.4, 0.15][j]); p.rect(mx - 7, d.y + 26, 15, 1, INK.wood, 0);
    // name plate
    const q = this.L.plaque;
    p.rect(q.x + 1, q.y + 2, q.w, q.h, INK.wood, 0);
    p.rect(q.x, q.y, q.w, q.h, INK.brass, (i, j) => {
      const e = Math.min(i, j, q.w - 1 - i, q.h - 1 - j);
      return e === 0 ? (j === 0 || i === 0 ? 0.9 : 0.3) : e === 2 ? 0.38 : 0.62 + 0.14 * Math.sin(i * 0.06 + j * 0.2) + (hash(i * 3 + j * 911) - 0.5) * 0.1;
    });
    for (const [i, j] of [[0, 0], [1, 0], [0, 1]]) for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) p.set(sx ? q.x + q.w - 1 - i : q.x + i, sy ? q.y + q.h - 1 - j : q.y + j, INK.wood, 0.12);
    for (const x of [q.x + 6, q.x + q.w - 7]) { p.disc(x, q.y + q.h / 2, 1.5, INK.brass, () => 0.2, 0); p.set(x, q.y + q.h / 2, INK.brass, 0.9); }
  }

  private paintCurtains(p: Paint) {
    const { win, W } = this.L, narrow = W < 480 ? 0.55 : 1;
    const y0 = win.y + 5, y1 = win.y + win.h - 3, tie = 0.62;
    for (const side of [0, 1]) for (let y = y0; y < y1; y++) {
      const t = (y - y0) / (y1 - y0);
      const w = (t < tie ? lerp(58, 21, Math.pow(t / tie, 1.7)) : lerp(21, 40, Math.pow((t - tie) / (1 - tie), 0.6))) * narrow;
      for (let i = 0; i < w; i++) {
        const u = i / w, x = side ? win.x + win.w + 2 - i : win.x - 3 + i;
        const fold = Math.sin(u * 21 + Math.sin(t * 5) * 0.8 + side) * 0.5 + 0.5, deep = Math.sin(u * 8.5 + t * 1.5 + 2) * 0.5 + 0.5;
        let s = 0.13 + fold * 0.36 + deep * 0.2 + u * 0.1;
        s -= 0.16 * Math.exp(-(((t - tie) / 0.05) ** 2));
        if (w - i < 3) { p.set(x, y, INK.brass, 0.34 + (y % 4 < 2 ? 0.22 : 0)); continue; }      // braid
        if (t < 0.02) s -= 0.2;
        p.set(x, y, this.velvet, s + (hash(x * 31 + y * 977) - 0.5) * 0.07);
      }
    }
    for (const side of [0, 1]) for (let i = 0; i < 23 * narrow; i++) for (let j = 0; j < 4; j++)      // corded ties
      p.set(side ? win.x + win.w + 2 - i : win.x - 3 + i, y0 + (y1 - y0) * tie - 3 + i * 0.22 + j, INK.brass, [0.5, 0.85, 0.6, 0.15][j] + ((i + j) % 4 < 2 ? 0.08 : -0.18), 0);
    for (const side of [0, 1]) {                                                                   // tassels
      const x = side ? win.x + win.w - 15 * narrow : win.x + 14 * narrow, y = Math.round(y0 + (y1 - y0) * (tie + 0.02));
      p.disc(x, y + 3, 2.5, INK.brass, (nx, ny) => 0.6 - (nx + ny) * 0.3, 0);
      for (let k = 0; k < 13; k++) for (let i = -2; i <= 2; i++) p.set(x + i * (0.8 + k * 0.03), y + 5 + k, INK.brass, 0.3 + (i & 1) * 0.2 + (k === 1 ? 0.3 : 0), 0);
      for (let k = 0; k < 7; k++) { const rx = (side ? win.x + win.w - 1 : win.x) + (side ? -1 : 1) * k * 8.6 * narrow; for (let j = 0; j < 8; j++) { p.set(rx, win.y + 1 + j, INK.brass, 0.95 - j * 0.08, 0); p.set(rx + 1, win.y + 1 + j, INK.brass, 0.2, 0); } }
    }
  }

  private paintLamp(p: Paint) {
    const { x, y } = this.L.lamp;
    for (let i = -26; i < 34; i++) for (let j = -1; j < 4; j++) if ((i * i) / 800 + (j - 1) ** 2 / 7 < 1) p.rgb(x + i, y + j, [12, 5, 6], 0.55);
    const prof = (k: number) => (k < 3 ? 13 : k < 5 ? 11 - k : k < 9 ? 8 - k * 0.6 : k < 12 ? 4 : k < 14 ? 5 : k < 26 ? 2 : k < 28 ? 4 : 2);
    for (let k = 0; k < 40; k++) { const r = prof(k); for (let i = -r; i <= r; i++) { const n = i / (r + 0.5); p.set(x + i, y - k, INK.brass, 0.62 - n * 0.5 + (Math.abs(n + 0.35) < 0.18 ? 0.3 : 0)); } }
    this.shadeShape((i, j, n, t) => p.set(x - 32 + i, y - 66 + j, this.shadeInk, 0.3 - n * 0.16 + (Math.sin(n * 26) > 0 ? 0.08 : 0) - (t < 0.05 || t > 0.95 ? 0.16 : 0)));
  }
  private shadeShape(put: (i: number, j: number, n: number, t: number) => void) {
    for (let j = 4; j < 34; j++) { const t = (j - 4) / 29, r = lerp(11, 25, Math.pow(t, 1.25)); for (let i = Math.ceil(-r); i <= r; i++) put(32 + i, j + Math.round((1 - (i / r) ** 2) * 2), i / r, t); }
  }
  private glowingShade() {
    const p = new Paint(64, 66);
    this.shadeShape((i, j, n, t) => {
      const hot = Math.exp(-((n * n) / 0.35 + (t - 0.55) ** 2 / 0.16));
      p.set(i, j, this.shadeInk, 0.5 + hot * 0.62 + (Math.sin(n * 26) > 0 ? 0.05 : -0.04) - (t < 0.05 || t > 0.95 ? 0.3 : 0));
    });
    for (let i = 0; i < 64; i += 1) if (Math.abs(i - 32) < 24) for (let k = 0; k < 3 - (i & 1) * 2; k++) p.set(i, 36 + k + Math.round((1 - ((i - 32) / 25) ** 2) * 2), INK.brass, 0.7);
    return p;
  }

  /** The same room again, seen only by lamplight; added over the dim one. */
  private lampLight(src: Paint) {
    const { W, H, ledge, board } = this.L, out = new Paint(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4; if (src.data[i + 3] < 255) continue;
      let k = this.lampAt(x, y);
      if (y >= ledge && y < ledge + 13) k *= 1.5;
      if (y >= board) k *= clamp(0.25 + (y - board) / 26, 0, 1);
      k = Math.floor(k * 12 + bayer(x, y)) / 12;
      out.rgb(x, y, [src.data[i] * this.glowRGB[0] * k, src.data[i + 1] * this.glowRGB[1] * k, src.data[i + 2] * this.glowRGB[2] * k]);
    }
    return out;
  }
  lampAt(x: number, y: number) {
    const dx = (x - this.L.lamp.x) * 0.82, dy = y - this.L.lamp.y + 34;
    const { plaque: q, volume: v, board } = this.L;
    const plate = 0.5 * Math.exp(-(((x - q.x - q.w / 2) / 74) ** 2) - ((y - q.y - 6) / 20) ** 2);         // a picture light over the name plate
    const dash = y >= board ? 0.42 * Math.exp(-(((x - v.x) / 60) ** 2) - ((y - v.y + 10) / 34) ** 2) : 0; // and a shaded bulb above the dial
    const m = this.L.map, chart = y >= board ? 0.34 * Math.exp(-(((x - m.x - m.w / 2) / 60) ** 2) - ((y - m.y - 8) / 30) ** 2) : 0;
    return clamp(1.22 / (1 + (dx * dx + dy * dy) / 17500) + plate + dash + chart);
  }

  private paintTea() {
    const p = new Paint(34, 30), cx = 13;
    for (let i = -11; i < 13; i++) p.rgb(cx + i, 27, [12, 5, 6], 0.6);
    p.line(cx + 3, 8, cx + 8, -2, INK.silver, 0.9); p.line(cx + 4, 8, cx + 9, -2, INK.silver, 0.45);
    for (let y = 2; y < 27; y++) for (let i = -8; i <= 8; i++) {
      const n = i / 8;
      if (y < 13) {
        if (y > 5) p.set(cx + i, y, INK.tea, 0.42 + (y === 6 ? 0.4 : 0) - n * 0.2 + (Math.abs(n) > 0.9 ? 0.2 : 0)); else if (Math.abs(i) === 8 || y === 2) p.rgb(cx + i, y, [196, 212, 220], 0.6);
        if (i === -5) p.rgb(cx + i, y, [255, 240, 215], 0.55);
      } else {                                                    // pierced silver holder
        const lace = (Math.abs(((i + 9) % 6) - 3) + Math.abs(((y - 13) % 6) - 3)) % 4 === 1 && y > 14 && y < 24;
        if (lace) p.set(cx + i, y, INK.tea, 0.36 - n * 0.2); else p.set(cx + i, y, INK.silver, 0.6 - n * 0.42 + (y === 13 || y === 25 ? 0.25 : 0) + (Math.abs(n + 0.5) < 0.1 ? 0.3 : 0));
      }
    }
    for (let i = -10; i <= 10; i++) p.set(cx + i, 26, INK.silver, 0.5 - i * 0.03);
    for (let a = -1.5; a < 1.6; a += 0.12) { p.set(cx + 8 + Math.cos(a) * 6, 19 + Math.sin(a) * 6, INK.silver, 0.5 - Math.sin(a) * 0.4, 0); p.set(cx + 8 + Math.cos(a) * 5, 19 + Math.sin(a) * 5, INK.silver, 0.25, 0); }
    return p;
  }
  private paintRope() {
    const p = new Paint(19, 152), c = 9;
    for (let y = 0; y < 118; y++) for (let i = -1; i <= 1; i++) p.set(c + i, y, INK.rope, 0.48 - i * 0.18 + ((y + i * 2) % 5 < 2 ? 0.2 : -0.14), 0.2);
    for (let y = 114; y < 150; y++) {
      const t = (y - 114) / 36, r = t < 0.14 ? 4 : t > 0.9 ? 4 : 4 + Math.sin(t * 3.14) * 3, cap = t < 0.14 || t > 0.9;
      for (let i = Math.ceil(-r); i <= r; i++) p.set(c + i, y, cap ? INK.brass : INK.wood, (cap ? 0.55 : 0.6) - (i / r) * 0.42 + (Math.abs(i / r + 0.4) < 0.16 ? 0.22 : 0));
    }
    return p;
  }
  private paintTag() {
    const p = new Paint(110, 60);
    p.line(55, 20, 55, 32, INK.rope, 0.8);
    for (let y = 28; y < 58; y++) for (let x = 0; x < 110; x++) {
      const cut = Math.min(x, 109 - x) + Math.min(y - 28, 57 - y); if (cut < 5) continue;
      const e = Math.min(x, 109 - x, y - 28, 57 - y);
      p.set(x, y, INK.paper, cut === 5 || e === 0 ? 0.35 : 0.74 + (hash(x * 13 + y * 1091) - 0.5) * 0.14);
    }
    for (let a = 0; a < 6.28; a += 0.3) p.set(55 + Math.cos(a) * 2.4, 33 + Math.sin(a) * 2.4, INK.red, 0.5, 0);
    return p;
  }

  jolt(k: number) { this.teaHop = Math.max(this.teaHop, k); this.swayV += (Math.random() - 0.5) * 0.016 * k; }
  /** Where the paper tag's writing should sit, in art pixels. */
  get tagBox() { return { x: this.L.cord.x - 55, y: 86 + 37 + Math.round(this.cordPull), w: 110, h: 20 }; }

  update(dt: number, time: number, s: { cabin: RGB; minutes: number; kmh: number; weather: number; volume: number; lampOn: boolean; still: boolean; along: number; sweep: number }) {
    this.lamp += ((s.lampOn ? 1 : 0) - this.lamp) * (1 - Math.exp(-dt * 14));
    const glow = this.lamp * (0.97 + 0.03 * Math.sin(time * 2.1) * Math.sin(time * 5.3)), w = s.sweep * 0.3, c: RGB = [s.cabin[0] + w, s.cabin[1] + w * 0.68, s.cabin[2] + w * 0.36];
    const tint = (k: number) => {
      const m = (v: number, w: number) => Math.round(clamp(v + w * k * glow) * 255);
      return (m(c[0], this.glowRGB[0] * 0.88) << 16) | (m(c[1], this.glowRGB[1] * 0.9) << 8) | m(c[2], this.glowRGB[2] * 0.92);
    };
    this.base.tint = tint(0); this.lit.alpha = glow; this.shadeOn.alpha = this.lamp;
    this.teaSprite.tint = tint(0.9);
    for (const [g, p] of [[this.clock, this.L.clock], [this.speed, this.L.speed], [this.glass, this.L.glass], [this.volume, this.L.volume]] as const) g.sprite.tint = tint(this.lampAt(p.x, p.y) + 0.12);
    this.cordC.children.forEach((n) => ((n as Sprite).tint = tint(this.lampAt(this.L.cord.x, 90) + 0.1)));
    this.tag.tint = tint(0.75);

    if (this.route && this.L.route) { this.route.sprite.tint = tint(this.lampAt(this.L.route.x + 60, this.L.route.y) + 0.15); this.route.set(Math.round(s.along * (this.L.route.w - 15))); }
    this.litAtLedge = clamp(Math.max(...c) * 0.85 + this.lampAt(this.L.stub.x, this.L.stub.y) * glow * 0.75);
    this.clock.set(Math.floor(s.minutes));
    this.speed.set(Math.round(s.kmh * 2) / 2);
    this.needle += (s.weather - this.needle) * (1 - Math.exp(-dt * 0.9)); this.glass.set(Math.round(this.needle * 16) / 16);
    this.volume.set(Math.round(s.volume * 96) / 96, this.volumeDown ? 1 : 0);

    this.cordVel += ((this.pulling * 26 - this.cordPull) * 260 - this.cordVel * 17) * dt; this.cordPull += this.cordVel * dt;
    this.swayV += (-this.sway * 9 - this.swayV * 0.7) * dt; this.sway += this.swayV * dt;
    this.cordC.y = Math.round(this.cordPull); this.cordC.rotation = this.tagOn ? 0 : this.sway * 0.8;
    this.tag.alpha = clamp(this.tag.alpha + (this.tagOn ? 1 : -dt * 2.5));
    this.teaHop = Math.max(0, this.teaHop - dt * 9);
    this.teaSprite.y = this.L.tea.y - 27 - (this.teaHop > 0.45 && !s.still ? 1 : 0);
    this.halo.u.uAmt = glow;
    Object.assign(this.steam.u, { uTime: time % 4096, uAmt: 0.2 + 0.3 * this.lamp });
  }
  destroy() {
    for (const g of [this.clock, this.speed, this.glass, this.volume, ...(this.route ? [this.route] : [])]) g.sprite.texture.destroy(true);
    this.root.destroy({ children: true }); this.textures.forEach((t) => t.destroy(true));
  }
}
