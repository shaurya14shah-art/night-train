import './style.css';
import { Container, autoDetectRenderer } from 'pixi.js';
import { content, type StationSpec } from './core/content';
import { localHour, moonPhase, moonTrack, skyAt } from './core/clock';
import { Ride, recordStub } from './core/ride';
import { tidy } from './core/ollama';
import { callAt } from './core/passengers';
import { finished, questsAt, settle, type QuestNews } from './core/quests';
import { save, type Seat } from './core/save';
import { Spotter, recordSighting, whereabouts } from './core/spotter';
import { RAIL, AXLES, Train } from './core/train';
import { clamp } from './core/util';
import { weatherAt } from './core/weather';
import { lineDone, world, type Side } from './core/world';
import { Sound } from './audio/audio';
import { Cabin, DIALS, layoutFor } from './view/cabin';
import { Compartments } from './view/compartment';
import { inkOf } from './art/goods';
import { earn, restock, worn } from './core/market';
import { Controls } from './view/controls';
import { Den } from './view/den';
import { Glass } from './view/glass';
import { Landscape } from './view/landscape';
import { Journal } from './view/journal';
import { Lever } from './view/lever';
import { Quarters } from './view/quarters';
import { MapSheet } from './view/map';
import { Stubs } from './view/stubs';

const host = document.getElementById('app')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let line = content.lines.get('pine-valley')!;
const train = new Train(line);
const sound = new Sound();
sound.setVolume(save.data.volume);

const renderer = await autoDetectRenderer({ preference: 'webgl', background: '#140a09', antialias: false, resolution: devicePixelRatio, autoDensity: true, width: innerWidth, height: innerHeight });
host.append(renderer.canvas as HTMLCanvasElement);
await Promise.all([...['Engraver', 'Sign', 'Hand', 'Read', 'Small'].map((f) => document.fonts.load(`16px ${f}`))]);

const start = Date.now();
let wx = weatherAt(line, start);
let settled = wx.snow, wet = wx.rain, volume = save.data.volume;

// ---------- the journey ----------
const ride = new Ride(line, train, {
  arrive: (s) => {
    const was = openNow();
    fares += earn(content.market.earn[save.data.stubs[s.id] ? 'again' : 'stub']); recordStub(s.id); restock();
    const { off, on, left: given } = callAt(s.id); Object.assign(gifts, given); alighted.push(...off); news.push(...questsAt(s.id)); if (on.length || off.length || news.some((n) => n.kind === 'met')) doors = true;
    arrived = s; opened.push(...openNow().filter((l) => !was.includes(l)));
  },
  depart: (byHand) => { left = { byHand }; const off = settle(); if (off.length) { alighted.push(...off); doors = true; } },
  picked: (side) => { thrown = side; },
  points: () => { crossed = true; },
});
const alighted: Seat[] = [], news: QuestNews[] = [], gifts: Record<string, string> = {}; let doors = false, fares = 0;
if (ride.atPlatform && ride.here && !Object.keys(save.data.people).length && !save.data.aboard.length) callAt(ride.here.id);      // somebody is waiting on your very first night
if (ride.atPlatform && ride.here && new URLSearchParams(location.search).has('quest')) questsAt(ride.here.id);
line = content.lines.get(world.lineAt(ride.nearest.station.id)) ?? line; train.line = line; wx = weatherAt(line, Date.now());
train.odo = content.map.tracks.indexOf(ride.track) * 7919 + ride.metres;               // each place along the line keeps its own view
let arrived: StationSpec | null = null, opened: string[] = [], tunnel: { t: number; to: string; swapped: boolean } | null = null;
const openNow = () => [...content.lines.values()].filter((l) => l.opens && lineDone(l.opens)).map((l) => l.id);
let left: { byHand: boolean } | null = null, called = false, braked = false, thrown: Side | null = null, crossed = false;
if (!save.data.ride) { if (ride.here) recordStub(ride.here.id); ride.store(); }

/** Turn what happened on the line into things you see and hear. A long sleep may have passed several stations: only the last one speaks. */
function ceremony() {
  if (left) { if (stubs.waiting) void stubs.press(); if (!left.byHand) { sound.cue('horn', 0.28); } sound.cue('hiss', 0.35); called = braked = false; left = null; }
  if (arrived) { sound.cue('hiss', 0.5); sound.cue('bell', 0.4); stubs.offer(arrived); arrived = null; ride.store(); }
  if (doors) { doors = false; sound.cue('door', 0.5); const all = alighted.splice(0); rooms.farewell((all.filter((s) => gifts[s.id]).length ? all.filter((s) => gifts[s.id]) : all).slice(-1), gifts); for (const g of Object.keys(gifts)) delete gifts[g]; }
  if (opened.length && !arrived) telegram(content.lines.get(opened.splice(0).pop()!)!);
  if (fares) { den.toss(fares, cabin.L.stub.x * k, (cabin.L.stub.y - 64) * k); fares = 0; }
  for (const n of news.splice(0)) { if (n.kind === 'found' && finished(n.quest)) fares += earn(content.market.earn.quest); if (n.kind === 'found') sound.cue('pencil', 0.35); rooms.call(n.quest.passenger, n.slip); }
  rooms.refresh(); quarters.refresh();
  if (thrown) { sound.cue('lever', 0.9, 0.97 + Math.random() * 0.06); cabin.jolt(1); thrown = null; }
  if (crossed) { sound.cue('points', 0.6); cabin.jolt(1); called = braked = false; crossed = false; }
  if (ride.running && world.node(ride.to).kind === 'fork') {
    if (!braked && ride.left < 330 && !ride.choice && train.speed > 5) { braked = true; sound.cue('brakes', 0.2, 1.08); }
  } else if (ride.running) {
    if (!called && ride.left < 620 && train.speed > 8) { called = true; sound.cue('horn-far', 0.34); }
    if (!braked && ride.left < 190 && train.speed > 5) { braked = true; sound.cue('brakes', 0.3); }
  }
  cabin.tagOn = !ride.running;
  controls.tag.textContent = ride.metres > 0 ? 'carry on' : 'pull to depart';
  controls.journey(world.place(ride.from).name, world.place(ride.to).name);
}

/** The news that a new line is open comes the old way. */
const wire = Object.assign(document.createElement('button'), { type: 'button', className: 'telegram', hidden: true });
host.append(wire); wire.addEventListener('click', () => { wire.hidden = true; });
function telegram(l: { name: string; opens?: string }) {
  const from = content.lines.get(l.opens ?? '')?.name ?? '', via = content.map.tracks.find((t) => t.opens === l.opens), at = via ? world.place(world.lineAt(via.a) === l.opens ? via.a : via.b).name : '';
  const t = (tag: string, text: string) => Object.assign(document.createElement(tag), { textContent: text });
  wire.replaceChildren(t('b', 'Telegram'), t('p', `${from.toUpperCase()} STUBS ALL PRESENT STOP ${l.name.toUpperCase()} LINE OPEN TO YOU STOP CHANGE AT ${at.toUpperCase()} STOP`), t('i', 'tap to fold away'));
  wire.hidden = false; sound.cue('paper', 0.6); sound.cue('bell', 0.3, 1.4);
}

// ---------- the carriage ----------
let cabin: Cabin, glass: Glass, land: Landscape, stage: Container, k = 2;
function build() {
  if (stage) { glass.destroy(); cabin.destroy(); land.destroy(); stage.destroy({ children: true }); }
  const dpr = devicePixelRatio, dw = Math.round(innerWidth * dpr), dh = Math.round(innerHeight * dpr);
  const scale = Math.max(1, Math.floor(Math.min(dh / 380, dw / 340)));
  const W = Math.ceil(dw / scale), H = Math.ceil(dh / scale), L = layoutFor(W, H);
  k = scale / dpr;
  renderer.resize(innerWidth, innerHeight, dpr);
  land = new Landscape(L.win.w, L.win.h, line);
  Object.assign(dark.style, { left: `${L.win.x * k}px`, top: `${L.win.y * k}px`, width: `${L.win.w * k}px`, height: `${L.win.h * k}px` });
  glass = new Glass(L.win.w, L.win.h, land.rt.source);
  glass.lampAt = [L.lamp.x - L.win.x + 34, L.lamp.y - L.win.y - 62];
  const velvet = worn('curtains'), glow = worn('lamp');
  cabin = new Cabin(L, 2, { velvet: velvet && inkOf(velvet.ramp!), shade: glow && inkOf(glow.shade!), light: glow?.light }); glass.tone = glow?.light ?? [1.25, 0.86, 0.5]; cabin.tagOn = !ride.running;
  glass.quad.mesh.position.set(L.win.x, L.win.y);
  stage = new Container(); stage.scale.set(k);
  stage.addChild(glass.quad.mesh, cabin.root);
  controls.place(L, k); stubs.place(L, k); lever.place(L, k); map.place(L, k); journal.place(L, k); rooms.place(L, k); den.place(L, k); quarters.place(L, k);
  Object.assign(pane.style, { left: `${L.win.x * k}px`, top: `${L.win.y * k}px`, width: `${L.win.w * k}px`, height: `${L.win.h * k}px` });
  glass.settle(wx.rain, wx.snow, wx.fog, train.speed);
}

const controls = new Controls(host, {
  volume: (v) => { volume = v; sound.setVolume(v); save.patch({ volume: v }); void sound.wake(); },
  volumeHeld: (h) => { cabin.volumeDown = h; },
  detent: () => sound.play('dial', 0.5, 0.95 + volume * 0.15),
  lamp: () => { save.patch({ lamp: !save.data.lamp }); sound.play('switch', 0.8, save.data.lamp ? 1.05 : 0.92); },
  tea: () => { cabin.jolt(1); sound.play('clink', 0.6, 0.97 + Math.random() * 0.06); },
  cord: (down) => {
    cabin.pulling = down ? 1 : 0;
    if (!down) return;
    void sound.wake(); sound.play('cord', 0.6); sound.play('horn', 0.5);
    ride.depart();
  },
}, volume);
const stubs = new Stubs(host, { stamp: () => { void sound.wake(); sound.play('stamp', 0.9, 0.97 + Math.random() * 0.06); cabin.jolt(0.8); }, paper: () => sound.cue('paper', 0.5), page: () => { void sound.wake(); sound.play('page', 0.6); } });
const lever = new Lever(host, {
  pick: (s) => { void sound.wake(); ride.choose(s); },
  tick: () => sound.play('ratchet', 0.45), rise: () => sound.cue('ratchet', 0.6, 0.7),
});
const map = new MapSheet(host, ride, { open: () => { void sound.wake(); sound.play('page', 0.7, 0.8); }, close: () => sound.play('paper', 0.6, 0.85) });
const journal = new Journal(host, { page: () => { void sound.wake(); sound.play('page', 0.6, 1.1); }, pencil: () => sound.play('pencil', 0.6), paper: () => sound.play('paper', 0.5) });

const rooms = new Compartments(host, { punch: () => { void sound.wake(); sound.play('punch', 0.85, 0.97 + Math.random() * 0.06); }, door: () => { void sound.wake(); sound.play('door', 0.5); }, paper: () => sound.play('paper', 0.35, 1.2) },
  (x, y) => den.toss(earn(content.market.earn.ticket), x, y),
  () => ({ hour: localHour(), sky: wx.kind, where: ride.running ? whereabouts(ride) : ride.atPlatform ? `standing at ${world.place(ride.from).name}` : 'paused on the line' }));

const den = new Den(host, {
  knock: () => { void sound.wake(); sound.play('knock', 0.6); }, coin: () => sound.cue('coin', 0.45, 0.96 + Math.random() * 0.1), deal: () => sound.play('deal', 0.5), clack: (n) => sound.play('ratchet', 0.6, n),
  horn: () => sound.play('horn', 0.12, 1.25), bell: () => sound.play('bell', 0.35, 1.1), stamp: () => sound.play('stamp', 0.5, 1.15), paper: () => sound.play('paper', 0.4),
}, () => build());

const quarters = new Quarters(host, {
  door: () => { void sound.wake(); sound.play('door', 0.45); }, set: () => sound.play('stamp', 0.3, 1.5), lift: () => sound.play('paper', 0.4, 1.2), back: () => sound.play('switch', 0.4, 0.85), bell: () => sound.play('bell', 0.4, 1.7),
  cuckoo: () => sound.play('cuckoo', 0.6), click: () => sound.play('switch', 0.7), dial: () => sound.play('dial', 0.6), tune: (id) => sound.tune(id),
});

// ---------- looking out ----------
const spotter = new Spotter(ride), pane = document.createElement('button');
pane.type = 'button'; pane.className = 'spot pane'; pane.setAttribute('aria-label', 'Window'); (renderer.canvas as HTMLCanvasElement).after(pane);
function look(x: number, y: number, anywhere = false) {
  const p = land.passing;
  if (p && !p.caught && p.bounds && (anywhere || p.hit(x, y))) {
    p.caught = true; const first = recordSighting(p.spec.id, whereabouts(ride), wx.kind), at = pane.getBoundingClientRect();
    den.toss(earn(first ? content.market.earn.sighting[p.spec.rarity] : content.market.earn.again), at.x + x * k, at.y + y * k - 30);
    void journal.snap(p.spec, { x: x + cabin.L.win.x, y: y + cabin.L.win.y });
  } else { sound.play('glass', 0.35, 0.95 + Math.random() * 0.1); glass.jolt(14); }       // a knuckle on the pane
}
pane.addEventListener('click', (e) => {
  if (e.detail === 0) { const b = land.passing?.bounds; look(b ? (b.x0 + b.x1) / 2 : 0, b ? (b.y0 + b.y1) / 2 : 0, true); return; }   // from the keyboard
  look(e.offsetX / k, e.offsetY / k);
});
pane.addEventListener('pointermove', (e) => { const p = land.passing; pane.classList.toggle('found', !!p && !p.caught && p.hit(e.offsetX / k, e.offsetY / k)); });
controls.plate.textContent = `${line.name} Line`;
const dark = Object.assign(document.createElement('div'), { className: 'tunnel' }); (renderer.canvas as HTMLCanvasElement).after(dark);
build();
{ const s = world.station(save.data.unstamped ?? ''); if (s && ride.atPlatform && ride.here === s) stubs.offer(s); else if (s) save.patch({ unstamped: null }); }
let resizing = 0;
addEventListener('resize', () => { clearTimeout(resizing); resizing = window.setTimeout(build, 160); });

// ---------- the world, advanced by real elapsed time ----------
let last = performance.now(), sinceStore = 0;
addEventListener('pagehide', () => ride.store());
function advance(now: number) {
  const dt = (now - last) / 1000; last = now;
  if (dt <= 0) return dt;
  const before = train.odo;
  ride.advance(Math.min(dt, 3600), now / 1000);
  if ((sinceStore += dt) > 4) { sinceStore = 0; if (ride.running) ride.store(); }
  ceremony();
  wx = weatherAt(line, Date.now());
  const want = world.lineAt(ride.nearest.station.id); if (want !== line.id && !tunnel) { tunnel = { t: 0, to: want, swapped: false }; sound.cue('horn', 0.2, 1.1); }
  if (tunnel) {                                                                     // a short tunnel between one country and the next
    tunnel.t += dt; if (!tunnel.swapped && tunnel.t > 0.7) { tunnel.swapped = true; line = content.lines.get(tunnel.to)!; train.line = line; controls.plate.textContent = `${line.name} Line`; wx = weatherAt(line, Date.now()); build(); }
    if (tunnel.t > 3.4) tunnel = null;
  }
  settled = clamp(settled + (wx.snow - settled) * (1 - Math.exp(-dt / (wx.snow > settled ? 80 : 160))));
  wet = clamp(wet + (wx.rain - wet) * (1 - Math.exp(-dt / (wx.rain > wet ? 20 : 90))));
  sound.update(dt, train, wx);
  if (dt < 0.5) for (const a of AXLES) if (Math.floor((train.odo - a.at) / RAIL) !== Math.floor((before - a.at) / RAIL)) { cabin.jolt(a.gain); glass.jolt(a.gain); }
  return dt;
}
setInterval(() => { if (document.hidden) advance(performance.now()); }, 250);

function frame(now: number) {
  const dt = Math.min(0.1, Math.max(0, advance(now))), time = now / 1000, hour = localHour(), sky = skyAt(hour);
  const still = calm.matches;
  if (!land.passing) { pane.classList.remove('found'); const s = spotter.tick(dt, hour, wx.kind, !!document.querySelector('dialog[open]')); if (s) land.show(s); }
  glass.update(dt, wx.rain, wx.snow, wx.fog, train.speed);
  cabin.update(dt, time, { cabin: sky.cabin, minutes: hour * 60, kmh: train.kmh, weather: DIALS.indexOf(wx.kind), volume, lampOn: save.data.lamp, still, along: ride.along, sweep: land.sweep });
  land.render(renderer, { sky, hour, wx, odo: train.odo, speed: train.speed, time, dt, settled, wet, moon: moonTrack(hour), phase: moonPhase(), lamp: cabin.lamp, station: ride.nearest, signal: ride.signal });
  glass.render(renderer, time, sky.ambient, sky.haze, cabin.lamp * (0.25 + 0.75 * sky.stars));
  renderer.render({ container: stage, clear: true });
  controls.placeTag(cabin.tagBox, k, cabin.tagOn);
  controls.light(cabin.lamp); stubs.light(cabin.litAtLedge);
  lever.sync(ride.choice, dt);
  if (map.isOpen) { map.follow(); if (now - drawn > 5000) { drawn = now; map.draw(); } }
  dark.style.opacity = tunnel ? String(Math.max(0, Math.min(1, tunnel.t / 0.6, (3.4 - tunnel.t) / 0.9))) : '0';
  requestAnimationFrame(frame);
}
let drawn = 0;
requestAnimationFrame((n) => { last = n; frame(n); host.classList.add('ready'); });

if (import.meta.env.DEV) Object.assign(window, { nt: { telegram, get line() { return line; }, quarters, den, restock, questsAt, settle, callAt, rooms, tidy, world, ride, spotter, content, get land() { return land; }, save, train, sound, get wx() { return wx; }, get glass() { return glass; } } });
