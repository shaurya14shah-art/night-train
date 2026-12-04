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
const t0 = Date.now(); await p.waitForFunction(() => nt.ride.from === 'saint-alder', null, { timeout: 90000 }); const secs = (Date.now() - t0) / 1000;
ok('a one-minute leg takes about a minute', secs > 48 && secs < 72, secs.toFixed(0) + 's');
ok('stops dead at the platform', await p.evaluate(() => nt.train.speed === 0 && nt.ride.metres === 0 && Math.abs(nt.ride.nearest.ahead) < 0.01));
await p.waitForTimeout(1200); await p.keyboard.press('Tab'); await p.getByRole('button', { name: 'Stub album' }).click();
ok('album opens', await p.locator('dialog[open]').count() === 1 && (await p.locator('.album .head').textContent()) === 'Pine Valley, 2 of 4', await p.locator('.album .head').textContent());
await p.keyboard.press('Escape'); ok('Escape closes it', await p.locator('dialog[open]').count() === 0);
await p.getByRole('button', { name: 'Stub album' }).click(); await p.mouse.click(8, 8); ok('clicking away closes it', await p.locator('dialog[open]').count() === 0);
// ---- the fork ----
const toFork = () => p.evaluate(() => { const { ride: r, train: t, world } = nt; r.choice = null; r.track = world.track('heron-road'); r.from = 'saint-alder'; r.running = true; r.metres = r.length - 340; t.speed = 16; });
await toFork(); await p.waitForFunction(() => nt.ride.choice, null, { timeout: 60000 }); const tLever = Date.now(); await p.waitForTimeout(1200);
const up = await p.evaluate(() => ({ v: getComputedStyle(document.querySelector('.lever')).visibility, plates: [...document.querySelectorAll('.lplate span')].map((x) => x.textContent), kmh: nt.train.kmh, left: nt.ride.choice.ways.left.id }));
ok('the train slows and the lever rises', up.v === 'visible' && up.kmh < 26, `${up.kmh.toFixed(0)} km/h, plates: ${up.plates.join(' | ')}`);
ok('left and right match the map', up.left === 'mill-road');
ok('unvisited names stay hidden behind a hint', up.plates[0] === 'sap on the wind' && up.plates[1] === 'thin, cold air');
await p.waitForFunction(() => nt.ride.choice?.picked, null, { timeout: 45000 }); const wait = (Date.now() - tLever) / 1000;
ok('left alone for 30s it picks by itself', wait > 28.5 && wait < 31.5, wait.toFixed(1) + 's');
await p.waitForFunction(() => nt.ride.from === 'heron-fork', null, { timeout: 40000 });
await p.waitForTimeout(2200); ok('then the lever goes away', await p.evaluate(() => getComputedStyle(document.querySelector('.lever')).visibility === 'hidden'));
await toFork(); await p.evaluate(() => { nt.ride.metres = nt.ride.length - 128; nt.train.speed = 6; }); await p.waitForFunction(() => nt.ride.choice); await p.waitForTimeout(1100);
await p.getByRole('button', { name: /left line/ }).click(); ok('a plate throws the lever', await p.evaluate(() => nt.ride.choice.picked === 'left')); await p.waitForTimeout(500);
const g = await p.locator('.lever .grip').boundingBox(); await p.mouse.move(...mid(g)); await p.mouse.down(); await p.mouse.move(g.x + 160, g.y + 10, { steps: 12 }); await p.mouse.move(g.x + 300, g.y + 60, { steps: 12 }); await p.mouse.up();
ok('dragging the lever changes your mind', await p.evaluate(() => nt.ride.choice.picked === 'right'));
await p.waitForFunction(() => nt.ride.from === 'heron-fork', null, { timeout: 60000 }); ok('and the train takes that line', await p.evaluate(() => nt.ride.track.id === 'high-road'));

// ---- the map ----
await p.evaluate(() => { const n = Date.now(), s = { first: n, last: n, count: 1 }; nt.save.patch({ stubs: { mossgate: s, 'saint-alder': s }, explored: { 'fern-mile': { a: 1, b: 0 }, 'heron-road': { a: 1, b: 0 }, 'high-road': { a: 0.3, b: 0 } } }); nt.ride.metres = nt.ride.length * 0.3; });
await p.getByRole('button', { name: 'Map drawer' }).click(); await p.waitForTimeout(700);
const names = await p.locator('.chart .names span').allTextContents();
ok('map names only where you have been', names.includes('Saint Alder') && names.includes('Heron Fork') && !names.includes('Highlonely') && !names.includes('Resin Mill'), names.join(', '));
const ink = await p.evaluate(() => { const g = document.querySelector('.chart canvas').getContext('2d'), red = (x, y) => { const d = g.getImageData(x - 4, y - 4, 9, 9).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] - d[i + 1] > 60) n++; return n; }; return { ridden: red(106, 180), unvisited: red(196, 108), millRoad: red(128, 120) }; });
ok('unridden track stays under the fog', ink.ridden > 5 && ink.unvisited === 0 && ink.millRoad === 0, JSON.stringify(ink));
await p.keyboard.press('Escape'); ok('map folds away', await p.locator('dialog[open]').count() === 0);

// ---- a long night, at real length ----
await p.goto('http://localhost:5420/?hour=21&weather=clear'); await p.waitForSelector('#app.ready');
const night = await p.evaluate(() => {
  const { ride: r, world, train } = nt, legs = [], seen = new Set(); r.track = world.track('fern-mile'); r.from = 'mossgate'; r.metres = 0; r.running = true; r.choice = null; let s = 0, was = r.running, forks = 0, f = false, back = 0, prev = 0;
  for (let n = 0; n < 60000 && legs.length < 40; n++) { r.advance(0.5, n / 2); if (r.running) s += 0.5; if (!!r.choice !== f) { f = !f; if (f) forks++; } if (train.odo < prev) back++; prev = train.odo; if (was && !r.running) { legs.push([s / 60, r.from]); seen.add(r.from); s = 0; } was = r.running; }
  return { min: Math.min(...legs.map((l) => l[0])), max: Math.max(...legs.map((l) => l[0])), n: legs.length, seen: [...seen], forks, back };
});
ok('40 legs, every station reached, none stuck', night.n === 40 && night.seen.length >= 4 && night.forks > 5 && !night.back, JSON.stringify(night));
ok('every leg lasts 5 to 20 minutes', night.min >= 5 && night.max <= 20, `${night.min.toFixed(1)} to ${night.max.toFixed(1)} min`);

// ---- sightings and the field journal ----
await p.evaluate(() => { nt.save.patch = () => {}; localStorage.clear(); });
const night2 = async (q) => { await p.goto(`http://localhost:5420/?${q}`); await p.waitForSelector('#app.ready'); await p.evaluate(() => { const { ride: r, train: t } = nt; r.running = true; r.metres = 1000; t.speed = 18; }); };
await night2('hour=23&weather=clear');
const pool = await p.evaluate(() => { const e = (h, k) => nt.spotter.eligible(h, k).map((s) => s.id).sort().join(); return { clear23: e(23, 'clear'), fog23: e(23, 'fog'), rain2: e(2, 'rain'), clear20: e(20, 'clear'), noon: e(12, 'clear'), rainNoon: e(12, 'rain') }; });
ok('the right things in the right weather and hour', pool.clear23 === 'aurora,shooting-star,stag' && pool.fog23 === 'ghost-train,lone-house,stag' && pool.rain2 === 'lone-house' && pool.clear20 === 'fireflies,shooting-star,stag' && pool.noon === 'stag' && pool.rainNoon === '', JSON.stringify(pool));
const rate = await p.evaluate(() => { const c = {}; let n = 0; for (let i = 0; i < 20 * 3600; i++) { nt.ride.metres = 1500; const s = nt.spotter.tick(1, 23, 'clear', false); if (s) { n++; c[s.id] = (c[s.id] ?? 0) + 1; } } nt.ride.choice = { picked: null }; let during = 0; for (let i = 0; i < 2000; i++) if (nt.spotter.tick(1, 23, 'clear', false)) during++; nt.ride.choice = null; return { every: +(1200 / n).toFixed(1), c, during }; });
ok('a sighting every two to three minutes, rare ones rarest, none at a fork', rate.every > 2 && rate.every < 3.5 && rate.c.aurora < rate.c.stag && rate.c.stag < rate.c['shooting-star'] && !rate.during, JSON.stringify(rate));
for (const [id, q] of [['shooting-star', 'hour=23&weather=clear'], ['fireflies', 'hour=20&weather=clear'], ['stag', 'hour=19&weather=clear'], ['lone-house', 'hour=22&weather=rain'], ['aurora', 'hour=23&weather=clear'], ['ghost-train', 'hour=23&weather=fog']]) {
  await night2(`${q}&sight=${id}`); await p.waitForFunction(() => nt.land.passing?.bounds, null, { timeout: 15000 }); const a = Date.now();
  if (id === 'shooting-star') { const r = await p.locator('.pane').boundingBox(); await p.mouse.click(r.x + r.width / 2, r.y + r.height - 60); ok('a miss is only a tap on the glass', await p.evaluate(() => !nt.save.data.journal['shooting-star'] && !nt.land.passing?.caught)); }
  await p.waitForTimeout(id === 'shooting-star' ? 300 : 2500);
  const pt = await p.evaluate(() => { const b = nt.land.passing?.bounds; if (!b) return null; const r = document.querySelector('.pane').getBoundingClientRect(), k = r.width / nt.land.w; return [r.x + (k * (b.x0 + b.x1)) / 2, r.y + (k * (b.y0 + b.y1)) / 2]; });
  if (pt) await p.mouse.click(...pt); await p.waitForTimeout(400);
  const got = await p.evaluate((id) => ({ r: nt.save.data.journal[id], loose: document.querySelectorAll('.loose').length }), id);
  await p.waitForFunction(() => !nt.land.passing, null, { timeout: 40000 }); const life = (Date.now() - a) / 1000;
  ok(`${id} can be caught`, got.r?.count === 1 && got.loose === 1 && life > 3 && life < 26, `on screen ${life.toFixed(0)}s, "${got.r?.where}"`);
}
await p.waitForTimeout(1500); ok('the sketch is tucked into the book', await p.locator('.loose').count() === 0);
await p.evaluate(() => { const j = { ...nt.save.data.journal }; delete j.fireflies; nt.save.patch({ journal: j }); nt.ride.running = false; });
await p.getByRole('button', { name: 'Field journal' }).click();
const pg = await p.locator('.leaf').allTextContents(); ok('seen pages are written up, unseen ones only hint', pg[0].includes('Shooting star') && pg[0].includes('Had tea') && !pg[1].includes('Fireflies') && pg[1].includes('meadow'), pg[1]);
for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowRight'); ok('pages turn, and stop at the last', (await p.locator('.leaf').allTextContents())[1].includes('off the coast') && await p.getByRole('button', { name: 'Next page' }).count() === 0);
await p.keyboard.press('Escape'); await night2('hour=23&weather=clear&sight=aurora'); await p.waitForFunction(() => nt.land.passing?.bounds, null, { timeout: 15000 });
await p.getByRole('button', { name: 'Window', exact: true }).focus(); await p.keyboard.press('Enter'); ok('the keyboard can catch one too, and repeats are tallied', await p.evaluate(() => nt.save.data.journal.aurora.count) === 2);

// ---- passengers ----
await p.evaluate(() => { nt.save.patch = () => {}; localStorage.clear(); });
let mode = 'off'; const asked = [];                                             // a stand-in for Ollama, so this never depends on the real one
await p.route('**/localhost:11434/**', async (r) => {
  if (mode === 'off') return r.abort(); const u = r.request().url(), h = { 'access-control-allow-origin': '*' };
  if (u.endsWith('/api/tags')) return r.fulfill({ headers: h, json: { models: [{ name: 'gemma4:latest', capabilities: ['completion'] }] } });
  const b = JSON.parse(r.request().postData()); if (!b.messages.length) { if (mode === 'slow') await new Promise((f) => setTimeout(f, 4000)); return r.fulfill({ headers: h, json: { done: true } }); }
  asked.push(b); if (mode === 'broken') return r.fulfill({ status: 500, headers: h, json: { error: 'out of memory' } });
  return r.fulfill({ headers: h, json: { message: { content: '<think>hm</think>*smiles* Odalys Fenn: "Larch, mostly. I never trust a straight river — do you? They are rarely honest. And there is a fourth thing. And a fifth."' } } });
});
const errsBefore = errs.length;
await p.goto('http://localhost:5420/?hour=21&weather=clear'); await p.waitForSelector('#app.ready'); await p.waitForTimeout(500);
ok('somebody is waiting on your first night', await p.locator('.bell:not(:disabled)').count() === 1);
const crowd = await p.evaluate(() => { const keep = JSON.stringify(nt.save.data), n = [0, 0, 0, 0]; let max = 0, bad = 0; const st = ['mossgate', 'saint-alder', 'resin-mill', 'highlonely']; for (let i = 0; i < 600; i++) { const at = st[i % 4], { on } = nt.callAt(at); n[on.length]++; const a = nt.save.data.aboard; max = Math.max(max, a.length); if (a.some((s) => s.to === at) || new Set(a.map((s) => s.id)).size !== a.length || on.some((s) => s.to === s.from)) bad++; } const people = Object.keys(nt.save.data.people).length; Object.assign(nt.save.data, JSON.parse(keep)); nt.save.patch({}); return { n, max, bad, people }; });
ok('0 to 3 board, never past 4 seats, everyone gets off at their stop', crowd.max <= 4 && !crowd.bad && crowd.n[3] >= 0 && crowd.people === 8, JSON.stringify(crowd));
const seat = (a) => p.evaluate((a) => nt.save.patch({ aboard: a }), a), door = (n) => p.getByRole('button', { name: new RegExp(`Compartment.*${n}`) });
await seat([{ id: 'odalys', from: 'mossgate', to: 'highlonely', punched: false }]); await p.waitForTimeout(200); await door('Odalys').click(); await p.waitForTimeout(700);
ok('without Ollama there are written replies and no typing line', await p.locator('.reply').count() === 3 && await p.locator('.say').isHidden(), await p.locator('.said').textContent());
await p.getByRole('button', { name: 'I like your spectacles.' }).click(); ok('a reply gets an answer', (await p.locator('.said').textContent()).includes('late husband'));
await p.getByRole('button', { name: /Punch the ticket/ }).click(); await p.waitForTimeout(500);
ok('the ticket is punched, with a real hole', await p.evaluate(() => nt.save.data.aboard[0].punched && document.querySelector('.ticket canvas').getContext('2d').getImageData(130, 25, 1, 1).data[3] === 0) && (await p.locator('.said').textContent()).startsWith('Beautifully'));
for (let i = 0; i < 12 && await p.locator('.reply').count() && !(await p.locator('.reply').first().textContent()).includes('leave you'); i++) await p.locator('.reply').first().click();
ok('a written chat runs out gracefully', (await p.locator('.reply').first().textContent()).includes('leave you')); await p.locator('.reply').first().click(); ok('and shuts the door', await p.locator('dialog[open]').count() === 0);
await p.evaluate(() => { nt.callAt('highlonely'); nt.save.patch({ aboard: [{ id: 'odalys', from: 'highlonely', to: 'mossgate', punched: false }] }); nt.rooms.farewell([{ id: 'odalys', from: 'mossgate', to: 'highlonely', punched: true }]); }); await p.waitForTimeout(700);
ok('a goodbye comes through the hatch', (await p.locator('.slip.out').textContent()).includes('that hill'));
await p.reload(); await p.waitForSelector('#app.ready'); await p.waitForTimeout(300); await door('Odalys').click(); await p.waitForTimeout(400);
ok('she remembers you next time', /You like my spectacles|There are three lakes now/.test(await p.locator('.said').textContent()), await p.locator('.said').textContent()); await p.keyboard.press('Escape');
mode = 'slow'; await door('Odalys').click(); await p.waitForTimeout(1200); ok('a slow model keeps nobody waiting', await p.locator('.reply').count() > 0 && await p.locator('.say').isHidden());
await p.waitForSelector('.say:not([hidden])', { timeout: 9000 }); ok('the typing line appears once it has loaded', true); mode = 'on';
await p.getByLabel('Say something').fill('What trees are these?'); await p.keyboard.press('Enter'); await p.waitForFunction(() => document.querySelector('.said').textContent.includes('Larch'));
const spoke = await p.locator('.said').textContent(); ok('live replies are trimmed to three sentences of plain speech', spoke === 'Larch, mostly. I never trust a straight river, do you? They are rarely honest.', spoke);
const sys = asked[0].messages[0].content; ok('the model gets the persona, the ride and the memory', sys.includes('Odalys Fenn') && sys.includes('going to Mossgate') && sys.includes('once before') && /What you remember saying:\nConductor: .+\nOdalys: /.test(sys) && asked[0].think === false && asked[0].messages.at(-1).content === 'What trees are these?');
ok('no reply is taller than three lines', await p.evaluate(() => { const e = document.querySelector('.said'); return e.scrollHeight <= e.clientHeight + 1; }));
mode = 'broken'; await p.getByLabel('Say something').fill('And that one?'); await p.keyboard.press('Enter'); await p.waitForFunction(() => document.querySelector('.say').hidden);
ok('if the model fails, the written lines take over', (await p.locator('.said').textContent()).length > 10 && await p.locator('.reply').count() > 0, await p.locator('.said').textContent());
await p.evaluate(() => nt.rooms.farewell([{ id: 'odalys', from: 'highlonely', to: 'mossgate', punched: false }])); ok('leaving mid-chat, they say goodbye to your face', (await p.locator('.said').textContent()).includes('Good night, conductor') && await p.locator('.reply').count() === 0);
await p.keyboard.press('Escape'); await p.unroute('**/localhost:11434/**'); errs.splice(errsBefore, errs.length, ...errs.slice(errsBefore).filter((e) => !/Failed to load resource/.test(e)));

// ---- the right bench ----
await p.evaluate(() => { nt.save.patch = () => {}; localStorage.clear(); }); await p.route('**/localhost:11434/**', (r) => r.abort()); const errsQ = errs.length;
await p.goto('http://localhost:5420/?hour=21&weather=clear'); await p.waitForSelector('#app.ready');
const pull = async (track, from) => { await p.evaluate(([t, f]) => { const { ride: r, world, train } = nt; document.querySelector('dialog[open]')?.close(); if (!r.running) r.depart(); r.choice = null; r.track = world.track(t); r.from = f; r.metres = r.length - 8; train.speed = 2; }, [track, from]); await p.waitForFunction(() => !nt.ride.running, null, { timeout: 20000 }); await p.waitForTimeout(700); };
const q = () => p.evaluate(() => ({ r: nt.save.data.quests['right-bench'], aboard: nt.save.data.aboard.some((s) => s.id === 'osric'), slip: document.querySelector('.slip').textContent, gifts: nt.save.data.gifts })), hush = () => p.evaluate(() => nt.save.patch({ aboard: nt.save.data.aboard.filter((s) => s.id === 'osric') }));
ok('Osric is not there on your first night', !(await q()).aboard);
await pull('fern-mile', 'mossgate'); ok('nor where his story starts', !(await q()).aboard); await pull('mill-road', 'heron-fork'); ok('but boards once you know a little of the line', (await q()).aboard); await hush(); await p.waitForTimeout(200);
await p.getByRole('button', { name: /Osric Lamb, has something to tell you/ }).click(); await p.waitForTimeout(500); ok('with an open ticket and a story', (await p.locator('.said').textContent()).includes('mislaid which') && (await p.locator('.ticket').textContent()).includes('Somewhere'));
await p.getByRole('button', { name: /What do you remember/ }).click(); ok('and one clue', (await p.locator('.said').textContent()).includes('A bell'));
await pull('ridge-loop', 'resin-mill'); let s6 = await q(); ok('the last station first does not count', s6.r.when.length === 1 && s6.aboard && /Highlonely/.test(s6.slip), s6.slip); await hush();
await pull('heron-road', 'heron-fork'); s6 = await q(); ok('Saint Alder: the bell', s6.r.when.length === 2 && s6.slip.includes('bell'), s6.slip); await hush();
await p.reload(); await p.waitForSelector('#app.ready'); await p.waitForTimeout(400); ok('a reload loses nothing, and he still has news', await p.getByRole('button', { name: /Osric Lamb, has something to tell you/ }).count() === 1);
await p.getByRole('button', { name: /Osric/ }).click(); await p.waitForTimeout(400); ok('he tells you about the ring', (await p.locator('.said').textContent()).includes('dropped the thing'));
await pull('fern-mile', 'saint-alder'); ok('a wrong turn only gets a mild remark', (await q()).r.when.length === 2 && /Mossgate/.test((await q()).slip), (await q()).slip); await hush();
await pull('mill-road', 'heron-fork'); ok('Resin Mill: the sawdust', (await q()).r.when.length === 3); await hush(); await p.waitForTimeout(200);
await p.getByRole('button', { name: /Osric/ }).click(); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.getByRole('button', { name: 'Field journal' }).click(); for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowRight');
const j1 = (await p.locator('.leaf').allTextContents()).join(' '); ok('the journal keeps the clues so far, not the ending', j1.includes('The right bench') && j1.includes('sap on the wind') && j1.includes('nothing left but sky') && !j1.includes('asked him')); await p.keyboard.press('Escape');
await pull('ridge-loop', 'resin-mill'); s6 = await q(); ok('Highlonely: the right bench', s6.r.when.length === 4 && s6.aboard && s6.gifts.join() === 'photograph', s6.slip); await hush(); await p.waitForTimeout(200);
await p.getByRole('button', { name: /Osric/ }).click(); await p.waitForTimeout(400); await p.screenshot({ path: 'shots/osric.png' }); await p.getByRole('button', { name: /never asked/ }).click(); ok('he tells you how it really went', (await p.locator('.said').textContent()).includes('tired of waiting')); await p.keyboard.press('Escape');
await p.evaluate(() => nt.ride.depart()); await p.waitForTimeout(700); s6 = await q(); ok('he gets down as you leave, and says good night', !s6.aboard && s6.slip.includes('Good night, conductor'), s6.slip);
await p.getByRole('button', { name: 'Field journal' }).click(); for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowRight'); await p.waitForTimeout(600); ok('the page is finished, with a drawing', (await p.locator('.leaf.left').textContent()).includes('asked him') && await p.locator('.leaf.left .pic canvas').count() === 1); await p.screenshot({ path: 'shots/bench.png' }); await p.keyboard.press('Escape');
const after = await p.evaluate(() => { const keep = JSON.stringify(nt.save.data); let n = 0, odd = 0; const every = ['mossgate', 'saint-alder', 'resin-mill', 'highlonely', 'brinewick', 'cockle-steps', 'wreckers-rest']; for (let i = 0; i < 400; i++) { const at = every[i % 7]; const { on } = nt.callAt(at); if (nt.questsAt(at).length) odd++; for (const s of on) if (s.id === 'osric') { n++; if (!s.to) odd++; } } Object.assign(nt.save.data, JSON.parse(keep)); nt.save.patch({}); return { n, odd }; });
ok('afterwards he rides again like anybody, and the quest stays done', after.n > 3 && !after.odd, JSON.stringify(after));
await p.unroute('**/localhost:11434/**'); errs.splice(errsQ, errs.length, ...errs.slice(errsQ).filter((e) => !/Failed to load resource/.test(e)));

// ---- the baggage car ----
await p.evaluate(() => { nt.save.patch = () => {}; localStorage.clear(); });
await p.goto('http://localhost:5420/?hour=22&weather=clear'); await p.waitForSelector('#app.ready'); await p.waitForTimeout(300);
await p.getByRole('button', { name: 'Knock at the hatch' }).click(); await p.waitForTimeout(500);
ok('Moth lets you in, with a few coins and four things to sell', (await p.locator('.moth-says').textContent()).includes('Order matters') && (await p.locator('.purse').textContent()) === '6 glims' && await p.evaluate(() => nt.save.data.stock.length) === 4);
await p.getByRole('button', { name: /Small Hours/ }).click(); ok('a hand of six is dealt', await p.locator('.hand .wcard').count() === 6);
ok('every wagon has couplings, and a signal comes in the deck', await p.evaluate(() => nt.save.data.run.deck.every((c) => c.couple?.length === 2) && nt.save.data.run.deck.some((c) => c.id === 'green')));
ok('only our own lettering in the den', await p.evaluate(() => [...document.querySelectorAll('.den .wcard b, .den .wcard i, .den .bplate span, .den p')].every((e) => /Read|Sign|Small|Hand/.test(getComputedStyle(e).fontFamily))));
const deal = (ids) => p.evaluate((ids) => { const r = nt.save.data.run; r.hand = ids.map((id, i) => ({ uid: 900 + i, id, couple: ['chain', 'buffer'] })); r.manifest = null; r.boost = 1; r.clear = false; nt.den.train = []; nt.den.draw(); }, ids);      // couplings that never match, so the sums stay plain
await deal(['brake', 'coach', 'coal', 'diner', 'coach', 'sleeper']);
for (const n of ['Coal', 'Diner', 'Coach']) await p.locator('.hand .wcard').filter({ hasText: n }).first().click();
ok('the estimate adds up: coal 8, diner repeats 8, coach 4', (await p.locator('.guess').textContent()) === '20 miles', await p.locator('.guess').textContent());
await p.evaluate(() => { for (const c of nt.save.data.run.hand) c.couple = ['hook', 'hook']; nt.den.draw(); }); ok('clean couplings add a growing run: 2, 4, 6', (await p.locator('.guess').textContent()) === '32 miles' && await p.locator('.rail .link.on').count() === 3, await p.locator('.guess').textContent());
await p.evaluate(() => { for (const c of nt.save.data.run.hand) c.couple = ['chain', 'buffer']; nt.den.draw(); });
{ const a = await p.locator('.rail .wcard').nth(2).boundingBox(), b2 = await p.locator('.rail .wcard').nth(0).boundingBox(); await p.mouse.move(...mid(a)); await p.mouse.down(); await p.mouse.move(b2.x + 10, b2.y + 30, { steps: 12 }); await p.mouse.up(); await p.waitForTimeout(100); }
ok('dragging reorders, and order matters', (await p.locator('.rail .wcard b').allTextContents()).join() === 'Coach,Coal,Diner' && (await p.locator('.guess').textContent()) === '10 miles', await p.locator('.guess').textContent());
await p.locator('.rail .wcard').nth(0).focus(); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); ok('arrow keys reorder too', (await p.locator('.rail .wcard b').allTextContents()).join() === 'Coal,Diner,Coach');
await p.locator('.hand .wcard').filter({ hasText: 'Brake van' }).click(); ok('a brake van at the end multiplies', (await p.locator('.guess').textContent()) === '30 miles');
await p.getByRole('button', { name: /Depart/ }).click(); await p.waitForTimeout(3600); ok('the train covers the miles', await p.evaluate(() => nt.save.data.run.miles === 30 && nt.save.data.run.departures === 2 && nt.save.data.run.hand.length === 6));
await p.locator('.hand .wcard').first().click(); await p.getByRole('button', { name: /Swap these/ }).click(); ok('shunting swaps wagons', await p.evaluate(() => nt.save.data.run.shunts === 1 && nt.save.data.run.hand.length === 6));
await p.reload(); await p.waitForSelector('#app.ready'); await p.waitForTimeout(300); await p.getByRole('button', { name: 'Knock at the hatch' }).click(); await p.getByRole('button', { name: /Small Hours, stop 1/ }).click(); ok('a game left on the table is still there', (await p.locator('.road').textContent()).startsWith('30 of 58'));
await deal(['coal', 'diner', 'coach', 'coach', 'brake', 'mail']); for (const n of ['Coal', 'Diner', 'Coach', 'Coach', 'Brake van']) await p.locator('.hand .wcard').filter({ hasText: n }).first().click();
const g0 = await p.evaluate(() => nt.save.data.glims); await p.getByRole('button', { name: /Depart/ }).click(); await p.waitForTimeout(4000); const g1 = await p.evaluate(() => nt.save.data.glims);
ok('making the stop pays, with a coin for the spare train, and offers three wagons', g1 - g0 === 3 && await p.locator('.offer .wcard').count() === 3, `+${g1 - g0}`);
await p.locator('.offer .wcard').first().click(); ok('the card joins your deck, then you choose the way on', await p.evaluate(() => nt.save.data.run.deck.length === 14) && await p.locator('.ticket2').count() >= 2);
await p.getByRole('button', { name: /^Town/ }).click(); ok('a town is the next stop, and the road gets longer', await p.evaluate(() => nt.save.data.run.stop === 1) && (await p.locator('.road').textContent()).includes(' of 92'));
await p.evaluate(() => { nt.save.data.run.hand = []; }); await deal(['water', 'coal', 'coach']); await p.locator('.hand .wcard.signal').click(); ok('a water tower draws two more', await p.locator('.hand .wcard').count() === 4);
for (let i = 0; i < 3; i++) { await deal(['coal', 'coach', 'mail', 'mail', 'sleeper', 'diner']); await p.locator('.hand .wcard').nth(1).click(); await p.getByRole('button', { name: /Depart/ }).click(); await p.waitForTimeout(2100); }
const bust = await p.evaluate(() => ({ over: nt.save.data.run.over, g: nt.save.data.glims })); ok('running out of steam ends the run and costs nothing', bust.over === 'bust' && bust.g === g1 && (await p.locator('.tally').textContent()).includes('3 glims')); await p.getByRole('button', { name: 'Enough' }).click();
await p.evaluate(() => { nt.save.patch({ glims: 30, stock: ['curtains-oxblood', 'coupling', 'lamp-rose', 'tip'] }); nt.den.draw(); }); await p.getByRole('button', { name: 'The suitcase' }).click();
await p.getByRole('button', { name: /Oxblood/ }).click(); await p.waitForTimeout(500); ok('buying takes the coins and hangs the curtains', await p.evaluate(() => nt.save.data.glims === 18 && nt.save.data.worn.curtains === 'curtains-oxblood') && await p.locator('.good.sold').count() === 1);
await p.getByRole('button', { name: /^Rose glass/ }).click(); ok("Moth doesn't do credit", await p.evaluate(() => nt.save.data.glims === 18 && !nt.save.data.owned.includes('lamp-rose')) && /heavier|credit|singing/.test(await p.locator('.moth-says').textContent()));
await p.getByRole('button', { name: /Oxblood velvet, in use/ }).click(); await p.waitForTimeout(400); ok('things can be put away again', await p.evaluate(() => !nt.save.data.worn.curtains && nt.save.data.owned.includes('curtains-oxblood')));
await p.evaluate(() => { nt.save.patch({ glims: 60 }); nt.den.draw(); }); await p.getByRole('button', { name: /Loose coupling/ }).click(); await p.getByRole('button', { name: 'Back to your cabin' }).click(); await p.getByRole('button', { name: /Small Hours/ }).click(); ok('a charm is felt at the table', await p.locator('.hand .wcard').count() === 7);
const fit = await p.evaluate(() => { const c = [...document.querySelectorAll('.hand .wcard')].map((e) => e.getBoundingClientRect()), d = document.querySelector('.den').getBoundingClientRect(); return c.every((r) => r.left >= d.left - 1 && r.right <= d.right + 1) && [...document.querySelectorAll('.wcard i')].every((e) => e.getBoundingClientRect().bottom <= e.parentElement.getBoundingClientRect().bottom + 1); }); ok('seven cards fit, and so does their text', fit);
await p.keyboard.press('Escape'); const before2 = await p.evaluate(() => nt.save.data.glims);
await p.evaluate(() => nt.save.patch({ tip: true, journal: {} })); ok('a tip-off brings the rarest thing next', await p.evaluate(() => { nt.ride.running = true; nt.ride.metres = 1500; nt.train.speed = 18; for (let i = 0; i < 40; i++) { nt.ride.metres = 1500; const s = nt.spotter.tick(1, 23, 'clear', false); if (s) return s.id === 'aurora' && !nt.save.data.tip; } return false; }));
await p.evaluate(() => { const { ride: r, train } = nt; r.metres = r.length - 8; train.speed = 2; }); await p.waitForFunction(() => !nt.ride.running, null, { timeout: 20000 }); await p.waitForTimeout(400); ok('a new stub pays three', await p.evaluate(() => nt.save.data.glims) === before2 + 3);
await p.evaluate(() => { nt.save.patch({ aboard: [{ id: 'bram', from: 'mossgate', to: 'resin-mill', punched: false }] }); }); await p.waitForTimeout(200); await p.route('**/localhost:11434/**', (r) => r.abort()); const eD = errs.length; await p.getByRole('button', { name: /Bram/ }).click(); await p.waitForTimeout(300); await p.getByRole('button', { name: /Punch the ticket/ }).click(); await p.waitForTimeout(700); ok('a punched ticket pays one', await p.evaluate(() => nt.save.data.glims) === before2 + 4); await p.keyboard.press('Escape'); await p.unroute('**/localhost:11434/**'); errs.splice(eD, errs.length, ...errs.slice(eD).filter((e) => !/Failed to load/.test(e)));

// ---- the Salt Coast ----
await p.evaluate(() => { nt.save.patch = () => {}; localStorage.clear(); }); await p.goto('http://localhost:5420/?hour=21&weather=clear'); await p.waitForSelector('#app.ready');
const n8 = Date.now(), st8 = { first: n8, last: n8, count: 1 };
ok('the coast is shut until the valley is collected', await p.evaluate(() => nt.world.exits('mossgate', null).length === 1));
await p.evaluate((s) => { nt.save.patch({ stubs: { mossgate: s, 'saint-alder': s, 'resin-mill': s } }); const { ride: r, train, world } = nt; r.track = world.track('ridge-loop'); r.from = 'resin-mill'; r.running = true; r.metres = r.length - 8; train.speed = 2; }, st8);
await p.waitForFunction(() => !nt.ride.running, null, { timeout: 20000 }); await p.waitForTimeout(600);
ok('the last valley stub brings a telegram', (await p.locator('.telegram').textContent()).includes('SALT COAST LINE OPEN') && (await p.locator('.telegram').textContent()).includes('MOSSGATE') && await p.evaluate(() => nt.world.exits('mossgate', null).length === 2));
await p.locator('.telegram').click(); ok('which folds away', await p.locator('.telegram').isHidden());
await p.evaluate(() => { const { ride: r, train, world } = nt; r.choice = null; r.track = world.track('tideway'); r.from = 'mossgate'; r.running = true; r.metres = r.length * 0.56; train.speed = 18; });
await p.waitForTimeout(500); ok('a tunnel darkens the window between lines', +(await p.evaluate(() => document.querySelector('.tunnel').style.opacity)) > 0.3);
await p.waitForTimeout(4000); ok('and the coast is outside when it lifts', await p.evaluate(() => nt.line.id === 'salt-coast' && document.querySelector('.plate').textContent === 'Salt Coast Line' && +document.querySelector('.tunnel').style.opacity === 0 && Number.isFinite(nt.train.odo)));
await p.evaluate(() => { const { ride: r, train } = nt; r.metres = r.length - 8; train.speed = 2; }); await p.waitForFunction(() => !nt.ride.running, null, { timeout: 20000 }); await p.waitForTimeout(500);
ok('Brinewick stamps a Salt Coast stub', (await p.locator('.stub.live').textContent()).includes('Brinewick') && (await p.locator('.stub.live').textContent()).includes('Salt Coast'));
await p.getByRole('button', { name: 'Stub album' }).click(); await p.getByRole('button', { name: 'Next line' }).click(); ok('the album has a page for the coast', (await p.locator('.album .head').textContent()) === 'Salt Coast, 1 of 3'); await p.keyboard.press('Escape');
ok('the coast has its own sightings', await p.evaluate(() => nt.spotter.eligible(23, 'fog').map((s) => s.id).sort().join() === 'ghost-train,lighthouse,whale'));
const legs8 = await p.evaluate(() => { const { world, ride: r } = nt; return ['tideway', 'shingle', 'lightward'].map((id) => { r.track = world.track(id); r.from = r.track.a; return +(r.length / 18 / 60).toFixed(1); }); }); ok('coast legs are real-length', legs8.every((m) => m >= 4.5 && m <= 18), legs8.join(', ') + ' min at cruise');

// ---- a save from step 2 ----
await p.evaluate(() => { nt.save.patch = () => {}; const s = { first: 5, last: 5, count: 2 }; localStorage.setItem('night-train', JSON.stringify({ v: 1, volume: 0.4, lamp: true, ride: { line: 'pine-valley', at: 2, dir: 1, metres: 900 }, stubs: { mossgate: s, 'saint-alder': s, 'resin-mill': s }, unstamped: null })); });
await p.reload(); await p.waitForSelector('#app.ready');
const old = await p.evaluate(() => ({ t: nt.ride.track.id, f: nt.ride.from, m: nt.ride.metres, stubs: Object.values(nt.save.data.stubs).map((s) => s.count).join(), e: Object.keys(nt.save.data.explored).join() }));
ok('a step 2 save carries over', old.t === 'ridge-loop' && old.f === 'resin-mill' && old.m === 900 && old.stubs === '2,2,2' && old.e === 'fern-mile,heron-road,mill-road', JSON.stringify(old));
await p.setViewportSize({ width: 1000, height: 640 }); await p.waitForTimeout(600);
const fps = await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 1000 ? requestAnimationFrame(f) : r(n); }; f(); })); ok('smooth after resize @2x', fps > 50, fps + ' fps');
ok('no console errors', !errs.length, errs.slice(0, 3).join(' | '));
await b.close(); process.exit(fails ? 1 : 0);
