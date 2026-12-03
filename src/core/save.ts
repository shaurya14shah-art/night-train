/** One versioned blob in localStorage. Unknown keys are kept, so nothing is ever lost between versions. */
export interface SaveData { v: 1; volume: number; lamp: boolean }
const KEY = 'night-train';
const defaults: SaveData = { v: 1, volume: 0.6, lamp: true };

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
