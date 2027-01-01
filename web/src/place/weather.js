// The weather: one number k, from 0 (the clear morning of the photographs, exactly as measured and matched to them) over .5 (overcast, as in the photographs of 19 November 2024) to 1 (heavy rain), turned while one looks. It has nothing to do with how stormy the sea is
// (storm.js): each has its own slider, only the wind that drives the drops is the sea's.
//   const weather = createWeather(ctx) -> { set(k), force(k), before(fn, { idle, sky, file }), ready(), goal, now, clear, U }     (ctx.weather, made before land, sky and sea, so that all of them may read U)
//   before(fn, { idle }): what has to be there before any weather can be seen; fn() -> a promise, called once. idle: programs, built one after the other in the quiet once the whole page has come, so that the first touch answers at once; without it: data, fetched at the first touch only.
//      sky: the clouds need it; they come in as soon as all of that is there, and the rain waits for the rest. file: it comes over the line and is begun at once at the first touch; the others, which only build, come after the sky's. Whatever is added while the weather runs holds it up no more: who adds it waits by itself (main.js, the pools).
//   ready() -> a promise: calls whatever has not been called yet; set() does it by itself. Until the sky's part is there the weather waits (the slider moves, the sky does not), and until all of it is there no rain falls, so that nothing comes in with a jump. What fails is told in the console and not waited for.
//   set: it follows as shared/rain.js says, over some seconds;  force: at once (stills, tests, ?rain=);  now: { clouds, thick, rate, wet, pond } as they are;  clear: that morning's, and nothing left of any other
// What follows from k is told apart here, so that each part of the page asks only for what concerns it. All of U is exactly 0 in the clear morning, and then the page draws what it drew without any weather, point for point, and at no cost:
// whoever adds something for clouds or rain hides it while its number is 0 (mesh.visible, not a branch in a shader), and a uniform of light goes back to the very number it had.
//   U.clouds  how much of the sky the clouds cover, 0 to 1 (1 from k = .5 on)
//   U.thick   how far the deck has gone from that light overcast (0) to a rain cloud (1)
//   U.rate    the rain, mm an hour, 0 to 25;  U.share: the same, 0 to 1
//   U.wet     how wet the rain has made rock, walls and grass, 0 to 1
//   U.pond    how full those hollows are that only rain fills, 0 to 1
//   U.dims    what the falling drops take from the light on its way, 1 / m
//   U.drift   how the drops are carried over the ground, m/s, x and z in the world (y 0): the wind a man's height over the ground, with its gusts. Added to it is each drop's own fall (shared/rain.js, speedOf)
//   U.time    the weather's own clock, s: clouds, drops, rings and splashes go by it and by nothing else, so that a still can be made again (ctx.stop holds it)
//   URL: ?rain=<k>  that weather from the first picture on
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { createLaw, dims, HALF, MOST } from '../shared/rain.js';

const AFTER = 10, QUIET = 1;   // (s, chosen)
const LOW = 0.75;   // (the wind near the ground against the one at 10 m that the sea's waves go by; chosen, about what a rough coast leaves of it)
export function createWeather(ctx) {
  const law = createLaw(), U = { clouds: uniform(0), thick: uniform(0), rate: uniform(0), share: uniform(0), wet: uniform(0), pond: uniform(0), dims: uniform(0), drift: uniform(new THREE.Vector3()), time: uniform(0) }, asked = ctx.app.params.get('rain');
  const needs = []; let goal = 0, time = 0;
  /** The sea's wind (place/storm.js: 6.5 m/s that morning, 2 to 15 by its slider), towards where the spray goes (splash.js). */
  const wind = () => { const s = ctx.sea?.weather, to = ctx.sea?.splash?.U.wind.value; return { speed: s?.blow ? s.blow(s.wind) : 6.5, x: to?.x || 1.5, z: to?.z || 0.6 }; };
  const write = () => {
    for (const k of ['clouds', 'thick', 'rate', 'wet', 'pond']) U[k].value = law[k]; U.share.value = law.rate / MOST; U.dims.value = dims(law.rate);
    const t = U.time.value = ctx.stop ?? time, { speed, x, z } = wind(), gust = 1 + 0.2 * Math.sin(t * 0.37) * Math.sin(t * 0.23 + 1.1) + 0.12 * Math.sin(t * 0.91 + 0.4), v = speed * LOW * gust / Math.hypot(x, z); U.drift.value.set(x * v, 0, z * v);   // (gusts: chosen)
  };
  const ask = list => { for (const n of list) n.done ??= Promise.resolve().then(n.fn).catch(e => console.error(e)).then(() => { n.there = true; }); return Promise.all(list.map(n => n.done)); };
  // (touched: first what the line brings and what the clouds need, side by side, then the rest)
  let asking = null; const all = () => asking ??= (async () => { await null; while (needs.some(n => !n.there)) { ask(needs.filter(n => n.file)); await ask(needs.filter(n => n.sky)); await ask(needs); } asking = null; })(), there = part => needs.every(n => n.there || n.late || !part(n));
  const weather = {
    U, set(k) { goal = Math.min(1, Math.max(0, +k || 0)); if (goal) weather.ready(); },
    before(fn, { idle = false, sky = false, file = false } = {}) { needs.push({ fn, idle, sky, file, late: !!goal, done: null, there: false }); if (goal) weather.ready(); }, ready: all, force(k) { weather.set(k); law.force(goal); write(); },
    get goal() { return goal; }, get clear() { return law.clear; }, /** Nothing is left to build: turned now, it answers without a pause. */ get warm() { return needs.every(n => n.there || !n.idle); }, now: law,
  };
  // (a clear sky that is to stay clear costs nothing at all; the clock stands still then, so that the same k gives the same clouds)
  // (the programs: one part after the other, each begun only when the whole page has come, AFTER s have passed since it opened and nobody has moved for QUIET s: building them must not be felt. Whoever touches the slider before that gets them at once)
  const eye = new THREE.Vector3(), way = new THREE.Quaternion(); let quiet = 0, busy = false; const warm = dt => {
    const c = ctx.app.camera, still = eye.distanceToSquared(c.position) < 1e-8 && Math.abs(way.dot(c.quaternion)) > 1 - 1e-9; eye.copy(c.position); way.copy(c.quaternion); quiet = still ? quiet + dt : 0;
    if (busy || quiet < QUIET || ctx.app.time < AFTER || !globalThis.window?.__page?.whole) return; const next = needs.find(n => n.idle && !n.done); if (next) { busy = true; ask([next]).then(() => { busy = false; }); }
  };
  ctx.app.onFrame(dt => { warm(dt);
    if (law.clear && !goal) { if (time) { time = 0; write(); } return; } const whole = there(() => true); if (!whole) { all(); if (!there(n => n.sky)) return; } time += dt; law.step(dt, whole ? goal : Math.min(goal, HALF)); write(); });
  if (asked !== null) weather.force(asked);
  return weather;
}
