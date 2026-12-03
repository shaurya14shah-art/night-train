import sky from '../../content/sky.json';
import weather from '../../content/weather.json';

export type Ramp = [string, string, string, string];
export interface SkyKey {
  hour: number; top: string; mid: string; low: string; horizon: string;
  ambient: string; haze: string; cabin: string; stars: number; lights: number;
}
export type WeatherKind = 'clear' | 'rain' | 'snow' | 'fog';
export interface WeatherMix { rain: number; snow: number; fog: number; cloud: number }
export interface LayerSpec {
  id: string; generator: string; seed: number; width: number; height: number;
  base: number; speed?: number; haze: number; snowline?: number;
  params: Record<string, number>; ramp: Ramp;
}
export interface LineSpec {
  id: string; name: string;
  weather: Record<WeatherKind, number>;
  cruise: { min: number; max: number };
  scenery: { waterTo: number; field: { ramp: Ramp; snow: Ramp }; layers: LayerSpec[] };
}

export interface StationPart { kind: string; x: number; [k: string]: number | string }
export interface StationSpec {
  id: string; name: string; minutesToNext: number; note: string; ramp: Ramp; card: string; ink: string;
  platform: number; parts: StationPart[]; stamp: string[];
}

const stationFiles = import.meta.glob<{ line: string; stations: StationSpec[] }>('../../content/stations/*.json', { eager: true, import: 'default' });
const lineFiles = import.meta.glob<LineSpec>('../../content/lines/*.json', { eager: true, import: 'default' });

/** Everything the world is made of. Add a JSON file under /content and it appears here. */
export const content = {
  sky: sky.keys as SkyKey[],
  weather: weather as unknown as { blockMinutes: number; blendMinutes: number; kinds: Record<WeatherKind, WeatherMix> },
  lines: new Map(Object.values(lineFiles).map((l) => [l.id, l])),
  stations: new Map(Object.values(stationFiles).map((f) => [f.line, f.stations])),
};
