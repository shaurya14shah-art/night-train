/**
 * Small Hours, the card game in the baggage car. Pure rules and no drawing, so the bot in
 * tools/balance.mjs can play it. You are never asked for a stake: a run can end, but not cost.
 *
 * A run is six stops. At each you make up trains from your hand and send them off until the
 * miles are covered. Wagons score in order from the engine back; matching couplings between
 * neighbours build a clean run; signals are played rather than coupled. Between stops you pick
 * the way on: towns, works, a market, fog, or an express. Miles beyond a stop's target become
 * steam, which the works and market take in payment.
 */
export type Count = 'kinds' | 'position' | 'hand' | 'sightings' | 'stubs' | 'rides' | (string & {});
export type Coupler = 'hook' | 'chain' | 'buffer';
export const COUPLERS: Coupler[] = ['hook', 'chain', 'buffer'];
export interface Fx {
  add?: number; times?: number; per?: { what: Count; each: number }; echo?: 'ahead' | 'behind'; pays?: number;
  when?: { at: 'first' | 'last' | 'middle' | 'short'; add?: number; times?: number };
}
export interface Wagon { id: string; name: string; text: string; paint: string; top: string; rare?: number; fx: Fx }
export interface Signal { id: string; name: string; text: string; lamp: string; rare?: number; does: 'boost' | 'draw' | 'clear' | 'shunt'; value: number }
export interface Charm { id: string; name: string; text: string; price: number; icon: string; shunts?: number; hand?: number; ease?: number; head?: number; firstTwice?: boolean }
export interface Twist { id: string; name: string; text: string; slots?: number; hand?: number; shunts?: number; departures?: number; ease?: number; soft?: boolean; noEcho?: boolean; noSignals?: boolean }
export interface Manifest { id: string; text: string; has?: string[]; count?: number; without?: string; kinds?: number; clean?: number }
export interface Place { id: 'town' | 'works' | 'market' | 'fog' | 'express'; name: string; text: string }
export interface GameData {
  rules: { hand: number; slots: number; departures: number; shunts: number; link: number }; start: string[];
  stops: { miles: number; pay: number }[]; twists: Twist[]; bosses: Twist[]; wagons: Wagon[]; signals: Signal[]; charms: Charm[];
  manifests: Manifest[]; places: Place[]; works: { gild: number; recouple: number; scrap: number }; market: number[];
}
/** What the wider journey is worth at the table. */
export interface Away { sightings: number; stubs: number; rides: number }
export interface Card { uid: number; id: string; couple: [Coupler, Coupler]; gilt?: number }
export interface Run {
  stop: number; miles: number; deck: Card[]; draw: Card[]; hand: Card[]; gone: Card[]; departures: number; shunts: number;
  twist: string | null; place: Place['id']; manifest: string | null; met: boolean; steam: number; boost: number; clear: boolean;
  offer: string[] | null; route: Place['id'][] | null; stall: 'works' | 'market' | null; wares: string[];
  earned: number; charms: string[]; next: number; heat: number; over: 'bust' | 'win' | null;
}
export interface Step { link: number; add: number; times: number; total: number; pays: number }
type Rand = () => number;

const shuffle = <T>(a: T[], r: Rand) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const charmsOf = (g: GameData, run: Run) => run.charms.map((c) => g.charms.find((x) => x.id === c)).filter((c): c is Charm => !!c);
const twistOf = (g: GameData, run: Run) => g.twists.find((t) => t.id === run.twist) ?? g.bosses.find((t) => t.id === run.twist);
const sum = (n: (number | undefined)[]) => n.reduce<number>((a, b) => a + (b ?? 0), 0);
export const isSignal = (g: GameData, id: string) => g.signals.some((s) => s.id === id);
const card = (id: string, uid: number, r: Rand): Card => ({ uid, id, couple: [COUPLERS[Math.floor(r() * 3)], COUPLERS[Math.floor(r() * 3)]] });

/** The numbers in force at this stop, once charms, the road and the kind of stop have had their say. */
export function terms(g: GameData, run: Run) {
  const c = charmsOf(g, run), t = twistOf(g, run), r = g.rules, express = run.place === 'express';
  return {
    hand: r.hand + sum(c.map((x) => x.hand)) + (t?.hand ?? 0), slots: r.slots + (t?.slots ?? 0), shunts: Math.max(0, r.shunts + sum(c.map((x) => x.shunts)) + (t?.shunts ?? 0)),
    departures: r.departures + (t?.departures ?? 0) - (express ? 1 : 0),
    target: Math.round(g.stops[Math.min(run.stop, g.stops.length - 1)].miles * c.reduce((a, x) => a * (x.ease ?? 1), 1) * (t?.ease ?? 1) * (express ? 0.72 : 1) * (1 + 0.08 * run.heat)),
    head: sum(c.map((x) => x.head)), firstTwice: c.some((x) => x.firstTwice), soft: !!t?.soft, noEcho: !!t?.noEcho, noSignals: !!t?.noSignals,
    pay: g.stops[Math.min(run.stop, g.stops.length - 1)].pay * (run.place === 'fog' ? 1.5 : 1),
  };
}

/** Does this train meet the stop's manifest? */
export function meets(g: GameData, run: Run, train: Card[], clean: number) {
  const m = g.manifests.find((x) => x.id === run.manifest); if (!m) return false; const ids = train.map((c) => c.id);
  return (!m.has || m.has.some((h) => ids.includes(h))) && (!m.count || ids.length >= m.count) && (!m.without || !ids.includes(m.without)) && (!m.kinds || new Set(ids).size >= m.kinds) && (!m.clean || clean >= m.clean);
}

/** Send a train off: each coupling, then each wagon, has its say in order from the engine back. */
export function haul(g: GameData, run: Run, train: Card[], inHand: number, away: Away): { steps: Step[]; miles: number; pays: number; clean: number } {
  const T = terms(g, run), w = train.map((c) => g.wagons.find((x) => x.id === c.id)!), ids = train.map((c) => c.id), kinds = new Set(ids).size, steps: Step[] = [];
  const plain = (i: number): { add: number; times: number } => {
    const f = w[i].fx, n = w.length;
    const at = f.when && (f.when.at === 'first' ? i === 0 : f.when.at === 'last' ? i === n - 1 && n > 1 : f.when.at === 'middle' ? n % 2 === 1 && n > 1 && i === (n - 1) / 2 : n <= 3);
    const src = at ? f.when! : f, what = f.per?.what;
    const count = !what ? 0 : what === 'kinds' ? kinds : what === 'position' ? i + 1 : what === 'hand' ? inHand : what === 'sightings' || what === 'stubs' || what === 'rides' ? away[what as keyof Away] : ids.filter((t) => t === what).length;
    return { add: (src.add ?? 0) + count * (f.per?.each ?? 0) + 2 * (train[i].gilt ?? 0), times: src.times ?? 1 };
  };
  const op = (i: number): { add: number; times: number } => {
    const e = w[i].fx.echo; if (!e) return plain(i); if (T.noEcho) return { add: 0, times: 1 };
    const j = e === 'ahead' ? i - 1 : i + 1; if (!w[j]) return { add: 0, times: 1 };
    return w[j].fx.echo ? { add: 0, times: 1 } : plain(j);
  };
  let total = train.length ? T.head : 0, back: Coupler = 'hook', streak = 0, clean = 0;
  train.forEach((c, i) => {
    const match = run.clear || c.couple[0] === back; streak = match ? streak + 1 : 0; if (match) clean++; back = c.couple[1];
    const link = match ? g.rules.link * streak : 0; total += link;
    let { add, times } = op(i); if (i === 0 && T.firstTwice) add *= 2; if (T.soft) times = 1 + (times - 1) / 2;
    total = Math.round((total + add) * times); steps.push({ link, add, times, total, pays: w[i].fx.pays ?? 0 });
  });
  if (run.boost !== 1 && steps.length) { total = Math.round(total * run.boost); steps[steps.length - 1].total = total; }
  return { steps, miles: total, pays: sum(steps.map((s) => s.pays)), clean };
}

const drawOne = (run: Run, r: Rand) => { if (!run.draw.length) { if (!run.gone.length) return false; run.draw = shuffle(run.gone, r); run.gone = []; } run.hand.push(run.draw.pop()!); return true; };
const fillHand = (g: GameData, run: Run, r: Rand) => { const want = terms(g, run).hand; while (run.hand.length < want && drawOne(run, r)); };
const pickOne = <T>(a: T[], r: Rand) => a[Math.floor(r() * a.length)];
const arriveAt = (g: GameData, run: Run, r: Rand) => {
  const last = run.stop === g.stops.length - 1;
  run.miles = 0; run.boost = 1; run.clear = false; run.met = false; run.stall = null; run.wares = [];
  run.twist = last ? pickOne(g.bosses, r).id : run.place === 'fog' || (run.stop >= 2 && r() < 0.3) ? pickOne(g.twists, r).id : null;
  run.manifest = pickOne(g.manifests, r).id;
  const T = terms(g, run); run.departures = T.departures; run.shunts = T.shunts; run.draw = shuffle([...run.deck], r); run.hand = []; run.gone = []; fillHand(g, run, r);
};
export function begin(g: GameData, extra: string[], charms: string[], r: Rand = Math.random, heat = 0): Run {
  const ids = [...g.start, ...extra], run: Run = {
    stop: 0, miles: 0, deck: ids.map((id, uid) => card(id, uid, r)), draw: [], hand: [], gone: [], departures: 0, shunts: 0, twist: null, place: 'town', manifest: null, met: false,
    steam: 0, boost: 1, clear: false, offer: null, route: null, stall: null, wares: [], earned: 0, charms: charms.slice(0, 3), next: ids.length, heat: Math.min(10, heat), over: null,
  };
  arriveAt(g, run, r); return run;
}
/** Older saves had no couplings: give their wagons some, rather than throw the game away. */
export function mend(run: Run, r: Rand = Math.random): Run {
  const fix = (c: Card) => (c.couple ? c : card(c.id, c.uid, r));
  for (const k of ['deck', 'draw', 'hand', 'gone'] as const) run[k] = run[k].map(fix);
  return Object.assign({ place: 'town', manifest: null, met: false, steam: 0, boost: 1, clear: false, route: null, stall: null, wares: [] }, run);
}
const take = (run: Run, uids: number[]) => { const c = uids.map((u) => run.hand.find((h) => h.uid === u)).filter((x): x is Card => !!x); run.hand = run.hand.filter((h) => !c.includes(h)); run.gone.push(...c); return c; };
const busy = (run: Run) => !!(run.offer || run.route || run.stall || run.over);

export function shunt(g: GameData, run: Run, uids: number[], r: Rand = Math.random) { if (!run.shunts || !uids.length || busy(run)) return; run.shunts--; take(run, uids); fillHand(g, run, r); }

/** Play a signal from the hand. */
export function play(g: GameData, run: Run, uid: number, r: Rand = Math.random): Signal | null {
  const c = run.hand.find((h) => h.uid === uid), s = c && g.signals.find((x) => x.id === c.id); if (!s || busy(run) || terms(g, run).noSignals) return null;
  take(run, [uid]);
  if (s.does === 'boost') run.boost *= s.value; else if (s.does === 'clear') run.clear = true; else if (s.does === 'shunt') run.shunts += s.value; else for (let i = 0; i < s.value && drawOne(run, r); i++);       // exactly that many more, over the usual hand
  return s;
}

/** Returns coins earned by this departure: strongboxes, plus the stop's pay if it got you there. */
export function depart(g: GameData, run: Run, uids: number[], away: Away, r: Rand = Math.random): { steps: Step[]; miles: number; coins: number; cleared: boolean; met: boolean; steam: number } | null {
  if (busy(run) || !run.departures || !uids.length || uids.length > terms(g, run).slots) return null;
  const train = uids.map((u) => run.hand.find((h) => h.uid === u)); if (train.some((t) => !t || isSignal(g, t.id))) return null;
  const h = haul(g, run, train as Card[], run.hand.length - uids.length, away), metNow = !run.met && meets(g, run, train as Card[], h.clean);
  if (metNow) run.met = true; take(run, uids); run.departures--; run.miles += h.miles; run.boost = 1; run.clear = false;
  const T = terms(g, run), cleared = run.miles >= T.target; let coins = h.pays, steam = 0;
  if (cleared) {
    steam = Math.floor((run.miles - T.target) / 5) + (run.met ? 3 : 0); run.steam += steam;
    coins += Math.round(T.pay * (run.met ? 1.5 : 1)) + Math.floor(run.heat / 2) + run.departures;                // a coin for every train you didn't need
    if (run.stop === g.stops.length - 1) run.over = 'win';
    else { const rare = run.place === 'fog' ? 1 : 0; run.offer = offerOf(g, run, 3, rare, r); }
  } else if (!run.departures) run.over = 'bust'; else fillHand(g, run, r);
  run.earned += coins;
  return { steps: h.steps, miles: h.miles, coins, cleared, met: metNow, steam };
}
const offerOf = (g: GameData, run: Run, n: number, lift: number, r: Rand) => {
  const pool = [...g.wagons, ...g.signals].filter((w) => w.rare !== 3 || run.stop >= 3 || lift), odds = (w: { rare?: number }) => [1, 1.3 + lift, 0.9 + lift, 0.35 + lift * 0.3][w.rare ?? 0] * (isSignal(g, (w as { id: string }).id) ? 0.7 : 1), out: string[] = [];
  while (out.length < n) { const left = pool.filter((w) => !out.includes(w.id) && (!lift || (w.rare ?? 0) > 0)); let x = r() * left.reduce((a, w) => a + odds(w), 0); out.push((left.find((w) => (x -= odds(w)) <= 0) ?? left[0]).id); }
  return out;
};
/** Take one of the cards on offer, or none. Then the way on is chosen. */
export function choose(g: GameData, run: Run, id: string | null, r: Rand = Math.random) {
  if (!run.offer || (id && !run.offer.includes(id))) return; if (id) run.deck.push(card(id, run.next++, r)); run.offer = null;
  const others = shuffle(g.places.filter((p) => p.id !== 'town').map((p) => p.id), r); run.route = ['town', ...others.slice(0, run.stop >= 3 ? 2 : 1 + Math.floor(r() * 2))];
}
/** Head for the next stop. The works and the market are passed on the way, then it is a stop like any other. */
export function go(g: GameData, run: Run, place: Place['id'], r: Rand = Math.random) {
  if (!run.route?.includes(place)) return; run.route = null; run.place = place; run.stop++;
  if (place === 'works' || place === 'market') { run.stall = place; run.wares = place === 'market' ? offerOf(g, run, 3, 1, r) : []; return; }
  arriveAt(g, run, r);
}
export const priceOf = (g: GameData, id: string) => g.market[[...g.wagons, ...g.signals].find((w) => w.id === id)?.rare ?? 0];
/** At the works: gild a wagon (+2 for good), recouple it (new couplings at random), or scrap it. */
export function fettle(g: GameData, run: Run, uid: number, what: 'gild' | 'recouple' | 'scrap', r: Rand = Math.random) {
  const c = run.deck.find((d) => d.uid === uid), cost = g.works[what]; if (run.stall !== 'works' || !c || run.steam < cost || (what === 'scrap' && run.deck.length <= 8) || (what === 'gild' && isSignal(g, c.id))) return false;
  run.steam -= cost; if (what === 'gild') c.gilt = (c.gilt ?? 0) + 1; else if (what === 'recouple') c.couple = card(c.id, c.uid, r).couple; else run.deck = run.deck.filter((d) => d !== c); return true;
}
export function buyWare(g: GameData, run: Run, id: string, r: Rand = Math.random) {
  const cost = priceOf(g, id); if (run.stall !== 'market' || !run.wares.includes(id) || run.steam < cost) return false;
  run.steam -= cost; run.wares = run.wares.filter((w) => w !== id); run.deck.push(card(id, run.next++, r)); return true;
}
export function onward(g: GameData, run: Run, r: Rand = Math.random) { if (!run.stall) return; arriveAt(g, run, r); }
