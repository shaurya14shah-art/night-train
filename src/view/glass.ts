import { Container, RenderTexture, Sprite, Texture, type Renderer, type TextureSource } from 'pixi.js';
import { clamp, type RGB } from '../core/util';
import { Quad, f, v3 } from './quad';

interface Bead { x: number; y: number; r: number; s: Sprite; run: number; trail: number; stick: number; seed: number }

const GLASS = `
uniform sampler2D uScene,uDrops; uniform float uFrost,uMist,uLamp,uTime; uniform vec3 uAmb,uHaze,uTone; uniform vec2 uLampAt;
vec3 scene(vec2 p){ return texelFetch(uScene,ivec2(clamp(p,vec2(0),uSize-1.)),0).rgb; }
void main(){
  vec2 p=floor(vUV*uSize); vec3 c=scene(p);
  // breath on the pane, heaviest low down and in the corners
  vec2 e=min(p,uSize-p); float corner=exp(-min(e.x*1.1,1e3)/58.)+exp(-(uSize.y-p.y)/42.);
  float m=clamp(uMist*(corner*.8+.06)*(.7+.6*fbm(p*.02)),0.,.8);
  vec3 soft=(scene(p+vec2(3,1))+scene(p-vec2(3,-2))+scene(p+vec2(-1,-3))+scene(p+vec2(1,4)))*.25;
  c=mix(c,mix(soft,uHaze*1.1,.35),floor(m*8.+bayer(p))/8.);
  // the lamp's reflection, hanging outside in the dark
  vec2 d=(p-uLampAt)/vec2(1.,.8); float rr=length(d);
  float refl=exp(-rr/16.)*.5+exp(-rr/70.)*.13; c+=floor(refl*14.+bayer(p))/14.*uTone*uLamp*.55;
  // water
  vec4 k=texelFetch(uDrops,ivec2(p),0);
  if(k.a>.42){ vec2 n=k.rg/k.a*2.-1.; float edge=length(n);
    vec3 w=scene(p-floor(n*vec2(26.,34.)));
    w=w*(1.12-.5*smoothstep(.45,1.,edge)*step(0.,-n.y+.25))+uAmb*.05;
    w+=smoothstep(.1,.9,n.y)*.16*uAmb;
    if(n.x<-.22&&n.y<-.3&&edge<.86) w=mix(w,vec3(.86,.93,1.)*(.35+uAmb),.62);
    if(uLamp>.0&&n.x*sign(uLampAt.x-p.x)>.3&&n.y>.35) w+=uTone*uLamp*.28*exp(-rr/190.);
    c=w; }
  // frost ferns creeping from the corners
  if(uFrost>.01){ vec2 q=min(p,uSize-p); float reach=exp(-q.x/60.)*exp(-q.y/60.)*1.25+exp(-(uSize.y-p.y)/20.)*.42+exp(-p.y/14.)*.16;
    float a=fbm(p*.05); float fern=1.-abs(noise(p*vec2(.16,.10)+a*5.)*2.-1.); fern=max(fern,1.-abs(noise(p.yx*vec2(.2,.13)+a*7.+30.)*2.-1.));
    float fr=reach*uFrost*(.55+.75*fern); fr=floor(clamp(fr-.22,0.,.85)*7.+bayer(p))/7.;
    c=mix(c,mix(soft,vec3(.82,.91,1.)*(uAmb*.8+.12),.72)+.1*step(.93,fern)*uAmb,fr); }
  finalColor=vec4(c,1.);
}`;

/** A soft dome: rg carries the surface normal, alpha the thickness so near drops pool together. */
const domeTexture = () => {
  const N = 32, cv = new OffscreenCanvas(N, N), g = cv.getContext('2d')!, im = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = ((x + 0.5) / N) * 2 - 1, v = ((y + 0.5) / N) * 2 - 1, r = Math.hypot(u, v), i = (y * N + x) * 4;
    im.data[i] = (u * 0.5 + 0.5) * 255; im.data[i + 1] = (v * 0.5 + 0.5) * 255; im.data[i + 2] = 0;
    im.data[i + 3] = clamp((1 - r) * 2.4) * 255;
  }
  g.putImageData(im, 0, 0);
  return Texture.from({ resource: cv as unknown as HTMLCanvasElement, scaleMode: 'linear' } as any);
};

/** Rain on the pane: beads gather, run when heavy, and are dragged aft as the train gains speed. */
export class Glass {
  readonly quad: Quad;
  private beads: Bead[] = [];
  private pool: Sprite[] = [];
  private layer = new Container();
  private rt: RenderTexture;
  private tex = domeTexture();
  private due = 0; private frost = 0; private mist = 0.2;

  constructor(readonly w: number, readonly h: number, scene: TextureSource) {
    this.rt = RenderTexture.create({ width: w, height: h, resolution: 1, scaleMode: 'nearest' });
    this.quad = new Quad(w, h, GLASS, {
      uFrost: f(), uMist: f(), uLamp: f(), uTime: f(), uAmb: v3(), uHaze: v3(), uTone: v3([1, 0.62, 0.26]), uLampAt: { value: new Float32Array([80, h - 60]), type: 'vec2<f32>' },
    }, { uScene: scene, uDrops: this.rt.source });
  }
  set lampAt(p: [number, number]) { this.quad.u.uLampAt = new Float32Array(p); }
  set tone(c: RGB) { this.quad.u.uTone = new Float32Array([c[0] * 0.8, c[1] * 0.72, c[2] * 0.52]); }
  get count() { return this.beads.length; }

  private add(x: number, y: number, r: number) {
    const s = this.pool.pop() ?? new Sprite(this.tex);
    s.anchor.set(0.5); this.layer.addChild(s);
    this.beads.push({ x, y, r, s, run: 0, trail: 0, stick: 0, seed: Math.random() * 100 });
  }
  private drop(i: number) {
    const b = this.beads[i]; this.layer.removeChild(b.s); this.pool.push(b.s);
    this.beads[i] = this.beads[this.beads.length - 1]; this.beads.pop();
  }

  /** A rail joint shakes a few of the heavier beads loose. */
  jolt(strength: number) {
    for (const b of this.beads) if (b.r > 2.9 && Math.random() < 0.05 * strength) b.stick = -0.5;
  }

  update(dt: number, rain: number, snow: number, fog: number, speed: number) {
    const area = (this.w * this.h) / 200000, cap = 620 * area;
    this.due += dt * rain * rain * 46 * area;
    while (this.due > 1) {
      this.due--;
      if (this.beads.length < cap) this.add(Math.random() * this.w, Math.random() * this.h, 0.9 + Math.pow(Math.random(), 3.2) * 3.1);
    }
    const slip = speed / 21;                       // 1 at a brisk 75 km/h
    const dry = (0.012 + 0.05 * (1 - rain)) * (1 + slip);
    for (let i = this.beads.length - 1; i >= 0; i--) {
      const b = this.beads[i];
      if (b.r > (b.run > 0 ? 2.1 : 2.9)) {            // once rolling, a drop keeps going until it has spent itself
        b.stick -= dt;
        if (b.stick <= 0) {
          const pull = (b.r - 1.5) * 24, wob = Math.sin(b.y * 0.16 + b.seed) * 7;
          const vx = -pull * slip * 1.25 + wob, vy = pull * (1 - 0.42 * slip) + Math.abs(wob) * 0.3;
          b.run = Math.min(1, b.run + dt * 2.2);
          b.x += vx * dt * b.run; b.y += vy * dt * b.run;
          b.trail += Math.hypot(vx, vy) * dt * b.run;
          if (b.trail > 1.7) { b.trail = 0; this.add(b.x + (Math.random() - 0.5) * 0.7, b.y - 1, 1.0 + Math.random() * 0.45); b.r -= 0.011; }
          if (Math.random() < dt * 0.3) { b.stick = 0.25 + Math.random() * 1.5; b.run = 0; }
        }
        for (let j = this.beads.length - 1; j >= 0; j--) {
          const o = this.beads[j]; if (o === b || o.r > b.r) continue;
          const dx = o.x - b.x, dy = o.y - b.y, R = b.r + o.r * 0.5;
          if (dx * dx + dy * dy < R * R && !(dy < 0 && o.r < 1.5 && b.run > 0)) { b.r = Math.min(6.2, Math.cbrt(b.r ** 3 + o.r ** 3 * 0.8)); o.r = 0; }
        }
      } else if (b.r < 2) b.r -= dry * dt * (b.r < 1.5 ? 11 : 1);
      else b.r -= dry * dt * 0.5;
    }
    for (let i = this.beads.length - 1; i >= 0; i--) {
      const b = this.beads[i];
      if (b.r < 0.55 || b.y > this.h + 8 || b.x < -8) { this.drop(i); continue; }
      const ang = Math.atan2(-slip * 1.2, 1), long = b.run > 0.1 ? 1.28 : 1.06;
      b.s.position.set(b.x, b.y); b.s.rotation = 0;
      b.s.scale.set((b.r * 2.6 * (1 + (long - 1) * Math.abs(Math.sin(ang)))) / 32, (b.r * 2.6 * (1 + (long - 1) * Math.cos(ang))) / 32);
    }
    this.frost += (snow * 0.9 - this.frost) * (1 - Math.exp(-dt / 25));
    this.mist += (clamp(0.22 + fog * 0.5 + rain * 0.4 + snow * 0.3) - this.mist) * (1 - Math.exp(-dt / 12));
  }
  /** Skip the slow build-up, e.g. when the page opens in the middle of a storm. */
  settle(rain: number, snow: number, fog: number, speed: number) {
    for (let i = 0; i < 400; i++) this.update(0.05, rain, snow, fog, speed);
    this.frost = snow * 0.9; this.mist = clamp(0.22 + fog * 0.5 + rain * 0.4 + snow * 0.3);
  }

  render(r: Renderer, time: number, amb: RGB, haze: RGB, lamp: number) {
    Object.assign(this.quad.u, { uFrost: this.frost, uMist: this.mist, uLamp: lamp, uTime: time % 4096, uAmb: new Float32Array(amb), uHaze: new Float32Array(haze) });
    r.render({ container: this.layer, target: this.rt, clear: true });
  }
  destroy() { this.layer.destroy({ children: true }); this.pool.forEach((s) => s.destroy()); this.rt.destroy(true); this.quad.mesh.destroy(); this.tex.destroy(true); }
}
