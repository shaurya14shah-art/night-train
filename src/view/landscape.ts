import { Container, RenderTexture, type Renderer } from 'pixi.js';
import type { LineSpec, PlaceSpec, SightingSpec, WeatherMix } from '../core/content';
import type { SkyState } from '../core/clock';
import { paintLayer } from '../art/scenery';
import { STATION, paintStation, type StationArt } from '../art/station';
import { clamp, hex, mod, type RGB } from '../core/util';
import { Passing } from './sightings';
import { Quad, f, v2, v3 } from './quad';

/** Near-track scroll: art pixels per metre for something standing 120px below the horizon. */
const PX_PER_M = 13;
export const scrollAt = (base: number) => (base / 120) * PX_PER_M;

const SKY = `
uniform vec3 uTop,uMid,uLow,uHor,uHaze; uniform float uStars,uCloud,uFog,uTime,uHorizon,uDrift,uPhase,uMoonOn,uStorm; uniform vec2 uMoon;
vec3 grad(float t){ return t<.42?mix(uTop,uMid,t/.42):t<.78?mix(uMid,uLow,(t-.42)/.36):mix(uLow,uHor,(t-.78)/.22); }
void main(){
  vec2 p=floor(vUV*uSize); float t=clamp(p.y/uHorizon,0.,1.);
  vec3 c=grad(t);
  // the faint horizontal rub of a printer's baren
  c*=1.+.05*(noise(vec2(p.x*.018,p.y*.8))-.5);
  float band=p.y+p.x*.34-uHorizon*.62+26.*(fbm(p*.012)-.5);
  float milky=exp(-band*band/2600.)*fbm(p*.03+4.)*uStars*(1.-uCloud);
  c+=vec3(.10,.13,.20)*milky*.75;
  float cover=0.,tone=0.;
  { vec2 q=vec2((p.x+uDrift)*.0042,p.y*.021); float n=fbm(q+vec2(0.,uTime*.002)); n+=.22*(fbm(q*vec2(3.1,2.4)+9.)-.5);
    float th=mix(.74,.26,uCloud); cover=smoothstep(th,th+.16,n+(bayer(p)-.5)*.07); tone=smoothstep(th+.04,th+.4,n); }
  float clear=1.-cover*.97;
  // stars
  vec2 g=floor(p/5.); float h=hash(g+3.); vec2 at=floor(vec2(hash(g+11.),hash(g+29.))*5.);
  float dens=.035+.16*clamp(milky*1.5,0.,1.);
  if(h<dens && p-g*5.==at){ float m=hash(g+47.); float tw=.72+.28*sin(uTime*(.6+m*2.2)+m*40.);
    c+=mix(vec3(.75,.85,1.),vec3(1.,.86,.7),step(.8,m))*(.25+.75*m*m)*tw*uStars*clear*smoothstep(1.,.72,t); }
  // moon, in tonight's real phase
  vec2 d=p+.5-uMoon; float r=length(d), R=13.;
  vec3 moonCol=mix(vec3(1.,.93,.78),vec3(.9,.95,1.),smoothstep(.8,.2,uMoon.y/uHorizon));
  float lit=.5-.5*cos(uPhase*6.2832);
  float halo=exp(-r/46.)*.42+exp(-r/13.)*.18;
  c+=quant(vec3(halo),p,22.)*vec3(.5,.62,.8)*uMoonOn*(.2+.8*lit)*(1.-.45*cover)*(1.-.6*uFog);
  if(r<R){ float k=sqrt(max(0.,1.-d.y*d.y/(R*R)))*R*cos(uPhase*6.2832); bool on=uPhase<.5? d.x>k : d.x<-k;
    float mare=smoothstep(.5,.66,fbm(d*.13+3.))*.22;
    vec3 disc=on? moonCol*(1.-mare) : c*1.0+.025; c=mix(c,disc,uMoonOn*clear*(1.-.8*uFog)); }
  vec3 dark=mix(c,uMid,.5)*mix(.92,.66,uStorm), light=mix(uLow,uHor,.55+.3*t)*mix(1.06,.82,uStorm);
  float md=exp(-r/90.)*uMoonOn*lit*.35;
  vec3 cloud=mix(light+md*vec3(.6,.75,.95),dark,floor(tone*4.+bayer(p))/4.);
  c=mix(c,cloud,cover*.86);
  c=mix(c,uHaze*1.08,clamp(uFog*(.35+.65*t),0.,1.)*.92);
  finalColor=vec4(quant(c,p,72.),1.);
}`;

const LAYER = `
uniform sampler2D uTex; uniform vec2 uTexSize; uniform float uScroll,uHazeAmt,uLights,uSnow,uTime,uWet;
uniform vec3 uR0,uR1,uR2,uR3,uAmb,uHaze,uSnowCol; uniform vec2 uGap;
void main(){
  vec2 p=floor(vUV*uSize); if(p.x>uGap.x&&p.x<uGap.y) discard; float x=mod(p.x+floor(uScroll),uTexSize.x);
  vec4 k=texelFetch(uTex,ivec2(int(x),int(min(p.y,uTexSize.y-1.))),0);
  if(k.a<.5) discard;
  float s=k.r*3.; vec3 c=s<1.?mix(uR0,uR1,s):s<2.?mix(uR1,uR2,s-1.):mix(uR2,uR3,s-2.);
  c*=1.-.22*uWet;
  vec2 wp=vec2(x,p.y);
  vec3 amb=uAmb;
  if(k.b>.02 && uSnow>.02 && k.b+(bayer(wp)-.5)*.3>1.2-uSnow*1.0){ c=uSnowCol*(.78+.3*k.r); amb=mix(uAmb,vec3(dot(uAmb,vec3(.3,.4,.3))),.34)*1.12; }
  c*=amb*1.25;
  float low=p.y/uSize.y;
  c=mix(c,uHaze,clamp(uHazeAmt*(.78+.34*low),0.,1.));
  float tw=.88+.12*sin(uTime*1.3+x*.7);
  c=mix(c,vec3(1.,.74,.36)*(1.-uHazeAmt*.25),step(.04,k.g)*k.g*clamp(uLights*1.3,0.,1.)*tw);
  finalColor=vec4(c,1.);
}`;

const PLATFORM = `
uniform sampler2D uTex; uniform vec2 uTexSize,uMaster; uniform float uLeft,uW,uLights,uSnow,uWet,uFog,uSignal,uFrom,uLamp,uTrain;
uniform vec3 uR0,uR1,uR2,uR3,uAmb,uHaze,uSnowCol;
void main(){
  vec2 p=floor(vUV*uSize); vec2 q=vec2(p.x-uLeft,p.y); if(q.x<0.||q.x>=uW) discard;
  vec4 k=texelFetch(uTex,ivec2(q),0);
  vec2 m=q-uMaster; if(uMaster.x>0.&&m.x>=0.&&m.x<${STATION.masterW}.&&m.y>=0.&&m.y<${STATION.masterH}.){
    vec4 g=texelFetch(uTex,ivec2(uW+m.x+uSignal*${STATION.masterW}.,m.y),0); if(g.a>.5) k=vec4(g.r,max(g.g,k.g*.8),g.b,1.); }
  if(k.a<.2) discard;
  if(k.a<.8){ finalColor=vec4(vec3(1.,.62,.27)*k.g*uLights*(.75+.9*uFog),0.); return; }
  float s=k.r*3.; vec3 c=s<1.?mix(uR0,uR1,s):s<2.?mix(uR1,uR2,s-1.):mix(uR2,uR3,s-2.);
  vec3 amb=uAmb; c*=1.-.2*uWet;
  if(k.b>.02 && uSnow>.02 && k.b+(bayer(q)-.5)*.3>1.2-uSnow){ c=uSnowCol*(.8+.25*k.r); amb=mix(uAmb,vec3(dot(uAmb,vec3(.3,.4,.3))),.34)*1.12; }
  vec3 paint=c; c*=amb*1.2; c=mix(c,uHaze,.03+.22*uFog);
  if(k.g>.72) c=mix(c,mix(vec3(1.,.70,.32),vec3(1.,.90,.62),smoothstep(.85,1.,k.g)),uLights);
  else c+=paint*vec3(1.35,.86,.44)*k.g*1.5*uLights;
  float y=p.y+uFrom, gy=smoothstep(92.,116.,y), cell=fract((p.x-uSize.x*.5+(y-110.)*.35)/150.+.5);
  c+=paint*vec3(1.,.6,.26)*floor(gy*smoothstep(.17,.22,cell)*smoothstep(.83,.78,cell)*6.+bayer(p))/6.*uTrain*uLamp*.55;
  finalColor=vec4(c,1.);
}`;

const WATER = `
uniform sampler2D uBack; uniform vec2 uView,uMoon; uniform float uHorizon,uOff,uTime,uRain,uFog,uMoonOn,uPhase; uniform vec3 uHaze,uAmb,uLow;
void main(){
  vec2 p=floor(vUV*uSize); float d=p.y/uSize.y;
  float wob=(noise(vec2(p.x*.05+uTime*.5+uOff*.03,p.y*1.3-uTime*.7))-.5)*(1.5+7.*d)*(1.+uRain);
  vec2 s=vec2(p.x+floor(wob), uHorizon-2.-floor(p.y*3.6+abs(wob)));
  vec3 c=texelFetch(uBack,ivec2(clamp(s,vec2(0),uView-1.)),0).rgb;
  c=mix(c*.86,uLow*.8,.18);
  float row=p.y*.9+2.; float dash=noise(vec2((p.x-uSize.x*.5)*.55/row+uOff/row*.6,p.y*7.3+floor(uTime*1.4)*.37));
  c+=step(.8,dash)*uAmb*(.07+.1*d);
  c-=step(dash,.17)*.035;
  float lit=.5-.5*cos(uPhase*6.2832), mx=abs(p.x-uMoon.x);
  float gl=step(.5+mx/(16.+26.*d),noise(vec2(p.x*.22,p.y*3.1+uTime*1.1))+.12);
  c+=gl*vec3(.62,.70,.74)*uMoonOn*lit*(1.-uFog)*.62;
  c=mix(c,uHaze,clamp(.22*(1.-d)+uFog*.75,0.,1.));
  finalColor=vec4(quant(c,p,40.),1.);
}`;

const FIELD = `
uniform float uFrom,uOdo,uPpm,uSnow,uWet,uLights,uFog,uLamp; uniform vec3 uR0,uR1,uR2,uR3,uS0,uS1,uS2,uS3,uAmb,uHaze,uLow;
vec3 ramp(vec3 a,vec3 b,vec3 c,vec3 d,float t){ float s=clamp(t,0.,1.)*3.; return s<1.?mix(a,b,s):s<2.?mix(b,c,s-1.):mix(c,d,s-2.); }
void main(){
  vec2 p=floor(vUV*uSize); float y=p.y+uFrom; float k=y/120.;
  float edge=4.*noise(vec2((p.x-uSize.x*.5)/(k*13.)*.05+uOdo*.05,2.));
  if(p.y<edge) discard;
  float wx=floor(p.x-uSize.x*.5+uOdo*uPpm*k)/(k*uPpm);           // metres along the line
  float wz=900./y;                                                // metres away from it
  float n=fbm(vec2(wx*.11,wz*.34)), tuft=noise(vec2(wx*1.7,y*.9)), fine=noise(vec2(wx*5.2,y*1.7));
  float swell=fbm(vec2(wx*.012,wz*.11+3.));
  float s=-.06+.62*n+.5*smoothstep(.3,.75,swell)+.36*(tuft-.5)+.24*(fine-.5)*k;
  float furrow=smoothstep(.62,.7,fbm(vec2(wx*.02+40.,wz*.2)));
  s-=furrow*.12*step(.5,fract(wz*1.3));
  s=floor(s*8.+bayer(p))/8.;
  vec3 c=ramp(uR0,uR1,uR2,uR3,s)*(1.-.25*uWet);
  float sn=step(1.-uSnow*1.12,.55*n+.45*(1.-tuft)+(bayer(p)-.5)*.2);
  c=mix(c,ramp(uS0,uS1,uS2,uS3,.42+.6*(n-.3)+.25*(tuft-.5)),sn);
  float pud=smoothstep(.69,.71,fbm(vec2(wx*.16+7.,wz*1.1)))*uWet;
  c*=mix(uAmb,mix(uAmb,vec3(dot(uAmb,vec3(.3,.4,.3))),.38)*1.08,sn)*1.25; c=mix(c,uLow*.9,pud*.6);
  c=mix(c,uHaze,clamp(.30*exp(-(y-uFrom)/26.)+.04+uFog*(.94-.5*k),0.,1.));
  // our own carriage windows, sliding along beside us on the ground
  float gy=smoothstep(84.,112.,y)*(1.-.5*smoothstep(130.,190.,y));
  float gx=p.x-uSize.x*.5+(y-110.)*.35; float cell=fract(gx/150.+.5);
  float pane=smoothstep(.17,.22,cell)*smoothstep(.83,.78,cell);
  float glow=floor(gy*pane*(.55+.6*s)*6.+bayer(p))/6.;
  glow*=uLights*uLamp; c=c*(1.-.45*glow)+glow*mix(vec3(.30,.165,.05)*(.5+s),vec3(.60,.40,.20),sn);
  finalColor=vec4(c,1.);
}`;

const MIST = `
uniform float uAmt,uTime,uOff; uniform vec3 uHaze,uHor;
void main(){
  vec2 p=floor(vUV*uSize); float v=p.y/uSize.y; float body=sin(v*3.1416); body*=body;
  float n=fbm(vec2((p.x+uOff)*.0085+uTime*.012,p.y*.045)+vec2(0.,uTime*.006));
  float a=body*smoothstep(.30,.80,n+uAmt*.3)*uAmt;
  a=floor(a*9.+bayer(p))/9.;
  finalColor=vec4(mix(uHaze,uHor,.3)*1.03,1.)*clamp(a,0.,.94);
}`;

const FALL = `
uniform float uRain,uSnow,uTime,uSlant,uDriftX,uDriftY,uRun; uniform vec3 uTint;
void main(){
  vec2 p=floor(vUV*uSize); float a=0.;
  if(uRain>.01) for(int i=0;i<3;i++){ float k=float(i), z=1.+k*.55; float sl=-uSlant*(1.-.2*k);
    float col=floor(p.x+p.y*sl); float r=hash(vec2(col,k*7.+1.));
    float len=(70.+60.*r)*z; float yy=p.y+col*37.-uRun*(260.+90.*r)/z*1.15;
    float cell=floor(yy/len), q=fract(yy/len)*len; float on=step(hash(vec2(col,cell+k*31.)),uRain*.042);
    a+=on*step(q,(17.-4.*k))*(.36-.08*k)*(1.15-q/17.); }
  float s=0.;
  if(uSnow>.01) for(int i=0;i<5;i++){ float k=float(i), z=.55+k*.34; float cs=17.+k*9.;
    vec2 q=p+vec2(uDriftX*z,-uDriftY*z); q.x+=sin(uTime*.7+k*2.+q.y*.02)*5.; vec2 g=floor(q/cs), h=q-g*cs;
    float r=hash(g+k*53.); vec2 c=floor(vec2(hash(g+k*5.+1.),hash(g+k*9.+2.))*(cs-4.))+1.; vec2 d=abs(h-c);
    float sz=k<2.?.5:k<4.?1.:1.6; float flake=k>3.?step(d.x+d.y,1.6):step(max(h.x-c.x,h.y-c.y),sz)*step(0.,min(h.x-c.x,h.y-c.y));
    s=max(s,flake*step(r,uSnow*.86)*(.4+.13*k)); }
  float t=clamp(a+s,0.,1.); vec3 c=mix(uTint,uTint*.6+.45,s>a?1.:.25);
  finalColor=vec4(c*t,t);
}`;

const arr = (c: RGB) => c as unknown as Float32Array;

export interface Frame {
  sky: SkyState; hour: number; wx: WeatherMix; odo: number; speed: number; time: number; dt: number;
  settled: number; wet: number; moon: number | null; phase: number; lamp: number;
  /** The closest station or fork and how many metres ahead it stands. */
  station: { station: PlaceSpec; ahead: number }; signal: boolean;
}

/** Everything on the far side of the glass, composed at one art pixel per texel. */
export class Landscape {
  private back = new Container();
  private front = new Container();
  private backRT: RenderTexture;
  readonly rt: RenderTexture;
  readonly horizon: number;
  private sky: Quad; private water: Quad; private field: Quad; private fall: Quad;
  private mists: { q: Quad; speed: number; gain: number }[] = [];
  private layers: { q: Quad; speed: number; haze: number; far: number; w: number; near: boolean }[] = [];
  private platforms = new Map<string, { q: Quad; art: StationArt }>();
  private platformLayer = new Container();
  /** Whatever is drifting past just now. */
  passing: Passing | null = null;
  private bases: { base: number; mesh: Container }[] = [];
  /** Warm light from platform lamps sliding past the window, 0..1. */
  sweep = 0;
  private driftX = 0; private driftY = 0; private run = 0;
  readonly moonAt = { x: 0, y: 0 };

  constructor(readonly w: number, readonly h: number, line: LineSpec) {
    this.horizon = Math.round(Math.max(h * 0.6, h - 140));   // tall windows get more sky, not more field
    const H = this.horizon, sc = line.scenery;
    const opts = { width: w, height: h, resolution: 1, antialias: false, scaleMode: 'nearest' as const };
    this.backRT = RenderTexture.create(opts);
    this.rt = RenderTexture.create(opts);

    this.sky = new Quad(w, h, SKY, {
      uTop: v3(), uMid: v3(), uLow: v3(), uHor: v3(), uHaze: v3(), uMoon: v2(), uStars: f(), uCloud: f(), uFog: f(), uTime: f(),
      uHorizon: f(H), uDrift: f(), uPhase: f(), uMoonOn: f(), uStorm: f(),
    });
    this.back.addChild(this.sky.mesh);

    const addMist = (to: Container, y: number, hh: number, speed: number, gain: number) => {
      const q = new Quad(w, hh, MIST, { uAmt: f(), uTime: f(), uOff: f(), uHaze: v3(), uHor: v3() });
      q.mesh.y = y; to.addChild(q.mesh); this.mists.push({ q, speed, gain });
    };
    const fr = sc.field.ramp.map(hex), fs = sc.field.snow.map(hex);
    this.field = new Quad(w, h - H - sc.waterTo, FIELD, {
      uFrom: f(sc.waterTo), uOdo: f(), uPpm: f(PX_PER_M), uSnow: f(), uWet: f(), uLights: f(), uFog: f(), uLamp: f(1),
      uR0: v3(fr[0]), uR1: v3(fr[1]), uR2: v3(fr[2]), uR3: v3(fr[3]), uS0: v3(fs[0]), uS1: v3(fs[1]), uS2: v3(fs[2]), uS3: v3(fs[3]),
      uAmb: v3(), uHaze: v3(), uLow: v3(),
    });
    this.field.mesh.y = H + sc.waterTo;
    this.water = new Quad(w, sc.waterTo + 6, WATER, {
      uView: { value: new Float32Array([w, h]), type: 'vec2<f32>' }, uMoon: v2(), uHorizon: f(H), uOff: f(), uTime: f(), uRain: f(), uFog: f(),
      uMoonOn: f(), uPhase: f(), uHaze: v3(), uAmb: v3(), uLow: v3(),
    }, { uBack: this.backRT.source });
    this.water.mesh.y = H;

    let groundDown = false;
    for (const spec of sc.layers) {
      const far = spec.base < 12;
      if (!far && !groundDown) {
        this.front.addChild(this.water.mesh);
        addMist(this.front, H - 20, 46, 0.6, 0.85);
        this.front.addChild(this.field.mesh);
        groundDown = true;
      }
      const r = spec.ramp.map(hex);
      const q = new Quad(w, spec.height, LAYER, {
        uTexSize: { value: new Float32Array([spec.width, spec.height]), type: 'vec2<f32>' }, uScroll: f(), uHazeAmt: f(), uLights: f(), uSnow: f(), uTime: f(), uWet: f(),
        uR0: v3(r[0]), uR1: v3(r[1]), uR2: v3(r[2]), uR3: v3(r[3]), uAmb: v3(), uHaze: v3(), uSnowCol: v3(fs[3]), uGap: v2(),
      }, { uTex: paintLayer(spec).source });
      const near = spec.base > 124;
      if (near && !this.platformLayer.parent) this.front.addChild(this.platformLayer);
      q.mesh.y = H + spec.base - spec.height;
      (far ? this.back : this.front).addChild(q.mesh);
      if (spec.id === 'range') addMist(this.back, H - 56, 56, 0.15, 0.7);
      if (spec.id === 'lakeside') addMist(this.front, H - 4, 58, 2.4, 0.5);
      if (!far) this.bases.push({ base: spec.base, mesh: q.mesh });
      this.layers.push({ q, speed: spec.speed !== undefined ? spec.speed * PX_PER_M : scrollAt(spec.base), haze: spec.haze, far: clamp(1 - spec.base / 150), w: spec.width, near });
    }
    if (!this.platformLayer.parent) this.front.addChild(this.platformLayer);
    this.snowCol = fs[3];
    this.fall = new Quad(w, h, FALL, {
      uRain: f(), uSnow: f(), uTime: f(), uSlant: f(), uDriftX: f(), uDriftY: f(), uRun: f(), uTint: v3(),
    });
    this.front.addChild(this.fall.mesh);
  }

  /** Set something drifting past, at its proper depth among the trees. */
  show(spec: SightingSpec) {
    this.passing?.destroy();
    const p = (this.passing = new Passing(spec, this.w, this.h, this.horizon));
    if (p.behindHills) this.back.addChildAt(p.root, 1);
    else { const next = this.bases.find((b) => b.base > (spec.base ?? 60)); this.front.addChildAt(p.root, next ? this.front.getChildIndex(next.mesh) : this.front.children.length - 1); }
  }

  private snowCol: RGB;
  private platform(spec: PlaceSpec) {
    let p = this.platforms.get(spec.id);
    if (!p) {
      const art = paintStation(spec), r = spec.ramp.map(hex);
      const q = new Quad(this.w, STATION.h, PLATFORM, {
        uTexSize: v2(), uMaster: { value: new Float32Array(art.master ? [art.master.x, art.master.y] : [-99, -99]), type: 'vec2<f32>' }, uLeft: f(), uW: f(art.w), uLights: f(), uSnow: f(), uWet: f(), uFog: f(),
        uSignal: f(), uFrom: f(STATION.backBelowHorizon - STATION.back), uLamp: f(), uTrain: f(),
        uR0: v3(r[0]), uR1: v3(r[1]), uR2: v3(r[2]), uR3: v3(r[3]), uAmb: v3(), uHaze: v3(), uSnowCol: v3(this.snowCol),
      }, { uTex: art.map.texture().source });
      q.mesh.y = this.horizon + STATION.backBelowHorizon - STATION.back;
      this.platformLayer.addChild(q.mesh); this.platforms.set(spec.id, (p = { q, art }));
    }
    return p;
  }

  render(r: Renderer, s: Frame) {
    const { sky, wx } = s, storm = Math.max(wx.rain, wx.snow * 0.45);
    const dim = (c: RGB): RGB => [c[0] * (1 - 0.24 * storm), c[1] * (1 - 0.2 * storm), c[2] * (1 - 0.15 * storm)];
    const amb = dim(sky.ambient), haze = dim(sky.haze), low = dim(sky.low);
    const t = s.time % 4096;
    if (s.moon !== null) { this.moonAt.x = this.w * (0.9 - 0.8 * s.moon); this.moonAt.y = this.horizon * (0.82 - 0.66 * Math.sin(s.moon * Math.PI)); }
    const moonOn = s.moon === null ? 0 : clamp(sky.stars * 1.4);
    const moon = [this.moonAt.x, this.moonAt.y] as unknown as Float32Array;

    Object.assign(this.sky.u, {
      uTop: arr(dim(sky.top)), uMid: arr(dim(sky.mid)), uLow: arr(low), uHor: arr(dim(sky.horizon)), uHaze: arr(haze), uMoon: moon, uStars: sky.stars,
      uCloud: wx.cloud, uFog: wx.fog, uTime: t, uDrift: t * 1.1 + s.odo * 0.012, uPhase: s.phase, uMoonOn: moonOn, uStorm: storm,
    });
    Object.assign(this.water.u, { uMoon: moon, uOff: s.odo, uTime: t, uRain: wx.rain, uFog: wx.fog, uMoonOn: moonOn * (1 - 0.8 * wx.cloud), uPhase: s.phase, uHaze: arr(haze), uAmb: arr(amb), uLow: arr(low) });
    Object.assign(this.field.u, { uOdo: s.odo % 65536, uSnow: s.settled, uWet: s.wet, uLights: sky.stars, uFog: wx.fog * 0.85, uLamp: 0.5 + 0.5 * s.lamp, uAmb: arr(amb), uHaze: arr(haze), uLow: arr(low) });
    const gap = [-9, -9]; this.sweep = 0;
    for (const p of this.platforms.values()) p.q.mesh.visible = false;
    const off = s.station.ahead * PX_PER_M * (124 / 120);
    if (Math.abs(off) < 2600) {
      const { q, art } = this.platform(s.station.station), cx = this.w / 2 + off;
      const lights = clamp(Math.max(sky.stars * 1.4, sky.lights * 1.3) + 0.5 * wx.fog);
      q.mesh.visible = cx + art.w / 2 > 0 && cx - art.w / 2 < this.w;
      Object.assign(q.u, { uLeft: Math.floor(cx - art.anchor), uLights: lights, uSnow: s.settled, uWet: s.wet, uFog: wx.fog, uSignal: s.signal ? 1 : 0, uLamp: 0.5 + 0.5 * s.lamp, uTrain: sky.stars, uAmb: arr(amb), uHaze: arr(haze) });
      if (art.extent) { gap[0] = cx - art.extent; gap[1] = cx + art.extent; }
      for (const x of art.lamps) this.sweep += lights * Math.exp(-(((cx + x - this.w / 2) / (this.w * 0.22)) ** 2));
    }
    for (const l of this.layers) {
      if (l.near) l.q.u.uGap = new Float32Array(gap);
      const fog = wx.fog * (0.12 + 0.8 * l.far * l.far);
      Object.assign(l.q.u, { uScroll: mod(s.odo * l.speed, l.w), uHazeAmt: 1 - (1 - l.haze) * (1 - fog), uLights: sky.lights * (1 - 0.6 * wx.fog), uSnow: s.settled, uTime: t, uWet: s.wet, uAmb: arr(amb), uHaze: arr(haze) });
    }
    for (const m of this.mists) Object.assign(m.q.u, { uAmt: clamp((0.3 + 0.75 * wx.fog) * m.gain), uTime: t, uOff: (s.odo * m.speed) % 40000, uHaze: arr(haze), uHor: arr(dim(sky.horizon)) });

    if (this.passing) {
      this.passing.update({ time: s.time, dt: s.dt, speed: s.speed, scroll: scrollAt, amb, haze, fog: wx.fog, lights: clamp(sky.stars * 1.3), snow: s.settled });
      if (this.passing.done) { this.passing.destroy(); this.passing = null; }
    }
    this.driftX = (this.driftX + s.dt * (6 + s.speed * 9)) % 61200;
    this.driftY = (this.driftY + s.dt * 34) % 61200;
    this.run = (this.run + s.dt) % 900;
    Object.assign(this.fall.u, { uRain: wx.rain, uSnow: wx.snow, uTime: t, uSlant: -(0.1 + s.speed * 0.042), uDriftX: this.driftX, uDriftY: this.driftY, uRun: this.run, uTint: arr([sky.horizon[0] * 0.5 + 0.28, sky.horizon[1] * 0.5 + 0.32, sky.horizon[2] * 0.5 + 0.36]) });

    r.render({ container: this.back, target: this.backRT, clear: true });
    this.front.visible = true;
    r.render({ container: this.backSprite(), target: this.rt, clear: true });
    r.render({ container: this.front, target: this.rt, clear: false });
  }
  private bs?: Container;
  private backSprite() {
    if (!this.bs) {
      const q = new Quad(this.w, this.h, `uniform sampler2D uBack; void main(){ finalColor=texelFetch(uBack,ivec2(vUV*uSize),0); }`, {}, { uBack: this.backRT.source });
      this.bs = new Container(); this.bs.addChild(q.mesh);
    }
    return this.bs;
  }
  destroy() { this.passing?.destroy(); this.passing = null; this.back.destroy({ children: true }); this.front.destroy({ children: true }); this.bs?.destroy({ children: true }); this.backRT.destroy(true); this.rt.destroy(true); }
}
