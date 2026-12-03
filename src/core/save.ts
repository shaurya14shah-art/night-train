/** One versioned blob in localStorage. Unknown keys are kept, so nothing is ever lost between versions. */
export interface StubRecord { first: number; last: number; count: number }
export interface SaveData {
  v: 1; volume: number; lamp: boolean;
  /** Where the train is: last station passed, which way it faces, metres along the leg. */
  ride: { line: string; at: number; dir: 1 | -1; metres: number } | null;
  stubs: Record<string, StubRecord>;
  /** A stub lying on the ledge, still waiting for its stamp. */
  unstamped: string | null;
}
const KEY = 'night-train';
const defaults: SaveData = { v: 1, volume: 0.6, lamp: true, ride: null, stubs: {}, unstamped: null };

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
