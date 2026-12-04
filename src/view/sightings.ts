import { Container } from 'pixi.js';
import { IndexMap } from '../art/raster';
import type { SightingSpec } from '../core/content';
import { clamp, hex, smooth, type RGB } from '../core/util';
import { Quad, f, v2, v3 } from './quad';

const SPRITE = `
uniform sampler2D uTex; uniform float uLeft,uHazeAmt,uLights,uGhost,uTime,uSnow; uniform vec3 uR0,uR1,uR2,uR3,uAmb,uHaze;
void main(){
  vec2 p=floor(vUV*uSize); vec2 q=vec2(p.x-uLeft,p.y); ivec2 ts=textureSize(uTex,0); if(q.x<0.||q.x>=float(ts.x)) discard;
  vec4 k=texelFetch(uTex,ivec2(q),0); if(k.a<.2) discard;
  if(k.a<.8){ finalColor=vec4(vec3(1.,.62,.27)*k.g*uLights,0.); return; }
  float s=k.r*3.; vec3 c=s<1.?mix(uR0,uR1,s):s<2.?mix(uR1,uR2,s-1.):mix(uR2,uR3,s-2.);
  if(uGhost>0.){                                          // half there: thin in places, brighter at the windows
    float n=noise(vec2(q.x*.035-uTime*.25,q.y*.07)); float a=uGhost*(.30+.42*n+.30*k.r); a*=smoothstep(0.,40.,q.x)*smoothstep(float(ts.x),float(ts.x)-14.,q.x);
    if(k.g>.72){ c=vec3(.86,1.,.92); a=uGhost*(.62+.3*n); }
    a=floor(clamp(a,0.,.95)*8.+bayer(p))/8.; finalColor=vec4(c*(.55+.5*uAmb)*a,a); return; }
  vec3 amb=uAmb; if(k.b>.02 && uSnow>.02 && k.b+(bayer(q)-.5)*.3>1.2-uSnow){ c=vec3(.88,.91,.96); amb=mix(uAmb,vec3(dot(uAmb,vec3(.3,.4,.3))),.34)*1.12; }
  c*=amb*1.25; c=mix(c,uHaze,uHazeAmt);
  if(k.g>.72) c=mix(c,vec3(1.,.76,.38)*(.93+.07*sin(uTime*2.3)),max(uLights,.85)); else c+=vec3(1.,.62,.27)*k.g*.5*uLights;
  finalColor=vec4(c,1.);
}`;

const AURORA = `
uniform float uTime,uAmt;
void main(){
  vec2 p=floor(vUV*uSize); vec3 c=vec3(0.); float H=uSize.y;
  for(int i=0;i<3;i++){ float k=float(i), t=uTime*(.10+.03*k);
    float x=p.x*.0042*(1.+.25*k)+k*7.3;
    float base=H*(.60-.13*k)+H*.17*sin(x*3.1+t*1.7+k)+H*.10*(fbm(vec2(x*4.,t))-.5)*2.;
    float fold=fbm(vec2(p.x*.05+sin(p.x*.011+t*2.)*3.,t*2.2+k*9.)); float ray=.35+.9*smoothstep(.28,.78,fold);
    float tall=H*(.34+.30*fold); float d=base-p.y;                    // up from the hem
    float v=d<0.? exp(d*.32) : exp(-d/tall*2.1); v*=ray*(.55+.45*noise(vec2(x*9.,t*3.)));
    vec3 hue=mix(vec3(.22,1.,.62),vec3(.50,.30,.95),smoothstep(.15,1.,d/tall)); hue=mix(hue,vec3(.9,.45,.7),smoothstep(3.,0.,abs(d+1.))*.25);
    c+=hue*v*(.52-.10*k); }
  c*=uAmt*smoothstep(H,H*.8,p.y)*smoothstep(0.,H*.1,p.y); c=floor(c*18.+bayer(p))/18.;
  finalColor=vec4(c,0.);
}`;

const METEOR = `
uniform float uAge; uniform vec2 uA,uB;
void main(){
  vec2 p=floor(vUV*uSize)+.5; vec2 d=uB-uA; float L=length(d); vec2 u=d/L, q=p-uA; float s=dot(q,u), n=abs(dot(q,vec2(-u.y,u.x)));
  float head=min(uAge/1.15,1.)*L; float fade=smoothstep(6.2,1.6,uAge);
  float drift=(noise(vec2(s*.09,uAge*.7))-.5)*uAge*2.4; float m=abs(dot(q,vec2(-u.y,u.x))-drift);
  float a=0.; if(s>0.&&s<head){ float back=(head-s)/L; a=exp(-back*(uAge<1.15?3.2:.8))*smoothstep(1.6+1.2*(s/L),0.,uAge<1.15?n:m)*mix(1.,.55*fade,step(1.15,uAge)); }
  float h=length(p-(uA+u*head)); a+=uAge<1.3? exp(-h/2.2)*1.5+exp(-h/11.)*.35 : 0.;
  a=floor(a*9.+bayer(p))/9.; finalColor=vec4(mix(vec3(.55,.78,1.),vec3(1.,.97,.86),clamp(a,0.,1.))*a*(uAge<1.3?1.:fade),0.);
}`;

const FLIES = `
uniform float uLeft,uTime,uAmt;
void main(){
  vec2 p=floor(vUV*uSize); float a=0.;
  for(int i=0;i<52;i++){ float k=float(i); vec2 h=vec2(hash(vec2(k,3.)),hash(vec2(k,17.)));
    vec2 c=vec2(uLeft+h.x*250.+sin(uTime*(.5+h.y)+k)*9., uSize.y*(.12+.78*h.y)+cos(uTime*(.7+h.x*.6)+k*2.)*6.);
    float on=smoothstep(.1,.9,sin(uTime*(1.1+h.x)+k*2.4)); vec2 d=abs(p-floor(c)); float r=length(p-c);
    a+=on*(step(max(d.x,d.y),.5)*1.1+step(d.x+d.y,1.)*.45+exp(-r/5.)*.42); }
  a=floor(a*7.+bayer(p))/7.*uAmt; finalColor=vec4(vec3(.86,1.,.36)*a,0.);
}`;

const texFrom = (rows: string[]) => {
  const m = new IndexMap(rows[0].length, rows.length), lights: [number, number][] = [];
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '.') return; if (c === '*') { m.set(x, y, 1, 0, 1, 0); lights.push([x, y]); } else { const open = [1, 2, 3].findIndex((d) => (rows[y - d]?.[x] ?? '.') === '.'); m.set(x, y, Number(c) / 7, [1, 0.8, 0.55][open] ?? 0, 0, 0); } }));
  if (lights.length && lights.length < 120) { const x = lights.reduce((a, l) => a + l[0], 0) / lights.length, y = lights.reduce((a, l) => a + l[1], 0) / lights.length; m.light(x, y, 26, 24, 0.8); m.light(x, y + 12, 34, 8, 0.8, false); }
  return m.texture();
};

export interface SceneState { time: number; dt: number; speed: number; scroll: (base: number) => number; amb: RGB; haze: RGB; fog: number; lights: number; snow: number }

/** One thing drifting past: where it is, how it looks, and whether a click has found it. */
export class Passing {
  readonly root: Container;
  private q: Quad; private frames: ReturnType<typeof texFrom>[] = [];
  private age = 0; private x: number; private readonly top: number;
  private readonly from = new Float32Array(2); private readonly to = new Float32Array(2);
  done = false; caught = false;
  constructor(readonly spec: SightingSpec, private w: number, private h: number, private horizon: number) {
    const s = spec; this.x = w + 4; this.top = 0;
    if (s.kind === 'sprite' || s.kind === 'ghost') {
      this.frames = s.sprite!.map(texFrom); const r = s.ramp!.map(hex), sh = s.sprite![0].length;
      this.q = new Quad(w, sh, SPRITE, { uLeft: f(), uHazeAmt: f(), uLights: f(), uGhost: f(), uTime: f(), uSnow: f(), uAmb: v3(), uHaze: v3(), uR0: v3(r[0]), uR1: v3(r[1]), uR2: v3(r[2]), uR3: v3(r[3]) }, { uTex: this.frames[0].source });
      this.top = horizon + s.base! - sh; if (s.kind === 'ghost') this.x = -s.sprite![0][0].length;
    } else if (s.kind === 'aurora') this.q = new Quad(w, horizon, AURORA, { uTime: f(), uAmt: f() });
    else if (s.kind === 'meteor') {
      this.q = new Quad(w, horizon, METEOR, { uAge: f(), uA: v2(), uB: v2() });
      const ax = w * (0.5 + Math.random() * 0.26), ay = 26 + Math.random() * 20; this.from.set([ax, ay]); this.to.set([ax - w * 0.24 - Math.random() * 40, ay + horizon * 0.3]);
      this.q.u.uA = this.from; this.q.u.uB = this.to;
    } else { this.q = new Quad(w, 74, FLIES, { uLeft: f(), uTime: f(), uAmt: f() }); this.top = horizon + s.base! - 56; }
    this.q.mesh.y = this.top; this.root = new Container(); this.root.addChild(this.q.mesh);
  }
  get behindHills() { return this.spec.kind === 'aurora' || this.spec.kind === 'meteor'; }
  get seconds() { return this.age; }

  update(s: SceneState) {
    this.age += s.dt; const t = s.time % 4096, sp = this.spec, u = this.q.u;
    if (sp.kind === 'sprite') {
      this.x -= (sp.speed !== undefined ? sp.speed * Math.min(1, s.speed / 12) : s.speed * s.scroll(sp.base!)) * s.dt; const width = sp.sprite![0][0].length;
      if (this.frames[1] && this.x + width / 2 < this.w * 0.62) (this.q.mesh.shader!.resources as any).uTex = this.frames[1].source;       // it has heard us
      Object.assign(u, { uLeft: Math.floor(this.x), uHazeAmt: clamp(0.08 + s.fog * 0.5), uLights: s.lights, uTime: t, uSnow: s.snow, uAmb: s.amb, uHaze: s.haze });
      this.done = this.x < -width;
    } else if (sp.kind === 'ghost') {
      this.x += 62 * s.dt;
      Object.assign(u, { uLeft: Math.floor(this.x), uGhost: smooth(this.age / 2) * 0.95, uTime: t, uAmb: s.amb }); this.done = this.x > this.w;
    } else if (sp.kind === 'aurora') { u.uTime = t; u.uAmt = smooth(this.age / 3.5) * smooth((17 - this.age) / 4.5); this.done = this.age > 17; }
    else if (sp.kind === 'meteor') { u.uAge = this.age; this.done = this.age > 6.2; }
    else { this.x -= s.speed * s.scroll(sp.base!) * 0.55 * s.dt; Object.assign(u, { uLeft: this.x, uTime: t, uAmt: smooth(this.age / 1.2) }); this.done = this.x < -262; }
  }

  /** Forgiving bounds in window pixels, clipped to the glass. Null while there is nothing to see. */
  get bounds() {
    const s = this.spec, pad = 12; let x0 = this.x, x1 = this.x, y0 = this.top, y1 = this.top + this.q.h;
    if (s.kind === 'sprite' || s.kind === 'ghost') x1 = this.x + s.sprite![0][0].length;
    else if (s.kind === 'fireflies') x1 = this.x + 250;
    else if (s.kind === 'aurora') { if (this.age < 1.2 || this.age > 15.5) return null; x0 = 0; x1 = this.w; y1 = this.horizon - 10; }
    else { x0 = this.to[0]; x1 = this.from[0]; y0 = this.from[1]; y1 = this.to[1]; }
    if (s.kind === 'sprite') { const c = (x0 + x1) / 2, half = Math.min(52, (x1 - x0) / 2); x0 = c - half; x1 = c + half; }
    x0 = Math.max(0, x0 - pad); x1 = Math.min(this.w, x1 + pad); y0 = Math.max(0, y0 - pad); y1 = Math.min(this.h, y1 + pad);
    return x1 - x0 > 16 ? { x0, x1, y0, y1 } : null;
  }
  hit(x: number, y: number) { const b = this.bounds; return !!b && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1; }
  destroy() { this.root.destroy({ children: true }); this.frames.forEach((t) => t.destroy(true)); }
}
