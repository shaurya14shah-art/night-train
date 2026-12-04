// Contact sheet of hours and weathers, rendered headless. Needs `npm run dev` running.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright');
const find = (d) => fs.existsSync(d) ? fs.readdirSync(d, { recursive: true }).map(String).find((f) => /chrome-headless-shell$/.test(f)) : null;
const dir = fs.readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell')).sort().pop();
const exe = path.join(cache, dir, find(path.join(cache, dir)));
const all = process.argv.slice(2).length ? process.argv.slice(2) : ['22,clear', '20.4,rain', '18.4,clear', '5.6,fog', '23,snow', '12,fog'];
fs.mkdirSync('shots', { recursive: true });
const b = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const s of all) {
  const [hour, weather, w = 1440, h = 900, odo = 1200, stopped] = s.split(',');
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(s, m.type(), m.text().slice(0, 1500)));
  p.on('pageerror', (e) => console.log(s, 'PAGEERROR', e.message));
  await p.goto(`http://localhost:5420/?hour=${hour}&weather=${weather}${stopped?.startsWith('see:') ? '&sight=' + stopped.slice(4) : ''}${stopped === 'map' && odo === 'x' ? '&fog=off' : ''}`);
  await p.waitForSelector('#app.ready', { timeout: 20000 }).catch(() => console.log(s, 'not ready'));
  // 'stopped' is a station id to stand at, 'album', 'map', 'fork' or 'forkpicked'; otherwise we are somewhere out on the line.
  if (!stopped) await p.evaluate((o) => { const { train: t, ride: r } = window.nt; r.running = true; r.dwell = null; r.metres = 1200; t.speed = 19; t.odo = +o; }, odo);
  else if (stopped === 'album') await p.evaluate(() => { const { save } = window.nt, n = Date.now(); save.patch({ unstamped: null, stubs: Object.fromEntries(['mossgate', 'saint-alder', 'resin-mill'].map((s, i) => [s, { first: n - i * 4e6, last: n, count: i + 1 }])) }); document.querySelector('[aria-label="Stub album"]').click(); });
  else if (stopped.startsWith('coast')) { await p.evaluate((id) => { const { save, ride: r, train: t, world } = window.nt, n = Date.now(), st = { first: n, last: n, count: 1 }; save.patch({ unstamped: null, stubs: { mossgate: st, 'saint-alder': st, 'resin-mill': st, highlonely: st } }); document.querySelector('.stub.live')?.remove(); const tr = world.exits(id, null).find((x) => x.line === 'salt-coast'); r.track = tr; r.from = world.other(tr, id); r.metres = r.length - 12; r.running = true; t.speed = 2; }, stopped.slice(6)); await p.waitForTimeout(16000); await p.screenshot({ path: `shots/${stopped}.png` }); console.log(s, await p.evaluate(() => window.nt.line.id)); await p.close(); continue; }
  else if (stopped.startsWith('see:')) { await p.evaluate(() => { const { train: t, ride: r, save } = window.nt; document.querySelector('.stub.live')?.remove(); r.running = true; r.dwell = null; r.metres = 1200; t.speed = 19; t.odo = 2300; }); await p.waitForFunction(() => window.nt.land.passing, null, { timeout: 9000 }); await p.waitForTimeout({ 'see:shooting-star': 900, 'see:ghost-train': 6500, 'see:fireflies': 2600, 'see:lone-house': 4300, 'see:stag': 4600 }[stopped] ?? 6000); await p.screenshot({ path: `shots/${stopped.slice(4)}.png` }); console.log(s, 'shot'); await p.close(); continue; }
  else if (stopped === 'journal') await p.evaluate(() => { const { save } = window.nt, n = Date.now(); save.patch({ unstamped: null, journal: { 'shooting-star': { first: n, last: n, count: 3, where: 'between Mossgate and Saint Alder', weather: 'clear' }, stag: { first: n, last: n, count: 1, where: 'coming into Resin Mill', weather: 'fog' } } }); document.querySelector('[aria-label="Field journal"]').click(); })
  else if (stopped === 'map') await p.evaluate(() => { const { save, ride: r, world } = window.nt, n = Date.now(), s = { first: n, last: n, count: 1 }, f = { a: 1, b: 0 }; save.patch({ unstamped: null, stubs: { mossgate: s, 'saint-alder': s, 'resin-mill': s }, explored: { 'fern-mile': f, 'heron-road': f, 'mill-road': f, 'ridge-loop': { a: 0.6, b: 0 } } }); r.track = world.track('ridge-loop'); r.from = 'resin-mill'; r.metres = r.length * 0.6; document.querySelector('[aria-label="Map drawer"]').click(); });
  else if (stopped.startsWith('fork')) await p.evaluate((pick) => { const { ride: r, train: t, world, save } = window.nt, n = Date.now(); save.patch({ unstamped: null, stubs: { ...save.data.stubs, 'resin-mill': { first: n, last: n, count: 1 } } }); document.querySelector('.stub.live')?.remove(); r.track = world.track('heron-road'); r.from = 'saint-alder'; r.running = true; r.metres = r.length - (pick === 'near' ? 14 : 125); t.speed = pick === 'near' ? 2.5 : 6; if (pick === true) setTimeout(() => r.choose('right'), 11000); }, stopped === 'forknear' ? 'near' : stopped === 'forkpicked');
  else await p.evaluate((id) => { const { ride: r, train: t, world } = window.nt; r.track = world.exits(id, null)[0]; r.from = world.other(r.track, id); r.metres = r.length - 12; r.running = true; t.speed = 2; }, stopped);
  await p.waitForTimeout(stopped && !['album', 'map', 'forknear', 'journal'].includes(stopped) ? 14000 : 3500);
  const fps = await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 1000 ? requestAnimationFrame(f) : r(n); }; f(); }));
  await p.screenshot({ path: `shots/${hour}-${weather}-${w}-${odo}${stopped ? '-' + stopped : ''}.png` });
  console.log(s, 'fps', fps, await p.evaluate(() => [window.nt.train.kmh.toFixed(0), window.nt.glass.count]));
  await p.close();
}
await b.close();
