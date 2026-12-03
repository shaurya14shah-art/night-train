/**
 * Small Hours, the card game in the baggage car. Pure rules and no drawing, so the bot in
 * tools/balance.mjs can play it. You are never asked for a stake: a run can end, but not cost.
 */
export type Count = 'kinds' | 'position' | 'hand' | 'sightings' | 'stubs' | 'rides' | (string & {});
export interface Fx {
  add?: number; times?: number; per?: { what: Count; each: number }; echo?: 'ahead' | 'behind'; pays?: number;
  when?: { at: 'first' | 'last' | 'middle' | 'short'; add?: number; times?: number };
}
export interface Wagon { id: string; name: string; text: string; paint: string; top: string; rare?: number; fx: Fx }
export interface Charm { id: string; name: string; text: string; price: number; icon: string; shunts?: number; hand?: number; ease?: number; head?: number; firstTwice?: boolean }
export interface Twist { id: string; name: string; text: string; slots?: number; hand?: number; shunts?: number; departures?: number; ease?: number; soft?: boolean }
export interface GameData {
  rules: { hand: number; slots: number; departures: number; shunts: number }; start: string[];
  stops: { miles: number; pay: number; twist?: boolean }[]; twists: Twist[]; wagons: Wagon[]; charms: Charm[];
}
/** What the wider journey is worth at the table. */
export interface Away { sightings: number; stubs: number; rides: number }
export interface Card { uid: number; id: string }
export interface Run {
  stop: number; miles: number; deck: Card[]; draw: Card[]; hand: Card[]; gone: Card[]; departures: number; shunts: number;
  twist: string | null; offer: string[] | null; earned: number; charms: string[]; next: number; heat: number; over: 'bust' | 'win' | null;
}
export interface Step { add: number; times: number; total: number; pays: number }
type Rand = () => number;

const shuffle = <T>(a: T[], r: Rand) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const charmsOf = (g: GameData, run: Run) => run.charms.map((c) => g.charms.find((x) => x.id === c)).filter((c): c is Charm => !!c);
const twistOf = (g: GameData, run: Run) => g.twists.find((t) => t.id === run.twist);
const sum = (n: (number | undefined)[]) => n.reduce<number>((a, b) => a + (b ?? 0), 0);

/** The numbers in force at this stop, once charms and the road have had their say. */
export function terms(g: GameData, run: Run) {
  const c = charmsOf(g, run), t = twistOf(g, run), r = g.rules;
  return {
    hand: r.hand + sum(c.map((x) => x.hand)) + (t?.hand ?? 0), slots: r.slots + (t?.slots ?? 0), shunts: Math.max(0, r.shunts + sum(c.map((x) => x.shunts)) + (t?.shunts ?? 0)),
    departures: r.departures + (t?.departures ?? 0), target: Math.round((g.stops[Math.min(run.stop, g.stops.length - 1)].miles) * c.reduce((a, x) => a * (x.ease ?? 1), 1) * (t?.ease ?? 1) * (1 + 0.08 * run.heat)),
    head: sum(c.map((x) => x.head)), firstTwice: c.some((x) => x.firstTwice), soft: !!t?.soft,
  };
}

/** Send a train off: each wagon has its say in order, from the engine back. */
export function haul(g: GameData, run: Run, train: string[], inHand: number, away: Away): { steps: Step[]; miles: number; pays: number } {
  const T = terms(g, run), w = train.map((id) => g.wagons.find((x) => x.id === id)!), kinds = new Set(train).size, steps: Step[] = [];
  const plain = (i: number): { add: number; times: number } => {
    const f = w[i].fx, n = w.length;
    const at = f.when && (f.when.at === 'first' ? i === 0 : f.when.at === 'last' ? i === n - 1 && n > 1 : f.when.at === 'middle' ? n % 2 === 1 && n > 1 && i === (n - 1) / 2 : n <= 3);
    const src = at ? f.when! : f, what = f.per?.what;
    const count = !what ? 0 : what === 'kinds' ? kinds : what === 'position' ? i + 1 : what === 'hand' ? inHand : what === 'sightings' || what === 'stubs' || what === 'rides' ? away[what as keyof Away] : train.filter((t) => t === what).length;
    return { add: (src.add ?? 0) + count * (f.per?.each ?? 0), times: src.times ?? 1 };
  };
  const op = (i: number): { add: number; times: number } => {
    const e = w[i].fx.echo; if (!e) return plain(i);
    const j = e === 'ahead' ? i - 1 : i + 1; if (!w[j]) return { add: 0, times: 1 };
    return w[j].fx.echo ? { add: 0, times: 1 } : plain(j);
  };
  let total = train.length ? T.head : 0;
  w.forEach((x, i) => {
    let { add, times } = op(i); if (i === 0 && T.firstTwice) add *= 2; if (T.soft) times = 1 + (times - 1) / 2;
    total = Math.round((total + add) * times); steps.push({ add, times, total, pays: x.fx.pays ?? 0 });
  });
  return { steps, miles: total, pays: sum(steps.map((s) => s.pays)) };
}

const fillHand = (g: GameData, run: Run, r: Rand) => { const want = terms(g, run).hand; while (run.hand.length < want) { if (!run.draw.length) { if (!run.gone.length) break; run.draw = shuffle(run.gone, r); run.gone = []; } run.hand.push(run.draw.pop()!); } };
const arriveAt = (g: GameData, run: Run, r: Rand) => {
  run.miles = 0; run.twist = g.stops[run.stop].twist ? g.twists[Math.floor(r() * g.twists.length)].id : null;
  const T = terms(g, run); run.departures = T.departures; run.shunts = T.shunts; run.draw = shuffle([...run.deck], r); run.hand = []; run.gone = []; fillHand(g, run, r);
};
export function begin(g: GameData, extra: string[], charms: string[], r: Rand = Math.random, heat = 0): Run {
  const ids = [...g.start, ...extra], run: Run = { stop: 0, miles: 0, deck: ids.map((id, uid) => ({ uid, id })), draw: [], hand: [], gone: [], departures: 0, shunts: 0, twist: null, offer: null, earned: 0, charms: charms.slice(0, 3), next: ids.length, heat: Math.min(10, heat), over: null };
  arriveAt(g, run, r); return run;
}
const take = (run: Run, uids: number[]) => { const c = uids.map((u) => run.hand.find((h) => h.uid === u)).filter((x): x is Card => !!x); run.hand = run.hand.filter((h) => !c.includes(h)); run.gone.push(...c); return c; };

export function shunt(g: GameData, run: Run, uids: number[], r: Rand = Math.random) { if (!run.shunts || !uids.length || run.offer || run.over) return; run.shunts--; take(run, uids); fillHand(g, run, r); }
/** Returns coins earned by this departure: strongboxes, plus the stop's pay if it got you there. */
export function depart(g: GameData, run: Run, uids: number[], away: Away, r: Rand = Math.random): { steps: Step[]; miles: number; coins: number; cleared: boolean } | null {
  if (run.offer || run.over || !run.departures || !uids.length || uids.length > terms(g, run).slots) return null;
  const train = uids.map((u) => run.hand.find((h) => h.uid === u)?.id); if (train.some((t) => !t)) return null;
  const h = haul(g, run, train as string[], run.hand.length - uids.length, away); take(run, uids); run.departures--; run.miles += h.miles;
  const cleared = run.miles >= terms(g, run).target; let coins = h.pays;
  if (cleared) {
    coins += g.stops[run.stop].pay + Math.floor(run.heat / 2) + run.departures;                             // a coin for every train you didn't need
    if (run.stop === g.stops.length - 1) run.over = 'win';
    else { const pool = g.wagons.filter((w) => w.rare !== 3 || run.stop >= 3), odds = (w: Wagon) => [1, 1.3, 0.9, 0.35][w.rare ?? 0], offer: string[] = []; while (offer.length < 3) { const left = pool.filter((w) => !offer.includes(w.id)); let x = r() * left.reduce((a, w) => a + odds(w), 0); offer.push((left.find((w) => (x -= odds(w)) <= 0) ?? left[0]).id); } run.offer = offer; }
  } else if (!run.departures) run.over = 'bust'; else fillHand(g, run, r);
  run.earned += coins;
  return { steps: h.steps, miles: h.miles, coins, cleared };
}
/** Take one of the wagons on offer, or none, and roll on to the next stop. */
export function choose(g: GameData, run: Run, id: string | null, r: Rand = Math.random) {
  if (!run.offer || (id && !run.offer.includes(id))) return; if (id) run.deck.push({ uid: run.next++, id }); run.offer = null; run.stop++; arriveAt(g, run, r);
}
