import type { LineSpec } from './content';
import { clamp, lerp } from './util';

/** Rail length in metres, and where the four audible axles meet a joint. Quiet ones belong to the far bogie. */
export const RAIL = 18.3;
export const AXLES = [
  { at: 0, gain: 1, voice: 0 }, { at: 2.5, gain: 0.82, voice: 1 },
  { at: 10.6, gain: 0.34, voice: 0 }, { at: 13.1, gain: 0.28, voice: 1 },
] as const;
const BRAKE = 0.36, PULL = 0.75;

export class Train {
  /** metres per second */
  speed = 0;
  /** metres since the session began */
  odo = 0;
  constructor(public line: LineSpec) {}

  /** Slow, aperiodic drift between the line's easy and brisk pace: curves, gradients, a driver in no hurry. */
  private cruise(sec: number) {
    const n = 0.5 + 0.32 * Math.sin(sec / 47) + 0.18 * Math.sin(sec / 19.3 + 1.7);
    return lerp(this.line.cruise.min, this.line.cruise.max, clamp(n)) / 3.6;
  }

  /** Move for `h` seconds with `left` metres to the next stop. Returns the metres covered; never overshoots. */
  step(h: number, sec: number, left: number) {
    const gap = this.cruise(sec) - this.speed;
    this.speed += clamp(gap * 0.5, -0.9, PULL) * h;
    this.speed = Math.min(this.speed, Math.max(0.3, Math.sqrt(2 * BRAKE * left)));
    const moved = Math.min(left, this.speed * h);
    this.odo += moved;
    if (left - moved < 0.02) this.speed = 0;
    return moved;
  }
  get kmh() { return this.speed * 3.6; }
  /** Metres for a leg to take `minutes` of real time, allowing for getting going and slowing down. */
  static legLength(line: LineSpec, minutes: number) {
    const v = (line.cruise.min + line.cruise.max) / 7.2;
    return v * Math.max(20, minutes * 60 - v / PULL / 2 - v / BRAKE / 2);
  }
}
