import { content, type LineSpec, type PlaceSpec, type StationSpec, type TrackSpec } from './content';
import { save } from './save';
import { BRAKE, Train } from './train';
import { world, type Side } from './world';

/** ?leg=1 makes every track take one minute, for looking at stations. */
const pinnedLeg = Number(new URLSearchParams(location.search).get('leg')) || 0;
/** Seconds at a platform before the train leaves by itself. Pulling the cord leaves sooner. */
export const DWELL = 45;
/** Seconds the lever waits before the train makes up its own mind. */
export const PONDER = 30;

export interface Choice { at: string; ways: Record<Side, TrackSpec>; picked: Side | null; left: number }
export interface RideEvents {
  arrive: (s: StationSpec) => void; depart: (byHand: boolean) => void;
  picked: (side: Side, byHand: boolean) => void; points: () => void;
}

/** The journey itself: which track we are on, braking for platforms, forks, waiting, setting off again. */
export class Ride {
  track: TrackSpec; from: string; metres = 0;
  running = false;
  /** Seconds until the train leaves by itself; null means it waits for the cord. */
  dwell: number | null = null;
  /** Set while the lever is up. */
  choice: Choice | null = null;

  get line(): LineSpec { return this.train.line; }
  constructor(line: LineSpec, readonly train: Train, private on: RideEvents) {
    void line;
    const r = carryOver() ?? save.data.ride, t = r && world.track(r.track);
    if (r && t && (r.from === t.a || r.from === t.b)) { this.track = t; this.from = r.from; this.metres = Math.min(Math.max(0, r.metres), this.length - 1); }
    else { this.from = content.map.start; this.track = world.exits(this.from, null)[0]; }
  }
  get to() { return world.other(this.track, this.from); }
  get length() {
    const stops = [this.track.a, this.track.b].filter((n) => world.node(n).kind === 'station').length;
    return Train.legLength(content.lines.get(this.track.line) ?? this.line, pinnedLeg || this.track.minutes, stops);      // the track's own line: never whatever scenery happens to be showing
  }
  get left() { return Math.max(0, this.length - this.metres); }
  /** The station we are standing at, or left last. Null when the track began at a fork. */
  get here() { return world.station(this.from); }
  get atPlatform() { return !this.running && this.metres === 0 && !!this.here; }
  /** 0..1 along this track, for the brass marker. */
  get along() { return this.metres / this.length; }
  /** The place closest to the window and how many metres ahead of us it stands (behind is negative). */
  get nearest(): { station: PlaceSpec; ahead: number } {
    return this.left < this.metres ? { station: world.place(this.to), ahead: this.left } : { station: world.place(this.from), ahead: -this.metres };
  }
  /** The stationmaster lifts a lantern just before we go and while we pull out. */
  get signal() { return this.running ? this.metres < 90 : this.dwell !== null && this.dwell < 6; }

  depart(byHand = true) {
    if (this.running) return;
    this.running = true; this.dwell = null;
    this.on.depart(byHand);
  }
  /** Throw the lever. You may change your mind until the wheels reach the points. */
  choose(side: Side, byHand = true) {
    if (!this.choice || this.choice.picked === side) return;
    this.choice.picked = side;
    this.on.picked(side, byHand);
  }

  /** How fast we may go, given what lies at the end of this track. */
  private cap() {
    const d = this.left;
    if (world.node(this.to).kind === 'station') return Math.max(0.3, Math.sqrt(2 * BRAKE * d));
    if (world.exits(this.to, this.track).length < 2) return Infinity;
    if (this.choice?.picked) return Math.sqrt(64 + 2 * BRAKE * d);           // through the points at a trot
    return Math.sqrt(6.25 + 2 * BRAKE * Math.max(0, d - 75));                 // down to a walk, waiting for the lever
  }

  advance(dt: number, sec: number) {
    const STEP = 0.25;
    for (let t = 0; t < dt; t += STEP) {
      const h = Math.min(STEP, dt - t);
      if (!this.running) {
        if (this.dwell === null) return;
        if ((this.dwell -= h) <= 0) this.depart(false);
        continue;
      }
      this.metres += this.train.step(h, sec - dt + t, this.left, this.cap());
      if (!this.choice && this.left < 130 && world.node(this.to).kind === 'fork') {
        const ways = world.exits(this.to, this.track);
        if (ways.length > 1) this.choice = { at: this.to, ways: world.sides(this.to, this.track, ways.slice(0, 2)), picked: null, left: PONDER };
      }
      if (this.choice && !this.choice.picked && ((this.choice.left -= h) <= 0 || this.left < 1)) this.choose(Math.random() < 0.5 ? 'left' : 'right', false);
      if (this.left < 0.02) this.reach();
    }
    if (this.running) world.explore(this.track, this.from, this.along);
  }
  private reach() {
    const id = this.to, came = this.track, stop = world.station(id);
    world.explore(came, this.from, 1);
    const ways = world.exits(id, came);
    this.track = (this.choice?.picked && this.choice.ways[this.choice.picked]) || ways[0] || came;       // a dead end sends us back
    this.from = id; this.metres = 0;
    if (stop) { this.running = false; this.dwell = DWELL; this.train.speed = 0; } else this.on.points();
    this.choice = null;
    this.store();
    if (stop) this.on.arrive(stop);
  }
  store() { save.patch({ ride: { track: this.track.id, from: this.from, metres: this.metres } }); }
}

/** Saves from before the fork counted stops along a straight line. Put that train on the matching track, fog already lifted where it has been. */
function carryOver() {
  const old = save.data.ride as unknown as { at?: number; dir?: number; metres: number } | null;
  if (!old || old.at === undefined) return null;
  const stops = ['mossgate', 'saint-alder', 'resin-mill', 'highlonely'], legs = [['fern-mile'], ['heron-road', 'mill-road'], ['ridge-loop']];
  const explored = { ...save.data.explored };
  legs.forEach((leg, i) => { if (save.data.stubs[stops[i]] && save.data.stubs[stops[i + 1]]) for (const t of leg) explored[t] = { a: 1, b: 1 }; });
  const at = Math.min(Math.max(0, old.at), 3), dir = (at === 3 ? -1 : at === 0 ? 1 : old.dir === -1 ? -1 : 1), leg = legs[Math.min(at, at + dir)];
  const ride = { track: dir === 1 ? leg[0] : leg[leg.length - 1], from: stops[at], metres: Math.max(0, old.metres) };
  save.patch({ ride, explored });
  return ride;
}

/** Every pass counts. The first makes the stub; later ones add a tally. */
export function recordStub(id: string, now = Date.now()) {
  const old = save.data.stubs[id];
  save.patch({ stubs: { ...save.data.stubs, [id]: { first: old?.first ?? now, last: now, count: (old?.count ?? 0) + 1 } }, unstamped: id });
}
