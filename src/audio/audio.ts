import { Howl, Howler } from 'howler';
import { AXLES, RAIL, type Train } from '../core/train';
import { content } from '../core/content';
import { save } from '../core/save';
import { clamp } from '../core/util';

const url = (n: string) => `${import.meta.env.BASE_URL}audio/${n}`;
const FX = ['horn', 'horn-far', 'dial', 'switch', 'cord', 'clink', 'stamp', 'paper', 'page', 'bell', 'brakes', 'hiss', 'lever', 'ratchet', 'points', 'pencil', 'glass', 'punch', 'door', 'knock', 'coin', 'deal', 'cuckoo'] as const;
type Fx = (typeof FX)[number];

/** Howler plays the beds and the touches; wheel clacks are placed on the Web Audio clock so they never drift. */
export class Sound {
  private fx = {} as Record<Fx, Howl>;
  private beds: Record<'rumble' | 'rain' | 'wind', Howl>;
  private music: Howl | null = null; private tuned = '';
  private clacks: AudioBuffer[] = [];
  private scheduledTo = 0;
  private nextHorn = 150 + Math.random() * 200;
  awake = false;

  constructor() {
    for (const n of FX) this.fx[n] = new Howl({ src: [url(`${n}.wav`)] });
    const bed = (src: string) => new Howl({ src: [url(src)], loop: true, volume: 0 });
    this.beds = { rumble: bed('rumble.wav'), rain: bed('rain.wav'), wind: bed('wind.wav') };
    Howler.autoSuspend = false;                        // keep running behind other windows
  }

  /** Call from a user gesture: browsers stay silent until then. */
  async wake() {
    if (this.awake) return;
    this.awake = true;
    Object.values(this.beds).forEach((b) => b.play());
    this.tune(save.data.station, 9000);
    await Howler.ctx?.resume();
    this.clacks = await Promise.all(['a', 'b'].map(async (v) => Howler.ctx.decodeAudioData(await (await fetch(url(`clack-${v}.wav`))).arrayBuffer())));
  }
  /** Turn the radio: whatever was playing fades under the new station. */
  tune(id: string, ms = 1800) {
    const s = content.radio.find((x) => x.id === id) ?? content.radio[0]; if (!this.awake || s.id === this.tuned) return;
    this.tuned = s.id; const old = this.music; if (old) { old.fade(old.volume(), 0, 900); setTimeout(() => old.unload(), 1000); } this.music = null;
    if (!s.track) return; const m = (this.music = new Howl({ src: [url(s.track)], loop: true, volume: 0 })); m.play(); m.fade(0, s.volume, ms);
  }
  get station() { return this.tuned; }
  /** For things that happen by themselves: stays silent, rather than queueing up, until the sound is on. */
  cue(n: Fx, volume = 1, rate = 1) { if (this.awake) this.play(n, volume, rate); }
  play(n: Fx, volume = 1, rate = 1) { const h = this.fx[n]; const id = h.play(); h.volume(volume, id); h.rate(rate, id); }
  setVolume(v: number) { Howler.volume(v * v); }        // a dial that feels even to the ear

  update(dt: number, train: Train, wx: { rain: number; snow: number; fog: number }) {
    if (!this.awake) return;
    const s = clamp(train.speed / 21);
    this.beds.rumble.volume(0.5 * Math.pow(s, 0.8)); this.beds.rumble.rate(0.78 + 0.3 * s);
    this.beds.rain.volume(0.42 * wx.rain * (0.85 + 0.15 * s));
    this.beds.wind.volume(clamp(0.05 * s + 0.2 * wx.snow + 0.07 * wx.fog + 0.05 * wx.rain));
    if (train.speed > 8 && (this.nextHorn -= dt) < 0) { this.nextHorn = 260 + Math.random() * 420; this.play('horn-far', 0.3 + Math.random() * 0.15, 0.96 + Math.random() * 0.05); }
    this.scheduleClacks(train);
  }

  private scheduleClacks(train: Train) {
    const ctx = Howler.ctx;
    if (!this.clacks.length || train.speed < 0.6 || ctx.state !== 'running') { this.scheduledTo = train.odo; return; }
    const ahead = document.hidden ? 1.6 : 0.16;        // background tabs only tick once a second
    const from = Math.max(this.scheduledTo, train.odo), to = train.odo + train.speed * ahead;
    if (to <= from) return;
    for (let joint = Math.floor((from - 14) / RAIL); joint * RAIL <= to; joint++) for (const a of AXLES) {
      const at = joint * RAIL + a.at; if (at <= from || at > to) continue;
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = this.clacks[a.voice];
      src.playbackRate.value = 0.94 + 0.1 * clamp(train.speed / 21) + (Math.random() - 0.5) * 0.04;
      g.gain.value = a.gain * (0.2 + 0.34 * clamp(train.speed / 18)) * (0.88 + Math.random() * 0.24);
      src.connect(g).connect(Howler.masterGain);
      src.start(ctx.currentTime + Math.max(0, (at - train.odo) / train.speed));
    }
    this.scheduledTo = to;
  }
}
