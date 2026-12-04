import { content, type PassengerSpec, type TalkNode } from './content';
import { save, type Line, type Person, type Seat } from './save';
import { lineDone, world } from './world';

export const SEATS = 4;
const byId = new Map(content.passengers.map((p) => [p.id, p]));
for (const p of content.passengers) {
  for (const id of [...p.boards, ...p.to]) if (!world.station(id)) throw new Error(`Passenger "${p.id}" mentions a station "${id}" that is not on the map`);
  for (const [k, n] of Object.entries(p.tree)) for (const c of n.choices ?? []) if (!p.tree[c.to]) throw new Error(`Passenger "${p.id}", "${k}": no reply called "${c.to}"`);
}
export const passenger = (id: string): PassengerSpec | undefined => byId.get(id);
/** Somewhere you can actually take them: its line is open. */
const reachable = (id: string) => { const l = content.lines.get(world.lineAt(id)); return !l?.opens || lineDone(l.opens); };
export const person = (id: string): Person => save.data.people[id] ?? { rides: 0, met: 0, last: 0, lastTo: '', talk: [], flags: [] };
const keep = (id: string, p: Partial<Person>) => save.patch({ people: { ...save.data.people, [id]: { ...person(id), ...p } } });

/** Let people off and on at a station. Returns who did what. */
export function callAt(station: string, rand = Math.random): { off: Seat[]; on: Seat[]; left: Record<string, string> } {
  const now = Date.now(), off = save.data.aboard.filter((s) => s.to === station), stay = save.data.aboard.filter((s) => s.to !== station && byId.has(s.id));
  const left: Record<string, string> = {};
  for (const s of off) {
    const p = person(s.id), gift = content.decor.find((d) => d.from === s.id && !save.data.gifts.includes(d.id));
    if (gift && s.punched && (p.rides > 0 || rand() < 0.4)) { left[s.id] = gift.id; save.patch({ gifts: [...save.data.gifts, gift.id] }); }       // sometimes at once, certainly by the second ride
    keep(s.id, { rides: p.rides + 1, last: now, lastTo: station }); }
  const first = !Object.keys(save.data.people).length && !save.data.aboard.length;
  const r = rand(), want = first ? 1 : r < 0.18 ? 0 : r < 0.58 ? 1 : r < 0.88 ? 2 : 3, on: Seat[] = [];
  const gone = new Set([...stay, ...off].map((s) => s.id));
  const free = (p: PassengerSpec) => !p.quest || (save.data.quests[p.quest]?.when.length ?? 0) > (content.quests.find((q) => q.id === p.quest)?.steps.length ?? 0);
  const room = content.quests.some((q) => !save.data.quests[q.id]) ? SEATS - 1 : SEATS;                                // keep a seat for a story that hasn't begun
  const waiting = content.passengers.filter((p) => free(p) && p.boards.includes(station) && !gone.has(p.id) && p.to.some((t) => t !== station && reachable(t)))
    .map((p) => ({ p, k: rand() - Math.min(0.5, (now - person(p.id).last) / 864e5) })).sort((a, b) => a.k - b.k);      // whoever has been away longest is likeliest
  for (const { p } of waiting.slice(0, Math.min(want, room - stay.length))) {
    const to = p.to.filter((t) => t !== station && reachable(t)); on.push({ id: p.id, from: station, to: to[Math.floor(rand() * to.length)], punched: false });
    if (!person(p.id).met) keep(p.id, { met: now });
  }
  save.patch({ aboard: [...stay, ...on] });
  return { off, on, left };
}

export function punch(id: string) { save.patch({ aboard: save.data.aboard.map((s) => (s.id === id ? { ...s, punched: true } : s)) }); }

/** Keep the tail of every conversation, so there is something to remember. */
export function remember(id: string, lines: Line[], flag?: string) {
  const p = person(id);
  keep(id, { talk: [...p.talk, ...lines].slice(-12), last: Date.now(), flags: flag && !p.flags.includes(flag) ? [...p.flags, flag] : p.flags });
}

/** Where a written conversation begins: differently if you have shared a ride before. */
export function opening(p: PassengerSpec): TalkNode {
  const me = person(p.id); if (!me.rides || !p.tree.again) return p.tree.start;
  const said = me.flags.map((f) => p.recall?.[f]).filter((t): t is string => !!t);
  return said.length ? { ...p.tree.again, say: said[me.rides % said.length] } : p.tree.again;
}

export function fill(text: string, seat: Seat, sky: string) {
  const name = (id: string) => world.station(id)?.name ?? 'somewhere';
  return text.replace(/\{(\w+)\}/g, (_, k: string) => ({ to: name(seat.to), from: name(seat.from), last: name(person(seat.id).lastTo || seat.from), sky } as Record<string, string>)[k] ?? '');
}
