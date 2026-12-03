import type { LineSpec } from './content';
import { clamp, lerp } from './util';

/** Rail length in metres, and where the four audible axles meet a joint. Quiet ones belong to the far bogie. */
export const RAIL = 18.3;
export const AXLES = [
  { at: 0, gain: 1, voice: 0 }, { at: 2.5, gain: 0.82, voice: 1 },
  { at: 10.6, gain: 0.34, voice: 0 }, { at: 13.1, gain: 0.28, voice: 1 },
] as const;

export class Train {
  /** metres per second */
  speed = 0;
  /** metres since the session began */
  odo = 0;
  moving = false;
  constructor(public line: LineSpec) {}

  /** Slow, aperiodic drift between the line's easy and brisk pace: curves, gradients, a driver in no hurry. */
  private target(sec: number) {
    if (!this.moving) return 0;
    const n = 0.5 + 0.32 * Math.sin(sec / 47) + 0.18 * Math.sin(sec / 19.3 + 1.7);
    return lerp(this.line.cruise.min, this.line.cruise.max, clamp(n)) / 3.6;
  }

  advance(dt: number, sec: number) {
    const step = 0.25;
    for (let left = dt; left > 0; left -= step) {
      const h = Math.min(step, left);
      const gap = this.target(sec) - this.speed;
      this.speed = Math.max(0, this.speed + clamp(gap * 0.5, -0.9, 0.75) * h);
      this.odo += this.speed * h;
    }
  }
  get kmh() { return this.speed * 3.6; }
}
