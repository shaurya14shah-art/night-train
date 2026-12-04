import { content, type MapNode, type PlaceSpec, type StationSpec, type TrackSpec } from './content';
import { save } from './save';

const { nodes, tracks } = content.map;
const nodeById = new Map(nodes.map((n) => [n.id, n]));
const trackById = new Map(tracks.map((t) => [t.id, t]));
const stationById = new Map([...content.stations.values()].flat().map((s) => [s.id, s]));
for (const t of tracks) for (const e of [t.a, t.b]) if (!nodeById.has(e)) throw new Error(`Track "${t.id}" leads to "${e}", which is not on content/map.json`);
for (const n of nodes) if (n.kind === 'station' && !stationById.has(n.id)) throw new Error(`"${n.id}" is on the map but has no entry in content/stations`);

export type Side = 'left' | 'right';
/** Every stub of a line is in the album. */
export const lineDone = (line: string) => (content.stations.get(line) ?? []).every((s) => save.data.stubs[s.id]);
type XY = [number, number];

/** The railway as a graph: who joins whom, and what the bends look like on paper. */
export const world = {
  node: (id: string): MapNode => nodeById.get(id)!,
  track: (id: string): TrackSpec | undefined => trackById.get(id),
  station: (id: string): StationSpec | undefined => stationById.get(id),
  place: (id: string): PlaceSpec => stationById.get(id) ?? (nodeById.get(id) as PlaceSpec),
  other: (t: TrackSpec, id: string) => (t.a === id ? t.b : t.a),
  /** Ways onward from a node, not counting the one we came in by. */
  exits: (id: string, by: TrackSpec | null) => tracks.filter((t) => t !== by && (t.a === id || t.b === id) && (!t.opens || lineDone(t.opens))),
  /** Which line a station or fork belongs to, by the tracks that reach it. */
  lineAt: (id: string) => [...content.stations].find(([, s]) => s.some((x) => x.id === id))?.[0] ?? tracks.find((t) => t.a === id || t.b === id)!.line,

  /** The track's line on the map, smoothed, running a to b. */
  curve(t: TrackSpec): XY[] {
    const A = nodeById.get(t.a)!, B = nodeById.get(t.b)!, p: XY[] = [[A.x, A.y], ...t.path, [B.x, B.y]], out: XY[] = [];
    for (let i = 0; i < p.length - 1; i++) {
      const [p0, p1, p2, p3] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
      for (let k = 0; k < 14; k++) {
        const u = k / 14, f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3);
        out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    out.push(p[p.length - 1]);
    return out;
  },
  /** A point on the map, `u` of the way from the track's a end. */
  at(t: TrackSpec, u: number): XY {
    const c = world.curve(t), len = [0];
    for (let i = 1; i < c.length; i++) len.push(len[i - 1] + Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]));
    const want = Math.min(1, Math.max(0, u)) * len[len.length - 1];
    let i = 1; while (i < len.length - 1 && len[i] < want) i++;
    const k = (want - len[i - 1]) / (len[i] - len[i - 1] || 1);
    return [c[i - 1][0] + (c[i][0] - c[i - 1][0]) * k, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * k];
  },
  /** Which of two ways out of a fork lies to the left, as the map is drawn. */
  sides(id: string, by: TrackSpec, ways: TrackSpec[]): Record<Side, TrackSpec> {
    const n = nodeById.get(id)!, toward = (t: TrackSpec): XY => world.at(t, t.a === id ? 0.35 : 0.65), [ix, iy] = toward(by);
    const turn = (t: TrackSpec) => { const [x, y] = toward(t), hx = n.x - ix, hy = n.y - iy; return Math.atan2(hx * (y - n.y) - hy * (x - n.x), hx * (x - n.x) + hy * (y - n.y)); };
    const [left, right] = [...ways].sort((p, q) => turn(p) - turn(q));
    return { left, right };
  },
  /** The first station you would reach by leaving `id` along `t`. */
  leadsTo(id: string, t: TrackSpec): StationSpec | undefined { return stationById.get(world.other(t, id)); },

  /** Lift the fog along a track. `u` is how far from `from` we have come, 0..1. */
  explore(t: TrackSpec, from: string, u: number) {
    const old = save.data.explored[t.id] ?? { a: 0, b: 0 }, end = from === t.a ? 'a' : 'b';
    if (u <= old[end]) return;
    save.patch({ explored: { ...save.data.explored, [t.id]: { ...old, [end]: Math.min(1, u) } } });
  },
};
