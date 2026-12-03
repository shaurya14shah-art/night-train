/** One versioned blob in localStorage. Unknown keys are kept, so nothing is ever lost between versions. */
export interface StubRecord { first: number; last: number; count: number }
export interface JournalRecord { first: number; last: number; count: number; where: string; weather: string }
export interface Line { who: 'you' | 'them'; text: string }
/** Somebody sitting in a compartment right now. */
export interface Seat { id: string; from: string; to: string; punched: boolean }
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
  aboard: Seat[];
  people: Record<string, Person>;
  /** A stub lying on the ledge, still waiting for its stamp. */
  unstamped: string | null;
}
const KEY = 'night-train';
const defaults: SaveData = { v: 1, volume: 0.6, lamp: true, ride: null, explored: {}, stubs: {}, journal: {}, aboard: [], people: {}, unstamped: null };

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
