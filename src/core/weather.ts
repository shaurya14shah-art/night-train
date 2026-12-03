import { content, type LineSpec, type WeatherKind, type WeatherMix } from './content';
import { hash, lerp, smooth } from './util';

const pinned = new URLSearchParams(location.search).get('weather') as WeatherKind | null;

const pick = (line: LineSpec, block: number): WeatherKind => {
  const entries = Object.entries(line.weather) as [WeatherKind, number][];
  let r = hash(block * 7 + line.id.length * 131) * entries.reduce((s, e) => s + e[1], 0);
  for (const [k, w] of entries) if ((r -= w) <= 0) return k;
  return entries[0][0];
};

/**
 * Weather is a pure function of wall-clock time, so it keeps moving while the tab
 * sleeps and is exactly where you would expect when you come back.
 */
export function weatherAt(line: LineSpec, ms: number): WeatherMix & { kind: WeatherKind } {
  const { blockMinutes, blendMinutes, kinds } = content.weather;
  if (pinned && kinds[pinned]) return { ...kinds[pinned], kind: pinned };
  const m = ms / 60000 / blockMinutes;
  const i = Math.floor(m);
  const t = smooth(((m - i) * blockMinutes - (blockMinutes - blendMinutes)) / blendMinutes);
  const ka = pick(line, i), kb = pick(line, i + 1);
  const a = kinds[ka], b = kinds[kb];
  return {
    rain: lerp(a.rain, b.rain, t), snow: lerp(a.snow, b.snow, t), fog: lerp(a.fog, b.fog, t), cloud: lerp(a.cloud, b.cloud, t),
    kind: t > 0.5 ? kb : ka,
  };
}
