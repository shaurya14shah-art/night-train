import { content, type LineSpec, type StationSpec } from './content';
import { save } from './save';
import { Train } from './train';

/** ?leg=1 makes every leg take one minute, for looking at stations. */
const pinnedLeg = Number(new URLSearchParams(location.search).get('leg')) || 0;
/** Seconds at a platform before the train leaves by itself. Pulling the cord leaves sooner. */
export const DWELL = 45;

export interface RideEvents { arrive: (s: StationSpec) => void; depart: (byHand: boolean) => void }

/** The journey itself: which leg we are on, braking for the platform, waiting, setting off again. */
export class Ride {
  readonly stations: StationSpec[];
  at = 0; dir: 1 | -1 = 1; metres = 0;
  running = false;
  /** Seconds until the train leaves by itself; null means it waits for the cord. */
  dwell: number | null = null;

  constructor(readonly line: LineSpec, readonly train: Train, private on: RideEvents) {
    this.stations = content.stations.get(line.id) ?? [];
    if (this.stations.length < 2) throw new Error(`Line "${line.id}" needs at least two stations in content/stations`);
    const r = save.data.ride;
    if (r && r.line === line.id && this.stations[r.at]) { this.at = r.at; this.dir = r.dir === -1 ? -1 : 1; this.metres = Math.max(0, r.metres); }
    this.face();
    this.metres = Math.min(this.metres, this.legMetres - 1);
  }
  private face() {
    if (!this.stations[this.at + this.dir]) this.dir = this.dir === 1 ? -1 : 1;
  }
  get here() { return this.stations[this.at]; }
  get next() { return this.stations[this.at + this.dir]; }
  get legMetres() {
    const s = this.stations[Math.min(this.at, this.at + this.dir)];
    return Train.legLength(this.line, pinnedLeg || s.minutesToNext);
  }
  get left() { return this.legMetres - this.metres; }
  get atPlatform() { return !this.running && this.metres === 0; }
  /** 0..1 along the whole line, for the brass marker. */
  get along() { return (this.at + (this.metres / this.legMetres) * this.dir) / (this.stations.length - 1); }
  /** The station closest to the window and how many metres ahead of us it stands (behind is negative). */
  get nearest() { return this.left < this.metres ? { station: this.next, ahead: this.left } : { station: this.here, ahead: -this.metres }; }
  /** The stationmaster lifts a lantern just before we go and while we pull out. */
  get signal() { return this.running ? this.metres < 90 : this.dwell !== null && this.dwell < 6; }

  depart(byHand = true) {
    if (this.running) return;
    this.running = true; this.dwell = null;
    this.on.depart(byHand);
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
      this.metres += this.train.step(h, sec - dt + t, this.left);
      if (this.left < 0.02) {
        this.at += this.dir; this.metres = 0; this.running = false; this.dwell = DWELL; this.train.speed = 0;
        this.face();
        this.store();
        this.on.arrive(this.here);
      }
    }
  }
  store() { save.patch({ ride: { line: this.line.id, at: this.at, dir: this.dir, metres: this.metres } }); }
}

/** Every pass counts. The first makes the stub; later ones add a tally. */
export function recordStub(id: string, now = Date.now()) {
  const old = save.data.stubs[id];
  save.patch({ stubs: { ...save.data.stubs, [id]: { first: old?.first ?? now, last: now, count: (old?.count ?? 0) + 1 } }, unstamped: id });
}
