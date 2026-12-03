import { content, type PassengerSpec, type QuestSpec, type QuestStage } from './content';
import { SEATS, passenger, person } from './passengers';
import { save, type Seat } from './save';
import { world } from './world';

/** ?quest=right-bench lets that quest begin at once, at the first station that suits it. */
const pinned = new URLSearchParams(location.search).get('quest');
for (const q of content.quests) {
  const p = passenger(q.passenger); if (!p) throw new Error(`Quest "${q.id}" wants a passenger "${q.passenger}" who isn't in passengers.json`);
  for (const s of [q.begin, ...q.steps]) if (!p.tree[s.node]) throw new Error(`Quest "${q.id}": ${p.name} has no lines called "${s.node}"`);
  for (const at of [...q.boards, ...q.steps.map((s) => s.at)]) if (!world.station(at)) throw new Error(`Quest "${q.id}" mentions a station "${at}" that is not on the map`);
}

const record = (q: QuestSpec) => save.data.quests[q.id];
const keep = (q: QuestSpec, r: { when: number[]; heard: number }) => save.patch({ quests: { ...save.data.quests, [q.id]: r } });
/** Steps reached so far. */
export const reached = (q: QuestSpec) => (record(q)?.when.length ?? 0) - 1;
export const finished = (q: QuestSpec) => reached(q) >= q.steps.length;
export const begun = () => content.quests.filter((q) => record(q));
export const stages = (q: QuestSpec): QuestStage[] => [q.begin, ...q.steps].slice(0, reached(q) + 1);

/** The errand somebody in a compartment is on, if any. It stays theirs until they get down. */
export function errand(p: PassengerSpec, seat: Seat): { quest: QuestSpec; stage: QuestStage; news: boolean } | null {
  const quest = content.quests.find((q) => q.passenger === p.id); if (!quest || seat.to !== '' || !record(quest)) return null;
  return { quest, stage: stages(quest)[reached(quest)], news: record(quest).heard < reached(quest) };
}
export function hear(q: QuestSpec) { keep(q, { ...record(q), heard: reached(q) }); }

export interface QuestNews { quest: QuestSpec; kind: 'met' | 'found' | 'astray'; slip: string }
/** The train has stopped somewhere: does that mean anything to anyone? */
export function questsAt(station: string, now = Date.now()): QuestNews[] {
  const out: QuestNews[] = [];
  for (const q of content.quests) {
    const r = record(q), aboard = save.data.aboard.some((s) => s.id === q.passenger && s.to === '');
    if (!r) {
      const ready = Object.keys(save.data.stubs).length >= q.stubs || pinned === q.id;
      if (!ready || !q.boards.includes(station) || save.data.aboard.length >= SEATS) continue;
      save.patch({ aboard: [...save.data.aboard, { id: q.passenger, from: station, to: '', punched: false }] });
      if (!person(q.passenger).met) save.patch({ people: { ...save.data.people, [q.passenger]: { ...person(q.passenger), met: now } } });
      keep(q, { when: [now], heard: -1 }); out.push({ quest: q, kind: 'met', slip: '' });
    } else if (aboard && !finished(q)) {
      const next = q.steps[reached(q)];
      if (next.at === station) {
        keep(q, { ...r, when: [...r.when, now] });
        if (finished(q) && !save.data.gifts.includes(q.gift)) save.patch({ gifts: [...save.data.gifts, q.gift] });
        out.push({ quest: q, kind: 'found', slip: next.slip });
      } else out.push({ quest: q, kind: 'astray', slip: q.astray[Math.floor(Math.random() * q.astray.length)].replace('{here}', world.place(station).name).replace('{gone}', q.gone[reached(q)]) });
    }
  }
  return out;
}
/** Whoever has found what they were after stays until the train is ready to go, then gets down. */
export function settle(now = Date.now()): Seat[] {
  const done = save.data.aboard.filter((s) => s.to === '' && content.quests.some((q) => q.passenger === s.id && finished(q)));
  if (!done.length) return [];
  const people = { ...save.data.people };
  for (const s of done) { const q = content.quests.find((x) => x.passenger === s.id)!; people[s.id] = { ...person(s.id), rides: person(s.id).rides + 1, last: now, lastTo: q.steps[q.steps.length - 1].at }; }
  save.patch({ aboard: save.data.aboard.filter((s) => !done.includes(s)), people });
  return done;
}
