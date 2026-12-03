import { PRINT } from '../art/decor';
import { content, type Surface } from './content';
import { save } from './save';

export interface Thing { id: string; name: string; text: string; on: Surface[]; does?: string }
/** Everything that could stand in the cabin: gifts, Moth's furniture, and a framed print of each sighting in the journal. */
export function things(): Thing[] {
  const have = content.decor.filter((d) => save.data.gifts.includes(d.id) || save.data.owned.includes(d.id));
  const prints = content.sightings.filter((s) => save.data.journal[s.id]).map((s) => ({ id: PRINT + s.id, name: s.name, text: s.note, on: ['wall'] as Surface[] }));
  return [...have, ...prints];
}
/** Something new since you last looked in. */
export const unseen = () => things().length > save.data.looked;

/** The compartment's geometry, in its own pixels. */
export const ROOM = { w: 344, h: 288, hole: { x: 132, y: 66, w: 106, h: 60 }, floor: 232, tray: 252 };
export const PLANKS: { on: 'shelf' | 'ledge'; x0: number; x1: number; y: number }[] = [
  { on: 'shelf', x0: 12, x1: 114, y: 70 }, { on: 'shelf', x0: 12, x1: 114, y: 126 }, { on: 'shelf', x0: 256, x1: 334, y: 70 }, { on: 'ledge', x0: 122, x1: 248, y: 132 },
];
const WALL = { x0: 8, x1: 336, y0: 12, y1: 188 }, FLOOR = { x0: 122, x1: 338 }, clampTo = (v: number, a: number, b: number) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)));

/** Where a thing let go at (x, bottom) comes to rest, or null if it can't stay there. Planks win over wall, wall over floor. */
export function settleAt(t: Thing, w: number, h: number, x: number, bottom: number): { x: number; y: number; on: Surface } | null {
  const near = PLANKS.filter((p) => t.on.includes(p.on) && x > p.x0 - 8 && x < p.x1 + 8 && Math.abs(bottom - p.y) < 24).sort((a, b) => Math.abs(bottom - a.y) - Math.abs(bottom - b.y))[0];
  if (near) return { x: Math.round(clampTo(x, near.x0 + w / 2, near.x1 - w / 2)), y: near.y, on: near.on };
  if (t.on.includes('wall') && bottom < WALL.y1 + 12) {
    const cx = Math.round(clampTo(x, WALL.x0 + w / 2, WALL.x1 - w / 2)), b = Math.round(clampTo(bottom, WALL.y0 + h, WALL.y1)), H = ROOM.hole;
    const glass = cx + w / 2 > H.x - 6 && cx - w / 2 < H.x + H.w + 6 && b > H.y - 6 && b - h < H.y + H.h + 8, bunk = cx - w / 2 < 118 && b > 158;
    return glass || bunk ? null : { x: cx, y: b, on: 'wall' };
  }
  if (t.on.includes('floor') && bottom > 170 && bottom < ROOM.tray && x > FLOOR.x0 - 10) return { x: Math.round(clampTo(x, FLOOR.x0 + w / 2, FLOOR.x1 - w / 2)), y: h < 20 ? ROOM.floor + 6 : ROOM.floor, on: 'floor' };
  return null;
}
export const put = (id: string, at: { x: number; y: number; on: Surface } | null) => { const d = { ...save.data.decor }; delete d[id]; if (at) d[id] = at; save.patch({ decor: d }); };

/** For the keyboard, and for anyone in a hurry: the first free spot that suits it. */
export function firstFree(t: Thing, w: number, h: number, size: (id: string) => { w: number; h: number }) {
  const taken = Object.entries(save.data.decor).map(([id, p]) => ({ ...p, ...size(id) })), clash = (x: number, y: number) => taken.some((o) => Math.abs(o.x - x) < (o.w + w) / 2 && y > o.y - o.h && y - h < o.y);
  let any: ReturnType<typeof settleAt> = null;
  for (const bottom of [70, 126, 132, 60, 124, 186, 232]) for (let x = 14; x < 340; x += 6) { const s = settleAt(t, w, h, x, bottom); if (!s) continue; any ??= s; if (!clash(s.x, s.y)) return s; }
  return any;
}
