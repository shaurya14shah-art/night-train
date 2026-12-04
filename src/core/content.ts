import sky from '../../content/sky.json';
import weather from '../../content/weather.json';
import map from '../../content/map.json';
import sightings from '../../content/sightings.json';
import passengers from '../../content/passengers.json';
import chat from '../../content/chat.json';
import quests from '../../content/quests.json';
import market from '../../content/market.json';
import decor from '../../content/decor.json';
import radio from '../../content/radio.json';
import type { GameData } from './smallhours';
import type { Look } from '../art/portrait';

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
  /** The line whose stub set must be finished first. */
  opens?: string;
  weather: Record<WeatherKind, number>;
  cruise: { min: number; max: number };
  scenery: { waterTo: number; field: { ramp: Ramp; snow: Ramp }; layers: LayerSpec[] };
}

export interface StationPart { kind: string; x: number; [k: string]: number | string }
/** Something that stands beside the line: a station, or a fork with its signal box. */
export interface PlaceSpec { id: string; name: string; ramp: Ramp; platform: number; reach?: number; parts: StationPart[] }
export interface StationSpec extends PlaceSpec {
  /** Chalked on the lever's plate until you have been there. */
  hint: string; note: string; card: string; ink: string; stamp: string[];
}
export interface SightingSpec {
  id: string; name: string; kind: 'sprite' | 'ghost' | 'meteor' | 'aurora' | 'fireflies'; rarity: 'common' | 'uncommon' | 'rare';
  lines: string[]; weather: WeatherKind[]; hours: [number, number][];
  hint: string; note: string; base?: number; /** Art pixels a second, for things too far off to pass by with the scenery. */ speed?: number; ramp?: Ramp; sprite?: string[][]; sketch: string[];
}
export interface TalkNode { say: string; choices?: { line: string; to: string; set?: string }[] }
export interface PassengerSpec {
  id: string; name: string; role: string; boards: string[]; to: string[]; persona: string; look: Look;
  /** Rides as an ordinary passenger only once this quest is done. */
  quest?: string;
  recall?: Record<string, string>; tree: Record<string, TalkNode>; punched: string; bye: string; smalltalk: string[];
}
export interface QuestStage { node: string; note: string; knows: string }
export interface QuestSpec {
  id: string; passenger: string; title: string; about: string; stubs: number; boards: string[];
  begin: QuestStage; steps: (QuestStage & { at: string; slip: string })[];
  astray: string[]; gone: string[]; gift: string; sketch: string[];
}
export interface GoodSpec {
  id: string; kind: 'curtains' | 'lamp' | 'punch' | 'tip' | 'wagon'; name: string; text: string; price: number; again?: boolean;
  ramp?: string[]; shade?: string[]; light?: [number, number, number]; wagon?: string;
}
export interface MarketSpec extends GameData {
  goods: GoodSpec[]; earn: { ticket: number; stub: number; sighting: Record<string, number>; again: number; quest: number };
  moth: { name: string; look: Look; rules: string } & Record<'hello' | 'good' | 'clear' | 'bust' | 'win' | 'buy' | 'poor', string[]>;
}
export type Surface = 'shelf' | 'ledge' | 'wall' | 'floor';
export interface DecorSpec {
  id: string; name: string; text: string; from: string; price?: number; on: Surface[]; does?: 'radio' | 'light' | 'bell' | 'clock';
  art: string[]; ink: Record<string, string>;
}
export interface StationSignal { id: string; name: string; track: string; volume: number }
export interface MapNode extends Partial<PlaceSpec> { id: string; kind: 'station' | 'fork'; x: number; y: number; label: 'w' | 'e' }
export interface TrackSpec { id: string; line: string; a: string; b: string; minutes: number; path: [number, number][]; opens?: string }
export interface MapSpec {
  title: string; start: string; size: [number, number];
  land: { seed: number; cx: number; cy: number; rx: number; ry: number };
  /** 'label' is where the name is written once any track of 'line' has been ridden. */
  regions: { name: string; label?: [number, number]; line?: string; glyph: string; x: number; y: number; r: number; count: number }[];
  nodes: MapNode[]; tracks: TrackSpec[];
}

const stationFiles = import.meta.glob<{ line: string; stations: StationSpec[] }>('../../content/stations/*.json', { eager: true, import: 'default' });
const lineFiles = import.meta.glob<LineSpec>('../../content/lines/*.json', { eager: true, import: 'default' });

/** Everything the world is made of. Add a JSON file under /content and it appears here. */
export const content = {
  sky: sky.keys as SkyKey[],
  weather: weather as unknown as { blockMinutes: number; blendMinutes: number; kinds: Record<WeatherKind, WeatherMix> },
  lines: new Map(Object.values(lineFiles).map((l) => [l.id, l])),
  map: map as unknown as MapSpec,
  passengers: passengers.passengers as unknown as PassengerSpec[],
  decor: decor.items as unknown as DecorSpec[],
  radio: radio.stations as StationSignal[],
  market: market as unknown as MarketSpec,
  quests: quests.quests as unknown as QuestSpec[],
  chat: chat as { url: string; model: string; keepAlive: string; setting: string },
  sightings: sightings.sightings as unknown as SightingSpec[],
  stations: new Map(Object.values(stationFiles).map((f) => [f.line, f.stations])),
};
