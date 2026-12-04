// A patient bot plays Small Hours a few hundred times and reports how far it gets. Usage: node tools/balance.mjs [runs]
import fs from 'node:fs';
import { begin, buyWare, choose, depart, fettle, go, haul, isSignal, onward, play, priceOf, shunt, terms } from '../src/core/smallhours.ts';
const g = JSON.parse(fs.readFileSync(new URL('../content/market.json', import.meta.url))), N = +(process.argv[2] ?? 300);
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const best = (run, away, skill, r) => { const T = terms(g, run), hand = run.hand.filter((c) => !isSignal(g, c.id)); let b = { m: -1, u: [] }; const walk = (u, left) => { if (u.length) { const m = haul(g, run, u, run.hand.length - u.length, away).miles; if (m > b.m && (skill === 1 || r() < skill)) b = { m, u: u.map((x) => x.uid) }; } if (u.length < T.slots) left.forEach((c, i) => walk([...u, c], left.filter((_, j) => j !== i))); }; walk([], hand); return b; };
const results = [];
for (const [label, skill, away, charms, extra] of [['new player, careless', 0.02, { sightings: 1, stubs: 2, rides: 1 }, [], []], ['new player, careful', 1, { sightings: 1, stubs: 2, rides: 1 }, [], []], ['seasoned, two charms', 0.05, { sightings: 5, stubs: 4, rides: 9 }, ['coupling', 'whistle'], ['lantern']], ['seasoned, careful, three charms', 1, { sightings: 6, stubs: 4, rides: 9 }, ['coupling', 'whistle', 'timetable'], ['lantern', 'moth']]]) {
  const reach = Array(g.stops.length + 1).fill(0); let pay = 0, first = 0, met = 0, stops = 0; const n = skill === 1 ? Math.ceil(N / 3) : N;
  for (let i = 0; i < n; i++) {
    const r = rng(i * 7919 + 3), run = begin(g, extra, charms, r); first += best(run, away, 1, r).m;
    for (let guard = 0; !run.over && guard < 400; guard++) {
      if (run.offer) { const rank = (id) => (isSignal(g, id) ? 0.6 : (g.wagons.find((x) => x.id === id).rare ?? 0) + (id === 'coach' ? 1.2 : 0)) + (skill === 1 ? 0.5 : 0) * r(); choose(g, run, [...run.offer].sort((a, b) => rank(b) - rank(a))[0], r); continue; }
      if (run.route) { const want = run.steam >= 6 && run.route.includes('market') ? 'market' : run.steam >= 4 && run.route.includes('works') ? 'works' : run.route.includes('fog') && skill === 1 ? 'fog' : 'town'; go(g, run, run.route.includes(want) ? want : 'town', r); stops++; continue; }
      if (run.stall === 'works') { const c = run.deck.filter((d) => d.id === 'coach' || d.id === 'brake').sort((a, b) => (a.gilt ?? 0) - (b.gilt ?? 0))[0]; while (c && fettle(g, run, c.uid, 'gild', r)); onward(g, run, r); continue; }
      if (run.stall === 'market') { for (const w of [...run.wares].sort((a, b) => priceOf(g, b) - priceOf(g, a))) buyWare(g, run, w, r); onward(g, run, r); continue; }
      for (const c of run.hand.filter((c) => isSignal(g, c.id))) play(g, run, c.uid, r);
      let b = best(run, away, skill, r); const need = (terms(g, run).target - run.miles) / run.departures;
      if (run.shunts && b.m < need) { const keep = new Set(b.u.slice(0, 4)); shunt(g, run, run.hand.filter((c) => !keep.has(c.uid)).map((c) => c.uid), r); b = best(run, away, skill, r); }
      if (!b.u.length) b = best(run, away, 1, r); const res = depart(g, run, b.u, away, r); if (res?.met) met++;
    }
    reach[run.over === 'win' ? g.stops.length : run.stop]++; pay += run.earned;
  }
  results.push(`${label.padEnd(34)} first train ${(first / n).toFixed(0).padStart(3)} | ended after stops cleared 0..6: ${reach.map((x) => `${Math.round((x / n) * 100)}%`.padStart(4)).join(' ')} | glims ${(pay / n).toFixed(1)} | manifests met ${(met / n).toFixed(1)}`);
}
console.log(results.join('\n'));
