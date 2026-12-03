import { content, type SkyKey } from './content';
import { hex, lerp, mixRGB, mod, type RGB } from './util';

const q = new URLSearchParams(location.search);
/** ?hour=5.5 pins the clock for looking at a particular time of night. */
const pinned = q.has('hour') ? Number(q.get('hour')) : null;

export function localHour(now = new Date()) {
  if (pinned !== null && Number.isFinite(pinned)) return mod(pinned, 24);
  return now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
}

export interface SkyState {
  top: RGB; mid: RGB; low: RGB; horizon: RGB; ambient: RGB; haze: RGB; cabin: RGB; stars: number; lights: number;
}

export function skyAt(hour: number): SkyState {
  const keys = content.sky;
  let i = keys.length - 1;
  for (let k = 0; k < keys.length; k++) if (keys[k].hour <= hour) i = k;
  const a = keys[i], b = keys[(i + 1) % keys.length];
  const span = mod(b.hour - a.hour, 24) || 24;
  const t = mod(hour - a.hour, 24) / span;
  const c = (k: keyof SkyKey) => mixRGB(hex(a[k] as string), hex(b[k] as string), t);
  return {
    top: c('top'), mid: c('mid'), low: c('low'), horizon: c('horizon'), ambient: c('ambient'), haze: c('haze'), cabin: c('cabin'),
    stars: lerp(a.stars, b.stars, t), lights: lerp(a.lights, b.lights, t),
  };
}

/** The real moon: 0 new, 0.5 full. */
export function moonPhase(now = new Date()) {
  return mod((now.getTime() / 86400000 - 10962.76) / 29.530588, 1);
}

/** Moon crosses the window between 17:30 and 06:30. Returns 0..1 across, or null when it is down. */
export function moonTrack(hour: number) {
  const t = mod(hour - 17.5, 24) / 13;
  return t <= 1 ? t : null;
}
