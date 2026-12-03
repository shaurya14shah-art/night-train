import type { Run } from './smallhours';

/** One versioned blob in localStorage. Unknown keys are kept, so nothing is ever lost between versions. */
export interface StubRecord { first: number; last: number; count: number }
export interface JournalRecord { first: number; last: number; count: number; where: string; weather: string }
/** What is in use of the things bought from Moth: one of each kind. */
export interface Worn { curtains?: string; lamp?: string; punch?: string }
export interface Line { who: 'you' | 'them'; text: string }
/** Somebody sitting in a compartment right now. An empty `to` means they don't know yet. */
export interface Seat { id: string; from: string; to: string; punched: boolean }
/** `when[0]` is the day it began, then one date per step. `heard` is the last step they have told you about. */
export interface QuestRecord { when: number[]; heard: number }
/** What a passenger remembers of you. */
export interface Person { rides: number; met: number; last: number; lastTo: string; talk: Line[]; flags: string[] }
export interface SaveData {
  v: 1; volume: number; lamp: boolean;
  /** Where the train is: the track, the end it came from, and metres along it. */
  ride: { track: string; from: string; metres: number } | null;
  /** How much of each track has been ridden, as a fraction inward from each end. */
  explored: Record<string, { a: number; b: number }>;
  stubs: Record<string, StubRecord>;
  journal: Record<string, JournalRecord>;
  glims: number; owned: string[]; worn: Worn; charms: string[];
  /** A game of Small Hours left on the table. */
  run: Run | null; wins: number; best: number;
  /** Moth's suitcase, repacked at every station. */
  stock: string[]; tip: boolean;
  quests: Record<string, QuestRecord>;
  /** Things people have given you, for the cabin. */
  gifts: string[];
  /** Where each thing stands in the cabin (bottom centre; on a wall, its middle), and which lights are off. */
  decor: Record<string, { x: number; y: number; on: string }>; dark: string[];
  /** How many things you had when you last looked in. */
  looked: number; station: string;
  aboard: Seat[];
  people: Record<string, Person>;
  /** A stub lying on the ledge, still waiting for its stamp. */
  unstamped: string | null;
}
const KEY = 'night-train';
const defaults: SaveData = { v: 1, volume: 0.6, lamp: true, ride: null, explored: {}, stubs: {}, journal: {}, glims: 6, owned: [], worn: {}, charms: [], run: null, wins: 0, best: 0, stock: [], tip: false, quests: {}, gifts: [], decor: {}, dark: [], looked: 0, station: 'evening', aboard: [], people: {}, unstamped: null };

const read = (): SaveData => {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...defaults }; }
};

export const save = {
  data: read(),
  patch(p: Partial<SaveData>) {
    Object.assign(this.data, p);
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private window: play on without saving */ }
  },
};
