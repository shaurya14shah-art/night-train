// Behaviour check for the window view. Needs `npm run dev` running.
import { chromium } from 'playwright-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright');
const dir = path.join(cache, fs.readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell')).sort().pop());
const exe = path.join(dir, fs.readdirSync(dir, { recursive: true }).map(String).find((f) => /chrome-headless-shell$/.test(f)));
const b = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const errs = []; p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); p.on('pageerror', (e) => errs.push(e.message));
let fails = 0; const ok = (n, v, x = '') => { if (!v) fails++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
await p.addInitScript(() => {
  window.__clacks = []; const o = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (t, ...r) { if (this.buffer && Math.abs(this.buffer.duration - 0.775) < 0.03) window.__clacks.push({ t, v: window.nt.train.speed }); return o.call(this, t, ...r); };
});
await p.goto('http://localhost:5420/?hour=21&weather=rain'); await p.waitForSelector('#app.ready');
const box = (l) => p.getByLabel(l).boundingBox();
const mid = (r) => [r.x + r.width / 2, r.y + r.height / 2];
const odo = () => p.evaluate(() => nt.train.odo);
await p.waitForTimeout(800); ok('stands still until the cord is pulled', (await odo()) === 0);
ok('silent before a gesture', !(await p.evaluate(() => nt.sound.awake)));

const dirOf = () => p.evaluate(async () => { // mean direction of rolling drops over a second
  const g = nt.glass.beads, s = new Map(g.filter((b) => b.run > 0).map((b) => [b, [b.x, b.y]])); await new Promise((r) => setTimeout(r, 700));
  let dx = 0, dy = 0; for (const [b, [x, y]] of s) if (b.r > 0.55) { dx += b.x - x; dy += b.y - y; } return (Math.atan2(-dx, dy) * 180) / Math.PI;
});
const rest = await dirOf();
const c = mid(await box('Whistle cord')); await p.mouse.move(...c); await p.mouse.down(); await p.waitForTimeout(250); await p.mouse.up();
await p.waitForTimeout(4000);
const kmh = await p.evaluate(() => nt.train.kmh); ok('pulling the cord departs, gently', kmh > 5 && kmh < 16, kmh.toFixed(1) + ' km/h after 4s');
ok('paper tag is gone', await p.evaluate(() => document.querySelector('.tag').style.opacity === '0'));
ok('audio clock running', await p.evaluate(() => Howler.ctx.state === 'running'));
for (const v of [10, 20]) {
  await p.evaluate((v) => { nt.train.line.cruise.min = nt.train.line.cruise.max = v * 3.6; nt.train.speed = v; nt.ride.metres = 1500; }, v); await p.waitForTimeout(300);
  await p.evaluate(() => (window.__clacks.length = 0)); await p.waitForTimeout(6000);
  const n = await p.evaluate(() => window.__clacks.length), want = (6 * v / 18.3) * 4;
  ok(`clacks match ${v} m/s`, Math.abs(n - want) <= 3, `${n} heard, ${want.toFixed(1)} expected`);
}
const fast = await dirOf(); ok('streaks lean aft with speed', Math.abs(rest) < 12 && fast > 35, `${rest.toFixed(0)}° at rest, ${fast.toFixed(0)}° at 72 km/h`);

const dial = p.getByLabel('Volume'), r = await box('Volume'), [x, y] = mid(r);
await p.mouse.move(x, y - 40); await p.mouse.down(); ok('dial top is half', Math.abs((await dial.inputValue()) - 50) < 3, await dial.inputValue());
for (let a = 0; a <= 1.6; a += 0.1) await p.mouse.move(x + Math.sin(a) * 40, y - Math.cos(a) * 40); await p.mouse.up();
const v1 = +(await dial.inputValue()); ok('dial turns by hand', v1 > 78, v1);
await dial.focus(); await p.keyboard.press('ArrowLeft'); ok('dial turns by arrow key', +(await dial.inputValue()) === v1 - 1);
ok('volume reaches Howler', Math.abs((await p.evaluate(() => Howler.volume())) - ((v1 - 1) / 100) ** 2) < 0.001);
await p.mouse.click(...mid(await box('Cabin lamp'))); await p.waitForTimeout(500); await p.screenshot({ path: 'shots/lamp-off@2x.png' });
const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('night-train'))); ok('saved', saved.lamp === false && Math.round(saved.volume * 100) === v1 - 1, JSON.stringify(saved));

const before = await p.evaluate(() => nt.ride.metres);
await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); window.__raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; window.__clacks.length = 0; nt.ride.metres = 1500; });
const o1 = await odo(); await p.waitForTimeout(5000); const o2 = await odo(), n = await p.evaluate(() => window.__clacks.length);
ok('keeps travelling and clacking while hidden', o2 - o1 > 85 && n > 16, `${(o2 - o1).toFixed(0)} m, ${n} clacks`);
await p.reload(); await p.waitForSelector('#app.ready'); ok('settings survive a reload', +(await dial.inputValue()) === v1 - 1);
const back = await p.evaluate(() => ({ m: nt.ride.metres, run: nt.ride.running, tag: document.querySelector('.tag').textContent }));
ok('mid-leg position survives a reload', back.m > 1500 && !back.run && back.tag === 'carry on', JSON.stringify({ before: Math.round(before), ...back }));

// ---- the whole line, legs shortened to a minute ----
await p.evaluate(() => { nt.save.patch = () => {}; localStorage.clear(); });   // the page saves as it closes, so stop that first await p.goto('about:blank');
await p.goto('http://localhost:5420/?hour=21&weather=clear&leg=1'); await p.waitForSelector('#app.ready'); await p.waitForTimeout(1200);
ok('a first stub is waiting at Mossgate', (await p.locator('.stub.live .name').textContent()) === 'Mossgate');
await p.getByLabel('Hand stamp').click(); await p.waitForTimeout(1000); ok('the stamp inks it', await p.locator('.stub.live.stamped').count() === 1);
await p.screenshot({ path: 'shots/stamped.png' });
await p.waitForTimeout(3800); ok('then it goes into the album', await p.locator('.stub.live').count() === 0);
await p.mouse.click(...mid(await box('Whistle cord')));
const t0 = Date.now(); await p.waitForFunction(() => nt.ride.at === 1, null, { timeout: 90000 }); const secs = (Date.now() - t0) / 1000;
ok('a one-minute leg takes about a minute', secs > 48 && secs < 72, secs.toFixed(0) + 's');
ok('stops dead at the platform', await p.evaluate(() => nt.train.speed === 0 && nt.ride.metres === 0 && Math.abs(nt.ride.nearest.ahead) < 0.01));
await p.waitForTimeout(1200); await p.keyboard.press('Tab'); await p.getByRole('button', { name: 'Stub album' }).click();
ok('album opens', await p.locator('dialog[open]').count() === 1 && (await p.locator('.album .head').textContent()) === 'Pine Valley, 2 of 4', await p.locator('.album .head').textContent());
await p.keyboard.press('Escape'); ok('Escape closes it', await p.locator('dialog[open]').count() === 0);
await p.getByRole('button', { name: 'Stub album' }).click(); await p.mouse.click(8, 8); ok('clicking away closes it', await p.locator('dialog[open]').count() === 0);
const sim = await p.evaluate(() => { const r = nt.ride, seen = []; for (let i = 0; i < 4000 && seen.length < 6; i++) { const a = r.at, d = r.dir; r.advance(1, performance.now() / 1000 + i); if (r.at !== a) seen.push(r.here.id); } return { seen, stubs: nt.save.data.stubs }; });
ok('leaves by itself, turns round at the end, and comes back', sim.seen.join() === 'resin-mill,highlonely,resin-mill,saint-alder,mossgate,saint-alder', sim.seen.join(' '));
ok('every pass is tallied', sim.stubs['resin-mill'].count === 2 && sim.stubs['saint-alder'].count === 3);
await p.goto('http://localhost:5420/?hour=21&weather=clear'); await p.waitForSelector('#app.ready');
const legs = await p.evaluate(() => { const r = nt.ride, out = []; r.at = 0; r.dir = 1; r.metres = 0; r.running = true; let s = 0, n = 0; while (out.length < 3 && n++ < 8000) { const a = r.at; r.advance(0.5, n / 2); s += r.running ? 0.5 : 0; if (r.at !== a) { out.push(+(s / 60).toFixed(1)); s = 0; } } return out; });
ok('real legs last 5 to 20 minutes', legs.length === 3 && legs.every((m) => m >= 5 && m <= 20), legs.join(', ') + ' min');
await p.setViewportSize({ width: 1000, height: 640 }); await p.waitForTimeout(600);
const fps = await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 1000 ? requestAnimationFrame(f) : r(n); }; f(); })); ok('smooth after resize @2x', fps > 50, fps + ' fps');
ok('no console errors', !errs.length, errs.slice(0, 3).join(' | '));
await b.close(); process.exit(fails ? 1 : 0);
