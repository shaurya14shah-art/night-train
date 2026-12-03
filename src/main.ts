import './style.css';
import { Container, autoDetectRenderer } from 'pixi.js';
import { content, type StationSpec } from './core/content';
import { localHour, moonPhase, moonTrack, skyAt } from './core/clock';
import { Ride, recordStub } from './core/ride';
import { save } from './core/save';
import { RAIL, AXLES, Train } from './core/train';
import { clamp } from './core/util';
import { weatherAt } from './core/weather';
import { Sound } from './audio/audio';
import { Cabin, DIALS, layoutFor } from './view/cabin';
import { Controls } from './view/controls';
import { Glass } from './view/glass';
import { Landscape } from './view/landscape';
import { Stubs } from './view/stubs';

const host = document.getElementById('app')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const line = content.lines.get('pine-valley')!;
const train = new Train(line);
const sound = new Sound();
sound.setVolume(save.data.volume);

const renderer = await autoDetectRenderer({ preference: 'webgl', background: '#140a09', antialias: false, resolution: devicePixelRatio, autoDensity: true, width: innerWidth, height: innerHeight });
host.append(renderer.canvas as HTMLCanvasElement);
await Promise.all([document.fonts.load('16px Fell'), document.fonts.load('16px Hand')]);

const start = Date.now();
let wx = weatherAt(line, start);
let settled = wx.snow, wet = wx.rain, volume = save.data.volume;

// ---------- the journey ----------
const ride = new Ride(line, train, {
  arrive: (s) => {
    recordStub(s.id);
    arrived = s;
  },
  depart: (byHand) => { left = { byHand }; },
});
train.odo = ride.at * 7919 + ride.metres;               // each place along the line keeps its own view
let arrived: StationSpec | null = null, left: { byHand: boolean } | null = null, called = false, braked = false;
if (!save.data.ride) { recordStub(ride.here.id); ride.store(); }

/** Turn what happened on the line into things you see and hear. A long sleep may have passed several stations: only the last one speaks. */
function ceremony() {
  if (left) { if (stubs.waiting) void stubs.press(); if (!left.byHand) { sound.cue('horn', 0.28); } sound.cue('hiss', 0.35); called = braked = false; left = null; }
  if (arrived) { sound.cue('hiss', 0.5); sound.cue('bell', 0.4); stubs.offer(arrived); arrived = null; ride.store(); }
  if (ride.running) {
    if (!called && ride.left < 620 && train.speed > 8) { called = true; sound.cue('horn-far', 0.34); }
    if (!braked && ride.left < 190 && train.speed > 5) { braked = true; sound.cue('brakes', 0.3); }
  }
  cabin.tagOn = !ride.running;
  controls.tag.textContent = ride.metres > 0 ? 'carry on' : 'pull to depart';
  const bound = ride.atPlatform ? ride.here.name : `to ${ride.next.name}`;
  if (controls.bound.textContent !== bound) controls.bound.textContent = bound;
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
  glass = new Glass(L.win.w, L.win.h, land.rt.source);
  glass.lampAt = [L.lamp.x - L.win.x + 34, L.lamp.y - L.win.y - 62];
  cabin = new Cabin(L, ride.stations.length); cabin.tagOn = !ride.running;
  glass.quad.mesh.position.set(L.win.x, L.win.y);
  stage = new Container(); stage.scale.set(k);
  stage.addChild(glass.quad.mesh, cabin.root);
  controls.place(L, k); stubs.place(L, k);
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
const stubs = new Stubs(host, ride.stations, line.name, { stamp: () => { void sound.wake(); sound.play('stamp', 0.9, 0.97 + Math.random() * 0.06); cabin.jolt(0.8); }, paper: () => sound.cue('paper', 0.5), page: () => { void sound.wake(); sound.play('page', 0.6); } });
controls.plate.textContent = `${line.name} Line`;
build();
{ const s = ride.stations.find((x) => x.id === save.data.unstamped); if (s && ride.atPlatform && ride.here === s) stubs.offer(s); else if (s) save.patch({ unstamped: null }); }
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
  glass.update(dt, wx.rain, wx.snow, wx.fog, train.speed);
  cabin.update(dt, time, { cabin: sky.cabin, minutes: hour * 60, kmh: train.kmh, weather: DIALS.indexOf(wx.kind), volume, lampOn: save.data.lamp, still, along: ride.along, sweep: land.sweep });
  land.render(renderer, { sky, hour, wx, odo: train.odo, speed: train.speed, time, dt, settled, wet, moon: moonTrack(hour), phase: moonPhase(), lamp: cabin.lamp, station: ride.nearest, signal: ride.signal });
  glass.render(renderer, time, sky.ambient, sky.haze, cabin.lamp * (0.25 + 0.75 * sky.stars));
  renderer.render({ container: stage, clear: true });
  controls.placeTag(cabin.tagBox, k, cabin.tagOn);
  controls.light(cabin.lamp); stubs.light(cabin.litAtLedge);
  requestAnimationFrame(frame);
}
requestAnimationFrame((n) => { last = n; frame(n); host.classList.add('ready'); });

if (import.meta.env.DEV) Object.assign(window, { nt: { ride, save, train, sound, get wx() { return wx; }, get glass() { return glass; } } });
