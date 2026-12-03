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
  await p.goto(`http://localhost:5420/?hour=${hour}&weather=${weather}`);
  await p.waitForSelector('#app.ready', { timeout: 20000 }).catch(() => console.log(s, 'not ready'));
  // 'stopped' is a station index to stand at, or 'album' to open the book; otherwise we are somewhere out on the line.
  if (!stopped) await p.evaluate((o) => { const { train: t, ride: r } = window.nt; r.running = true; r.dwell = null; r.metres = 2000; t.speed = 19; t.odo = +o; }, odo);
  else if (stopped === 'album') await p.evaluate(() => { const { save, ride } = window.nt, n = Date.now(); save.patch({ unstamped: null, stubs: Object.fromEntries(ride.stations.slice(0, 3).map((s, i) => [s.id, { first: n - i * 4e6, last: n, count: i + 1 }])) }); document.querySelector('[aria-label="Stub album"]').click(); });
  else await p.evaluate((i) => { const { ride: r, train: t } = window.nt; r.at = i - 1; r.dir = 1; r.metres = 0; r.metres = r.legMetres - 12; r.running = true; t.speed = 2; }, +stopped);
  await p.waitForTimeout(stopped && stopped !== 'album' ? 14000 : 5000);
  const fps = await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 1000 ? requestAnimationFrame(f) : r(n); }; f(); }));
  await p.screenshot({ path: `shots/${hour}-${weather}-${w}-${odo}${stopped ? '-' + stopped : ''}.png` });
  console.log(s, 'fps', fps, await p.evaluate(() => [window.nt.train.kmh.toFixed(0), window.nt.glass.count]));
  await p.close();
}
await b.close();
