import { content, type SightingSpec, type WeatherKind } from './content';
import type { Ride } from './ride';
import { save } from './save';
import { world } from './world';

/** ?sight=stag brings one particular sighting past every few seconds, whatever the weather. */
const pinned = new URLSearchParams(location.search).get('sight');
const ODDS = { common: 6, uncommon: 3, rare: 1 } as const;

const within = (hour: number, spans: [number, number][]) => spans.some(([a, b]) => (a <= b ? hour >= a && hour < b : hour >= a || hour < b));

/** Decides what drifts past and when. Only counts time you are actually at the window. */
export class Spotter {
  /** Seconds at the window until something may appear. The first comes early, so you learn to look up. */
  private wait = pinned ? 2 : 45 + Math.random() * 30;
  private last = '';
  constructor(private ride: Ride) {}

  eligible(hour: number, kind: WeatherKind): SightingSpec[] {
    return content.sightings.filter((s) => s.lines.includes(this.ride.track.line) && s.weather.includes(kind) && within(hour, s.hours));
  }
  /** Open line, good speed, nothing else going on. */
  private get calm() { const r = this.ride; return r.running && !r.choice && r.train.speed > 9 && r.left > 420 && r.metres > 260; }

  /** Returns a sighting on the frame it should appear. */
  tick(dt: number, hour: number, kind: WeatherKind, busy: boolean): SightingSpec | null {
    if (busy || !this.calm) return null;
    if (save.data.tip && this.wait > 12) this.wait = 12;                                // Moth said to look up
    if ((this.wait -= dt) > 0) return null;
    if (pinned) { this.wait = 3; return content.sightings.find((s) => s.id === pinned) ?? null; }
    const pool = this.eligible(hour, kind).map((s) => ({ s, w: ODDS[s.rarity] * (save.data.journal[s.id] ? 1 : 2.2) * (s.id === this.last ? 0.35 : 1) }));
    if (!pool.length) { this.wait = 30; return null; }
    this.wait = 75 + Math.random() * 150;
    if (save.data.tip) { save.patch({ tip: false }); const top = [...pool].sort((a, b) => ODDS[a.s.rarity] - ODDS[b.s.rarity] || Number(!!save.data.journal[a.s.id]) - Number(!!save.data.journal[b.s.id]))[0].s; this.last = top.id; return top; }
    let r = Math.random() * pool.reduce((a, p) => a + p.w, 0);
    const hit = pool.find((p) => (r -= p.w) <= 0) ?? pool[0];
    this.last = hit.s.id;
    return hit.s;
  }
}

/** Where we are, the way you would write it in a notebook. */
export function whereabouts(ride: Ride) {
  const a = world.place(ride.from).name, b = world.place(ride.to).name;
  return ride.metres < 900 ? `just past ${a}` : ride.left < 900 ? `coming into ${b}` : `between ${a} and ${b}`;
}
/** Write it down. Returns true the first time. */
export function recordSighting(id: string, where: string, weather: WeatherKind, now = Date.now()) {
  const old = save.data.journal[id];
  save.patch({ journal: { ...save.data.journal, [id]: old ? { ...old, last: now, count: old.count + 1 } : { first: now, last: now, count: 1, where, weather } } });
  return !old;
}
