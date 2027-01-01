// npm test: the parts that can be checked without a browser. Each test says what it measured; exit code 1 when one fails.
//   PYTHON=<a python with numpy>: also the baking tools' own copies of the shared numbers.
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { inflateRawSync, inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { transformSync } from 'esbuild';
import { forward, inverse, encode, decode, contrast } from '../web/src/shared/tone.js';
import { inTurn } from '../web/src/shell/turn.js';
import { line, get } from '../web/src/shared/line.js';
import { nearby } from '../web/src/shell/near.js';
import { before, createSoft, dazzle, share, sunlit } from '../web/src/shell/before.js';
import { asks, asksAll, createCalm, createLimit, within } from '../web/src/shell/calm.js';
import { lift } from '../web/src/shell/lift.js';
import { createRatio, firstRatio } from '../web/src/shell/ratio.js';
import { doing, kept, named, skyNamed, caught, cleared, PHOTO } from '../web/src/shell/weather.js';
import { createLaw, dims, goals, HALF, MOST, rateOf, speedOf, spread, strikes } from '../web/src/shared/rain.js';
import { CIE, daylight, N, pattern, sunshine } from '../web/src/shared/clouds.js';
import { drawnFrom, begins } from './stale.mjs';
import { engine, older } from './engine.mjs';
import { placeCamera, drawnAt, seenAt, straightened } from '../web/src/shared/camera.js';

const root = fileURLToPath(new URL('..', import.meta.url)), read = f => readFileSync(root + f, 'utf8'), json = f => JSON.parse(read(f));
let failed = 0, ran = 0;
const test = (name, fn) => { ran++; try { const said = fn(); console.log('ok   ', name, said ? `(${said})` : ''); } catch (e) { failed++; console.log('FAIL ', name, '\n      ', e.message); } };
const must = (ok, text) => { if (!ok) throw new Error(text); };
const place = json('web/src/shared/place.json'), tone = json('web/src/shared/tone.json');

test('Daedala is as new as daedala.json asks for', () => {
  for (const [a, b, is] of [['0.1.5', '0.1.6', true], ['0.1.6', '0.1.6', false], ['0.1.10', '0.1.6', false], ['0.1.6-rc.1', '0.1.6', true], ['1.0.0', '0.9.9', false], ['0.0.9', '0.1.0', true]]) must(older(a, b) === is, `${a} against ${b} is judged wrongly`);
  const e = engine(); must(!older(e.version, e.asked), `${e.version}, but ${e.asked} is asked for`); return `${e.version}, asked for ${e.asked} or newer`;
});
test('the tone curve and its inverse undo each other, and match the pairs on file', () => {
  let off = 0, last = -1; for (const [x, y] of tone.pairs) off = Math.max(off, Math.abs(forward(x) - y), Math.abs(inverse(y) - x) / Math.max(x, 1e-3));
  for (let i = 0; i <= 3000; i++) { const y = forward(i / 1000); must(y > last, `not rising at ${i / 1000}`); last = y; off = Math.max(off, Math.abs(inverse(y) - i / 1000) / Math.max(i / 1000, 1e-3)); }
  must(off < 1e-6, `off by ${off}`); return `furthest off ${off.toExponential(1)}`;
});
test('every 8-bit value of a photograph comes back through the curve', () => { for (let c = 0; c < 256; c++) must(Math.round(255 * encode(forward(inverse(decode(c / 255))))) === c, `code ${c}`); return '256 values'; });
test('the sun stands where the almanac puts it', () => {
  const { elevation: e, bearing: b, dir } = place.sun, r = Math.PI / 180, want = [Math.sin(b * r) * Math.cos(e * r), Math.sin(e * r), -Math.cos(b * r) * Math.cos(e * r)], off = Math.acos(Math.min(1, want.reduce((s, x, i) => s + x * dir[i], 0) / Math.hypot(...dir))) / r;
  must(off < 0.02, `${off} degrees off`); return `${off.toFixed(4)} degrees off`;
});
// where the page draws a point, the straightened photograph must show what the photograph has of that point: the page's three.js camera and the review's look-up against the lens's own formula
const apart = (c, n) => {
  let s = 7, off = 0; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, camera = new THREE.PerspectiveCamera(50, 1, 0.08, 40000); placeCamera(camera, c);
  for (let i = 0; i < n; i++) { const u = rnd() * 1.4 - 0.7, v = rnd() * 1.1 - 0.55, d = 1 + 80 * rnd(), p = [0, 1, 2].map(j => c.eye[j] + d * (c.ahead[j] + u * c.right[j] + v * c.down[j])), a = straightened(c, ...drawnAt(camera, p)), b = seenAt(c, p); off = Math.max(off, Math.hypot(a[0] - b[0], (a[1] - b[1]) * c.size[1] / c.size[0])); }
  return off * 1600;
};
test('the page\'s camera is the photograph\'s', () => {
  const h = Math.SQRT1_2, cs = { invented: { eye: [1, 2, 3], right: [h, 0, h], down: [0, -1, 0], ahead: [h, 0, -h], f: 0.7, k: 0.066, k2: -0.13, k3: 0.08, p1: -0.004, p2: 0.002, px: 0.01, py: -0.004, zoom: 1.04, size: [4000, 3000] }, ...(existsSync(root + 'local/review/cameras.json') ? json('local/review/cameras.json') : {}) };
  const off = Object.entries(cs).map(([k, c]) => [k, apart(c, 2000)]); for (const [k, o] of off) must(o < 0.01, `${k}: ${o} pixels of 1600`); return off.map(([k, o]) => `${k}: ${o.toExponential(0)}`).join(', ') + ' pixels at 1600 wide';
});
test('the contrast keeps the order of brightness, its middle, and the form of what is white', () => {
  const K = place.contrast, X = Array.from({ length: 4000 }, (_, i) => 1e-4 * 3e4 ** (i / 3999)), show = x => 255 * encode(forward(contrast(x, K))); let least = 9; for (let i = 1; i < X.length; i++) least = Math.min(least, Math.log(contrast(X[i], K) / contrast(X[i - 1], K)) / Math.log(X[i] / X[i - 1]));
  must(least >= 1 - 1e-9, `flatter than without it: ${least.toFixed(3)}`); must(Math.abs(contrast(K.middle, K) - K.middle) < 1e-9 && contrast(0.3, { ...K, more: 0 }) === 0.3 && contrast(0, K) === 0, 'its middle moves, or 0 is not nothing');
  must(show(0.9) < 255 && show(1.05) - show(0.8) > 6, `white from .8 to 1.05: ${show(0.8).toFixed(0)} to ${show(1.05).toFixed(0)}`); return `codes at .01 .05 .15 .4 1: ${[0.01, 0.05, 0.15, 0.4, 1].map(x => `${(255 * encode(forward(x))).toFixed(0)} to ${show(x).toFixed(0)}`).join(', ')}`;
});
test('the eyes open as the phone did, calmly, and are at exactly 1 at the start', () => {
  const E = place.exposure, DT = 1 / 60, c = f => E.centre * f ** (-1 / E.power), run = (C, f, s) => { let v; for (let i = 0; i < s / DT; i++) v = C.step(asks(c(typeof f === 'function' ? f(i * DT) : f), E), DT); return v; };
  let C = createCalm(E); must([1, 1.08, 1 / 1.08].every(f => run(C, f, 3) === 1), 'moves within the still zone'); run(C, 2.5, 6); must(run(C, 1.03, 6) === 1, 'does not come back to exactly 1');
  must(Math.abs(Math.exp(asks(9, E)) - E.least) < 1e-9 && Math.abs(Math.exp(asks(1e-4, E)) - E.most) < 1e-9, 'past its limits'); must(asks(0.01, { ...E, strength: 0 }) === 0, 'moves without strength');
  const long = (from, to) => { const C = createCalm(E); run(C, from, 9); let t = 0, v; do { v = run(C, to, DT); t += DT; } while (Math.abs(Math.log(v / to)) > 0.05 * Math.abs(Math.log(from / to)) && t < 9); return t; }, a = long(1, 2.5), b = long(2.5, 1);
  must(Math.abs(a - E.opens) < 0.2 && Math.abs(b - E.closes) < 0.15, `opens in ${a.toFixed(2)} s, closes in ${b.toFixed(2)} s`);
  C = createCalm(E); run(C, 1.6, 8); const seen = []; for (let i = 0; i < 600; i++) seen.push(run(C, 1.6 * (1 + 0.07 * Math.sin(i * 0.9)), DT)); must(Math.max(...seen) / Math.min(...seen) < 1.001, 'a flicker of the waves moves it');
  C = createCalm(E); let most = 1; for (let i = 0; i < 180; i++) most = Math.max(most, run(C, i > 20 && i < 50 ? 2.5 : 1, DT)); must(most < 1.7, `half a second of dark opens it to ${most.toFixed(2)}`);
  C = createCalm(E); let swept = 1; for (let i = 0; i < 300; i++) swept = Math.max(swept, C.step(asks(E.centre * (i > 20 && i < 140 ? 2.5 : 1) ** (-1 / E.power), E), DT, 60)); must(swept < 1.45, `a look that sweeps over two seconds of dark opens it to ${swept.toFixed(2)}`);
  return `opens in ${a.toFixed(1)} s, closes in ${b.toFixed(1)} s, ${E.least} to ${E.most}; half a second of dark in passing: ${most.toFixed(2)}`;
});
test('the land is lifted by the place alone: nothing at the start and at the lighthouse, and nobody sees it come', () => {
  // (a walker makes 1.5 m a second: .02 doublings a metre are 4 % in two seconds. Asked here: every way of 5 m changes it by at most a tenth of a doubling, over all the land one can walk)
  const L = place.lift, at = (e, n) => lift(e, n, L); let steep = 0, most = 0; for (let e = -80; e <= 120; e += 1.3) for (let n = -90; n <= 90; n += 1.3) { const v = at(e, n); most = Math.max(most, v); must(v >= 0, 'darkens'); for (let k = 0; k < 8; k++) steep = Math.max(steep, Math.abs(at(e + 5 * Math.cos(k * Math.PI / 4), n + 5 * Math.sin(k * Math.PI / 4)) - v)); }
  must(steep <= 0.1 + 1e-9, `${steep.toFixed(3)} doublings in 5 m`); must(L.none.every(([e, n, r]) => at(e, n) === 0 && at(e + r / 2, n) === 0), 'not nothing where it should be'); must(at(...place.ways.lighthouse.by[0]) === 0 && at(...place.ways.lighthouse.by.at(-1)) < 0.02, 'at the two ends of the way');
  return `at most ${most.toFixed(2)} doublings, ${steep.toFixed(3)} in 5 m`;
});
test('on the way to the lighthouse the eyes move seldom, slowly and little', () => {
  // (tools/way.json: how bright the picture was on that way, read in the page; then the same way with what is seen changed by up to 12 % in slow waves of forty kinds, for nobody walks it twice alike)
  const E = place.exposure, L = json('tools/way.json').way, DT = 1 / 60, walked = bend => { const C = createCalm(E), f = []; let i = 0; for (let s = 0; s < L.at(-1)[0]; s += DT) { while (i < L.length - 1 && L[i + 1][0] <= s) i++; f.push(C.step(s < 6.5 ? 0 : asks(L[i][1], E), DT, 0, s < 6.2 ? null : asksAll(L[i][2] * bend(s), E))); } return f; };
  // (a turn: the way back is more than a twentieth)
  const judge = f => { const turns = []; let way = 0, top = f[0], two = 0; f.forEach((x, i) => { if (!way) { if (Math.abs(Math.log(x / top)) > 0.05) { way = Math.sign(x - top); top = x; } } else { if (way * (x - top) > 0) top = x; if (way * Math.log(top / x) > 0.05) { turns.push(i * DT); way = -way; top = x; } } if (i % 6 === 0) for (let j = i; j < Math.min(f.length, i + 121); j += 6) two = Math.max(two, Math.abs(f[j] - x)); }); return { turns, two, apart: Math.min(99, ...turns.slice(1).map((v, i) => v - turns[i])), least: Math.min(...f), most: Math.max(...f) }; };
  const ways = [walked(() => 1), ...Array.from({ length: 40 }, (_, k) => walked(s => Math.exp(0.12 * Math.sin(s * (0.2 + k * 0.05) + k))))].map(judge); ways.forEach((j, i) => must(j.turns.length <= 4 && j.apart >= 5 && j.two <= 0.08 && j.least >= 0.85 && j.most <= 1.15, `way ${i}: turns at ${j.turns.map(v => v.toFixed(1))}, ${j.two.toFixed(3)} in two seconds, ${j.least.toFixed(2)} to ${j.most.toFixed(2)}`));
  // (who stops has the phone's rule again, and who sets off with eyes wide open comes back into the walker's range)
  const C = createCalm(E), dark = E.centre * 2 ** (-1 / E.power); for (let i = 0; i < 300; i++) C.step(asks(dark, E), DT, 0, asksAll(E.walk.centre, E)); let v; for (let i = 0; i < 300; i++) v = C.step(asks(dark, E), DT); must(Math.abs(v / 2 - 1) < 0.03, `standing it opens to ${v.toFixed(2)}, not 2`); let t = 0; do { v = C.step(asks(dark, E), DT, 0, asksAll(E.walk.centre, E)); t += DT; } while (v > E.walk.most * 1.03 && t < 20); must(t < 6, `back in the walker's range after ${t.toFixed(1)} s`);
  return `${ways[0].turns.length} turns, ${ways[0].apart.toFixed(0)} s apart, ${ways[0].two.toFixed(2)} in two seconds, ${ways[0].least.toFixed(2)} to ${ways[0].most.toFixed(2)}`;
});
test('on that way the land\'s lift and the eyes together never swing', () => {
  // (the way as place.json has it, walked evenly in the time of tools/way.json; the eyes' pace gives way where the lift goes with it. Ways bent as above. All as a share, logarithms)
  const E = place.exposure, L = json('tools/way.json').way, DT = 1 / 60, by = place.ways.lighthouse.by, long = by.slice(1).map((q, i) => Math.hypot(q[0] - by[i][0], q[1] - by[i][1])), all = long.reduce((a, b) => a + b), T = L.at(-1)[0];
  const at = s => { let d = Math.min(1, Math.max(0, (s - 6.2) / (T - 6.2))) * all, i = 0; while (i < long.length - 1 && d > long[i]) d -= long[i++]; const u = Math.min(1, d / long[i]); return [by[i][0] + (by[i + 1][0] - by[i][0]) * u, by[i][1] + (by[i + 1][1] - by[i][1]) * u]; };
  const land = []; for (let s = 0; s < T; s += DT) land.push(lift(...at(s), place.lift) * Math.LN2);
  const walked = bend => { const C = createCalm(E); let i = 0, drift = 0; return land.map((g, k) => { const s = k * DT; while (i < L.length - 1 && L[i + 1][0] <= s) i++; drift += ((k ? (g - land[k - 1]) / DT : 0) - drift) * (1 - Math.exp(-DT / 0.1)); return g + Math.log(C.step(s < 6.5 ? 0 : asks(L[i][1], E), DT, 0, s < 6.2 ? null : asksAll(L[i][2] * bend(s), E), drift)); }); };
  const two = f => { let m = 0; for (let i = 0; i < f.length; i += 6) for (let j = i; j < Math.min(f.length, i + 121); j += 6) m = Math.max(m, Math.abs(f[j] - f[i])); return m; };
  const own = walked(() => 1), most = Math.max(...Array.from({ length: 40 }, (_, k) => two(walked(s => Math.exp(0.12 * Math.sin(s * (0.2 + k * 0.05) + k)))))); must(two(own) <= 0.08 && most <= 0.08, `${two(own).toFixed(3)} in two seconds, bent ${most.toFixed(3)}`);
  return `${two(own).toFixed(3)} in two seconds, at the worst of forty bent ways ${most.toFixed(3)}; the land ${Math.exp(Math.min(...own)).toFixed(2)} to ${Math.exp(Math.max(...own)).toFixed(2)}`;
});
test('with the sun in the picture the eyes close farther, calmly, and only as far as the picture asks', () => {
  const E = place.exposure, DT = 1 / 60, c = f => E.centre * f ** (-1 / E.power), C = createCalm(E), L = createLimit(E), run = (sun, f, s) => { const out = []; for (let i = 0; i < s / DT; i++) out.push(C.step(asks(c(f), L.step(sun, DT)), DT)); return out; }, near = (a, b) => Math.abs(a / b - 1) < 0.03;
  must(E.sun < E.least && within(0, 0) === 1 && within(1, -1) === 1 && within(1.2, 0) === 0 && within(0, -1.0625) === 0.5, 'where the sun counts as in the picture');
  must(near(run(0, 0.4, 6).at(-1), E.least), 'closes past `least` without the sun'); const a = run(1, 0.4, 6), t = a.findIndex(v => near(v, E.sun)) * DT, jump = Math.max(...a.slice(1).map((v, i) => Math.abs(Math.log(v / a[i])))) / DT;
  must(near(a.at(-1), E.sun) && t > 0.6 && t < 2.5, `closes to ${a.at(-1).toFixed(2)} in ${t.toFixed(1)} s`); must(a.every((v, i) => !i || v <= a[i - 1] + 1e-9), 'turns round on the way'); must(jump < 1, `jumps: ${jump.toFixed(2)} a second`);
  must(near(run(0, 0.4, 6).at(-1), E.least), 'does not come back when the sun leaves'); must(run(1, 1, 6).at(-1) === 1, 'the sun alone, on a picture as bright as the start\'s, closes it');
  return `down to ${E.sun} in ${t.toFixed(1)} s, at most ${jump.toFixed(2)} of a natural logarithm a second`;
});
test('before the stickers\' wall the eyes open farther, and nowhere else', () => {
  // (the three photographs of the wall, standing where they were taken: 3177, 3178, 3179; then the wall from the steps, turned away from it, and its side in the sun)
  const d = new THREE.Vector3(), of = (eye, at, fov, wide) => { const c = new THREE.PerspectiveCamera(fov, wide, 0.05, 100); c.position.set(...eye); c.lookAt(...at); c.updateMatrixWorld(); return share(c.position, before(c.position, (x, y) => d.set(x, y, 0.5).unproject(c).sub(c.position).normalize(), place.sun.dir)); };
  const on = [[[6.016, 12.524, 4.042], [5.457, 12.589, 4.868], 70, 0.75], [[5.934, 12.581, 3.991], [5.035, 12.749, 4.395], 70.2, 0.75], [[7.078, 12.455, 4.026], [6.286, 12.455, 4.636], 70.1, 0.75]].map(v => of(...v)), off = [[[12.2, 11.1, 3.4], [8.6, 10.4, 3.3], 40, 1.33], [[7, 12.4, 3.5], [15, 11, -3], 50, 1.78], [[1.5, 12.4, 12], [1.9, 13, 5.2], 50, 1.78]].map(v => of(...v));
  must(on.every(v => v === 1), `before the wall ${on}`); must(off.every(v => v === 0), `elsewhere ${off}`);
  let last = 0; for (let i = 0; i <= 60; i++) { const k = 12 - i * 0.12, v = of([1.93 + 0.91 * k, 12.4, 5.21 - 0.41 * k], [3.2, 12.6, 4.64], 50, 1.78); must(v > last - 0.25 && v < last + 0.35, `a jump at ${k.toFixed(1)} m`); last = v; } must(last === 1, 'walking up to it does not open the eyes');
  // (the white in the sun is held back: what is brighter stays brighter, however far the eyes are open)
  const t = x => { const q = Math.min(1, Math.max(0, x)); return q * q * (3 - 2 * q); }, held = (l, o) => l * o ** (1 - 0.8 * t(Math.log(l / 0.25) / Math.log(1.1 / 0.25))); for (let l = 0.1; l < 1.5; l *= 1.01) must(held(l * 1.01, 3.2) >= held(l, 3.2), `at ${l.toFixed(2)} brighter turns darker`);
  return `${on.length} views of the wall, ${off.length} others`;
});
test('before the tower\'s wall in the sun the eyes close, slowly, and nowhere else', () => {
  const D = Math.PI / 180, DT = 1 / 60, d = new THREE.Vector3(), E = place.exposure, AT = [1.93, 5.21], of = (eye, at, fov, wide) => { const c = new THREE.PerspectiveCamera(fov, wide, 0.05, 100); c.position.set(...eye); c.lookAt(...at); c.updateMatrixWorld(); const ray = (x, y) => d.set(x, y, 0.5).unproject(c).sub(c.position).normalize(), sun = place.sun.dir; return [dazzle(sunlit(c.position, ray, sun)), share(c.position, before(c.position, ray, sun))]; };
  // (3118 and 3173, where the tower stands small in the picture; the stickers, 3177 to 3179; then two views of the white wall in the sun)
  const none = [[[51.387, 8.956, -28.295], [46.544, 8.731, -27.071], 56, 1.33], [[28.152, 9.867, 8.378], [27.169, 10.02, 8.275], 70.8, 0.75], [[6.016, 12.524, 4.042], [5.457, 12.589, 4.868], 70, 0.75], [[5.934, 12.581, 3.991], [5.035, 12.749, 4.395], 70.2, 0.75], [[7.078, 12.455, 4.026], [6.286, 12.455, 4.636], 70.1, 0.75]].map(v => of(...v)[0]), full = [[[4.5, 11.8, 9.5], [1.93, 12.6, 5.21], 55, 1.6], [[1, 11.6, 10], [1.93, 12.4, 5.21], 55, 1.6]].map(v => of(...v)[0]);
  must(none.every(v => v === 0), `where it is not to: ${none}`); must(full.every(v => v > 0.9), `before the wall: ${full}`);
  // (and nothing of it along the way that is led, looking ahead and at the end at the wall)
  const by = place.ways.lighthouse.by; for (let i = 9; i < by.length - 1; i++) for (let k = 0; k < 1; k += 0.1) { const p = by[i].map((v, j) => v + (by[i + 1][j] - v) * k), q = by[i + 1], e = [p[0], 11.8, -p[1]], v = of(e, [e[0] + q[0] - by[i][0], 11.6, e[2] - q[1] + by[i][1]], 55, 1.78)[0]; must(v < 0.02, `on the way at ${p.map(v => v.toFixed(1))}: ${v}`); }
  // from the stickers round the south-east corner into the sun and back, and round the other side, looking at the tower or half along it
  let most = 0, opens = 0; for (const [R, V, turn] of [[4.2, 1.4, 0], [4.2, 1.4, 60], [7, 3, 0]]) for (const [a, b] of [[60, 170], [170, 60], [270, 200]]) {
    const S = createSoft(), out = [], w = Math.sign(b - a); let more = Math.log(E.wall), asked = 0; for (let t = 0; t < Math.abs(b - a) * D * R / V + 20; t += DT) { const p = (a + w * Math.min(Math.abs(b - a), t * V / R / D)) * D, e = [AT[0] + R * Math.sin(p), 12, AT[1] - R * Math.cos(p)], h = turn * D * w, x = AT[0] - e[0], z = AT[1] - e[2], [g, sh] = of(e, [e[0] + x * Math.cos(h) - z * Math.sin(h), 12.8, e[2] + x * Math.sin(h) + z * Math.cos(h)], 55, 1.6);
      more += (Math.log(E.wall) * sh - more) * (1 - Math.exp(-DT / 0.5)); const f = Math.min(1.35, 0.95 * Math.exp(more)); asked = f ** (1 - g) * E.white ** g; out.push(S.step(asked, g, { x: e[0], z: e[2] }, DT, more)); }
    out.forEach((v, i) => { if (i >= 120) { most = Math.max(most, 1 - v / out[i - 120]); opens = Math.max(opens, v / out[i - 120] - 1); } }); must(Math.abs(out.at(-1) / asked - 1) < 0.005 && (turn || R > 6 || (b === 60 ? asked > 1.3 : asked < E.white * 1.06)), `ends at ${out.at(-1)}, asked for ${asked}`); }
  must(most < 0.2 && opens < 0.1, `in two seconds the eyes close by ${most.toFixed(2)}, open by ${opens.toFixed(2)}`); return `down to ${E.white}; in two seconds round the corner they close by ${most.toFixed(3)} at most, open by ${opens.toFixed(3)}`;
});
test('the page aims at 60 pictures a second by its sharpness, and settles', () => {
  // (the card says 13.5 ms at least, whatever it has to do, as the measured one does: it slows itself down)
  // a screen of 60 a second and a card that needs `fixed` + `per` x ratio^2 ms: a picture is shown at the first beat after the card is done with it, and two may be under way
  const run = (R, ratio, [fixed, per], s, brain = 0) => { let t = 0, free = 0, shown = 0, last = 0, n = 0; const seen = []; while (t < s * 1000) { const ms = t - last; last = t; const r = R.picture(ms, ratio); if (r !== ratio) seen.push(r); ratio = r;
    const cost = fixed + per * r * r, from = Math.max(t, free); free = from + cost; R.card(Math.max(cost, 13.5), r); n++; shown = Math.max(shown + 1000 / 60, Math.ceil(Math.max(free - 1000 / 60, t + brain) / (1000 / 60) - 1e-9) * 1000 / 60); t = shown; } return { ratio, seen, rate: n / s }; };
  const R = createRatio({ most: 1.5 }); let r = R.begin(1.5), at = {}; const go = (name, card, s, brain) => { at[name] = run(R, r, card, s, brain); r = at[name].ratio; };
  go('start', [2, 5], 20); must(!at.start.seen.length, `an easy view lost sharpness: ${at.start.seen}`);
  go('edge', [3, 13.5], 60); must(at.edge.rate > 58 && r < 1.5 && r >= 0.75 && at.edge.seen.length <= 6, `at the slab's edge ${at.edge.rate.toFixed(1)} a second, ${at.edge.seen}`); const edge = r;
  R.moved(); go('soon', [2, 5], 24); must(r >= 1.25, `24 s after the edge only ${r}`);
  go('back', [2, 5], 80); must(r === 1.5, `not sharp again: ${r}`);
  go('processor', [2, 5], 20, 25); must(!at.processor.seen.length, `a slow processor took the sharpness: ${at.processor.seen}`);
  go('heavy', [10, 22], 60); must(r >= 0.75 && at.heavy.rate > 29 && at.heavy.seen.length <= 3, `a slow card: ${at.heavy.rate.toFixed(1)} a second, ${at.heavy.seen}`);
  must(firstRatio([{ ratio: 0.75, ms: 6 }, { ratio: 1, ms: 9.5 }], { most: 1.5 }) === 1.25, 'two sizes measured'); return `sharp 1.5 at the start, ${edge} at the edge at ${at.edge.rate.toFixed(0)} a second, back to 1.5; a card twice as slow ${r} at ${at.heavy.rate.toFixed(0)}`;
});
if (process.env.PYTHON) test('the baking tools\' copy of the curve (tools/tone.py)', () => execFileSync(process.env.PYTHON, [root + 'tools/tone.py'], { encoding: 'utf8' }).trim().split('\n').at(-1));
test('nothing private in the repository: no pictures but those of README and docs, no paths of a machine', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).trim().split('\n'), bad = [];
  for (const f of files) { if (/\.(jpe?g|png|webp|heic|mov|mp4|dng|laz|las|npy|npz|ktx2|bin)$/i.test(f)) { if (!/^(media|docs)\/[\w-]+\.jpg$/.test(f)) bad.push(f); } else if (/\/(Users|Volumes|home)\/\w/.test(read(f)) ) bad.push(`${f}: a path`); }
  must(!bad.length, bad.join(', ')); return `${files.length} files`;
});
if (existsSync(root + 'web/public/data')) test('every picture the page may load is a multiple of four wide and high, as the card asks', () => {   // (a small first file cut out of a large one can miss it: the card then refuses all that is drawn with it until the large one comes)
  const files = [], bad = []; for (const d of readdirSync(root + 'web/public/data')) { const at = root + 'web/public/data/' + d; if (statSync(at).isDirectory()) for (const f of readdirSync(at)) if (f.endsWith('.ktx2')) files.push([`${d}/${f}`, `${at}/${f}`]); }
  for (const [name, f] of files) { if (!existsSync(f)) continue; const h = Buffer.alloc(28), k = openSync(f, 'r'); readSync(k, h, 0, 28, 0); closeSync(k); const w = h.readUInt32LE(20), t = h.readUInt32LE(24); if (w % 4 || t % 4) bad.push(`${name}: ${w} x ${t}`); }
  must(!bad.length, bad.join(', ')); return `${files.length} pictures`;
});
test('every script can be read, and none assigns to a constant', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '*.js', '*.mjs'], { cwd: root, encoding: 'utf8' }).trim().split('\n'), bad = [];
  for (const f of files) { try { for (const w of transformSync(read(f), { loader: 'js', logLevel: 'silent' }).warnings) bad.push(`${f}:${w.location?.line}: ${w.text}`); } catch (e) { bad.push(`${f}: ${e.message.split('\n').slice(0, 2).join(' ')}`); } }
  must(!bad.length, bad.join('; ')); return `${files.length} files`;
});
test('the still of the start is cut like the page at every shape of window', () => {
  const css = read('web/src/style.css'), walk = read('web/src/place/walk.js'), tan = d => Math.tan(d * Math.PI / 360), rule = [[/#first \{[^}]*height: ([\d.]+)dvh/, 50], [/1499\/1000\) \{ #first \{ height: ([\d.]+)dvh/, 54], [/ 999\/1000\) \{ #first \{ height: ([\d.]+)dvh/, 62]];
  must(/still \? 62 : wide >= 1\.5 \? 50 : wide >= 1 \? 54 : 62/.test(walk), 'the page\'s lens is another now (place/walk.js, lens)');
  const off = Math.max(...rule.map(([r, d]) => Math.abs(+css.match(r)?.[1] / 100 / (tan(62) / tan(d)) - 1))); must(off < 1e-3, `${off} off`);
  const widest = tan(62) * 2560 / 1374 / tan(50); must(widest > 21 / 9, `too narrow for 21:9: ${widest}`); return `size within ${(100 * off).toFixed(3)} %, wide enough up to ${widest.toFixed(2)} : 1`;
});
const order = await (async () => {
  const said = [], load = one => { said.push(one); return new Promise(ok => setTimeout(ok, 4, one)); }, put = async one => { said.push(one.toUpperCase()); }, opts = { most: 2, pause: 1 };
  const slow = inTurn([...'abcdef'], load, put, opts); await new Promise(r => setTimeout(r, 1)); const quick = inTurn(['x', 'y'], load, put, { ...opts, urgent: true }), broken = inTurn(['z'], async () => { throw Error('gone'); }, put, { ...opts, urgent: true }).catch(e => e.message); await Promise.all([slow, quick]); return { said: said.join(''), broken: await broken };
})();
const poor = await (async () => {
  let went = ''; const real = line.net, tries = {}, began = [], body = (n, all) => new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(n).fill(7)); c.close(); } }), { headers: { 'content-length': String(all) } }), sleep = ms => new Promise(ok => setTimeout(ok, ms));
  line.net = async (u, how) => { const n = tries[u] = (tries[u] ?? 0) + 1; began.push(u); if (u === 'gone') return new Response('no', { status: 404 }); if (n === 1) { if (u === 'dropped') throw new TypeError('dropped'); if (u === 'half') return body(5, 10); if (u === 'on') { const r = body(4, 10); r.headers.set('etag', '"1"'); return r; } if (u === 'busy') return new Response('', { status: 503 }); } if (u === 'wall') { await sleep(60); began.push('wall there'); } if (how?.headers?.Range) { went = how.headers.Range; return new Response(new Uint8Array(6), { status: 206, headers: { 'content-range': 'bytes 4-9/10' } }); } return body(10, 10); };
  const size = r => r.arrayBuffer().then(b => b.byteLength), got = await Promise.all(['dropped', 'half', 'busy', 'on'].map(u => get(u).then(size))), gone = (await get('gone')).status, wall = get('wall', { urgent: true }), later = get('later').then(size); await wall; await later; const early = began.indexOf('later') < began.indexOf('wall there');
  const list = await inTurn(['a', 'z', 'b'], async x => { if (x === 'z') throw Error('bad'); return x; }, async x => { began.push(`put ${x}`); }, { pause: 1 }).catch(e => e.message); line.net = real; return { got, went, tries, gone, early, missing: line.missing.length, list, put: began.filter(x => /^put/.test(x)).join() };
})();
test('a file that is dropped, broken off or refused for now is asked for again, and what is urgent goes first', () => {
  must(poor.got.every(n => n === 10) && ['dropped', 'half', 'busy'].every(u => poor.tries[u] === 2), JSON.stringify(poor)); must(poor.went === 'bytes=4-', 'one that broke off is not gone on with'); must(poor.gone === 404 && poor.tries.gone === 1, 'a 404 is an answer'); must(!poor.early && !poor.missing, 'the urgent one did not go first'); must(poor.list === 'bad' && poor.put === 'put a,put b', `one that fails held up the others: ${poor.put}`); return 'each at the second try; 404 taken as an answer; one of a list that fails holds up no other';
});
test('what is wanted at once overtakes what is still to come, and everything comes in its turn', () => {
  const { said, broken } = order; must(broken === 'gone', 'a failure is not told'); must(said.replace(/[^A-Z]/g, '').replace(/[XY]/g, '') === 'ABCDEF' && /X.*Y/.test(said), said); must(said.indexOf('Y') < said.indexOf('d') && /^ab/.test(said), said); return said;
});
const coming = await (async () => {
  const wait = () => new Promise(r => setTimeout(r, 60)), tried = async lean => {
    let tick; const said = [], camera = { position: { x: 100, y: 2, z: 0 } }, near = nearby({ camera, onFrame: f => { tick = f; } }, { lean }), box = { min: [0, 0, -5], max: [10, 3, 5] }, at = async x => { camera.position.x = x; for (let i = 0; i < 3; i++) tick(0.25); await wait(); };
    near.add({ box, load: async () => { said.push('comes'); }, letGo: () => { said.push('goes'); } }); near.add({ box, within: 5, load: async () => { said.push('close'); } }); const was = console.error; console.error = () => {}; let fails = 0; near.add({ box, load: async () => { if (!fails++) throw Error('lost'); } });
    for (const x of [36, 34, 30, 50, 56, 34, 14, 100]) { await at(x); said.push(x); } tick(20); await at(34); console.error = was; return `${said.join(' ')}, ${fails} tries`;
  }; return [await tried(0), await tried(1)];
})();
test('what is needed close by comes when one comes near, once, and goes again on small devices only', () => {
  const [desk, phone] = coming; must(desk === '36 comes 34 30 50 56 34 close 14 100, 2 tries', desk); must(phone === '36 comes 34 30 50 goes 56 comes 34 close 14 goes 100 comes, 2 tries', phone); return 'within 25 m, away beyond 45';
});
if (existsSync(root + 'web/public/data/granite/granite.json')) test('every map of the ground is as large as it says, the small ones too', () => {
  const d = root + 'web/public/data/granite/', { maps } = json('web/public/data/granite/granite.json'), wrong = []; let n = 0;
  const cells = m => { const b = inflateSync(readFileSync(d + m.file)), [w, h] = m.size, many = w * h, at = (k, i, j) => { let s = 0; for (let q = 0, p = 2 * k * many + i * w; q <= j; q++, p++) s = (s + b[p] + (b[p + many] << 8)) & 65535; return s; }; n++; if (b.length !== many * 8) { wrong.push(`${m.file}: ${b.length} bytes, not ${w} x ${h} x 8`); return null; } return at; };
  const picture = (file, w, h, spare = 0) => { const b = readFileSync(d + file), W = b.readUInt32LE(20), H = b.readUInt32LE(24); n++; if (W !== w || Math.abs(H - h) > spare) wrong.push(`${file}: ${W} x ${H}, not ${w} x ${h}`); };
  for (const m of Object.values(maps)) {
    for (const q of [m, m.half, m.mid, m.small?.file && m.small]) if (q && statSync(d + q.file).size !== q.bytes) wrong.push(`${q.file}: ${statSync(d + q.file).size} bytes, not ${q.bytes}`);
    if (m.file.endsWith('.bin')) {   // (the cracks: four numbers of 16 bits a cell; the small map is a piece of the whole, so every crack in it is the whole one's at the same place)
      const all = cells(m), few = m.small && cells(m.small); if (!all || !few) continue; const [x, y] = [0, 1].map(k => Math.round((m.small.from[k] - m.from[k]) / m.step)), [w, h] = m.small.size; let seen = 0;
      for (let i = 5; i < h; i += 97) for (let j = 5; j < w; j += 89) if (few(3, i, j) & 255) { seen++; if ([0, 1, 2, 3].some(k => few(k, i, j) !== all(k, i + y, j + x))) { wrong.push(`${m.small.file}: another crack at ${j}, ${i} than in ${m.file}`); i = h; break; } } if (!seen) wrong.push(`${m.small.file}: no crack in it`); continue;
    }
    picture(m.file, ...m.size); for (const q of [m.half, m.mid]) if (q) picture(q.file, ...q.size);
    if (m.small) m.smallSize ? picture(m.small, ...m.smallSize) : picture(m.small, m.size[0] / 4, m.size[1] / 4, 2);   // (where no size is given the page takes a quarter: granite.js, soft.of; whole blocks of 4 points)
  }
  must(!wrong.length, wrong.join('; ')); return `${n} maps`;
});
if (existsSync(root + 'web/public/data/sea/water.json')) test('the solved water, the shore and the walking map are made for the calm sea of place.json', () => {   // (with other water the page stops with a word: place/water.js)
  const wrong = ['sea/water', 'sea/shore', 'walk/walk'].map(f => [f, json(`web/public/data/${f}.json`).sea]).filter(([, s]) => s !== place.sea); must(!wrong.length, wrong.map(([f, s]) => `${f}.json: ${s ?? 'none said'}, place.json: ${place.sea}`).join('; ')); return `${place.sea} m`;
});
if (existsSync(root + 'web/public/data/first/opening.webp')) test('the still of the start shows today\'s rock, light and waves', () => {
  const f = 'web/public/data/first/opening.json'; must(existsSync(root + f), 'it does not say what it was drawn from: node tools/first.mjs web/public/data/first/opening.webp'); const was = json(f), now = drawnFrom(root), old = Object.keys(now.sets).filter(k => now.sets[k] !== was.sets?.[k]); if (now.code !== was.code) old.push('the code that draws'); if (was.time !== begins(root)) old.push('the waves\' first instant');
  must(!old.length, `drawn before a change of: ${old.join(', ')} (node tools/first.mjs web/public/data/first/opening.webp)`); return `${Object.keys(now.sets).length} sets, waves at ${was.time} s`;
});
if (existsSync(root + 'web/public/data/lean.json')) test('the phones\' pictures are made from today\'s (tools/lean.py)', () => {
  const d = root + 'web/public/data/', { files } = JSON.parse(readFileSync(d + 'lean.json', 'utf8')), size = f => (existsSync(d + f) ? statSync(d + f).size : -1), old = Object.entries(files).filter(([f, m]) => size(f) !== m.of || size(m.file) !== m.bytes).map(([f]) => f);
  must(!old.length, `not of the picture there: ${old.join(', ')}`); return `${Object.keys(files).length} pictures`;
});
if (existsSync(root + 'web/public/data/rock/rock.json')) test('what comes before the first picture is packed from today\'s files (tools/start/make.py)', () => {
  const at = f => root + 'web/public/data/' + f, big = f => statSync(at(f)).size, R = json('web/public/data/rock/rock.json'), G = json('web/public/data/granite/granite.json'), S = json('web/public/data/sky/sky.json').detail, old = []; let n = 0;
  const one = (name, file, of, want) => { n++; if (!file || of !== want || !existsSync(at(file))) old.push(name); };
  for (const k of R.forms) { const M = json(`web/public/data/${k}/${k}.json`); one(k, M.coded && `${k}/${M.coded.file}`, M.coded?.of, `${M.made}/${big(`${k}/${M.file}`)}`); }
  for (const c of [G.maps.cracks, G.maps.cracks.small]) one(c.file, c.coded && `granite/${c.coded.file}`, c.coded?.of, `${G.made}/${big(`granite/${c.file}`)}`);
  for (const k of ['colour', 'crystals']) { const m = G.maps[k]; one(m.small, m.first && `granite/${m.first}`, m.firstOf, `${G.made}/${big(`granite/${m.small}`)}`); }
  for (const p of R.patches) { const m = p.textures.colour; one(m.small, m.first && `rock/${m.first}`, m.firstOf, `${R.made}/${big(`rock/${m.small}`)}`); }
  one(S.file, S.light && `sky/${S.light}`, S.lightOf, big(`sky/${S.file}`)); must(!old.length, `not there, or made before a change of: ${[...new Set(old)].join(', ')}`); return `${n} of them`;
});
if (existsSync(root + 'web/public/data/granite/granite.json')) test('the page reads the very same cracks and forms from the packed files as from the unpacked ones (tools/start/read.mjs)', () => { const r = spawnSync(process.execPath, ['--import', './tools/register.mjs', 'tools/start/read.mjs', root + 'web/public/data'], { cwd: root, encoding: 'utf8' }); must(r.status === 0, (r.stdout + r.stderr).trim().slice(-900)); return r.stdout.trim(); });
if (existsSync(root + 'web/public/data/rock/rock.json')) test('the stand-ins for ground that is still on its way are made from today\'s (tools/filling/make.mjs)', () => {
  const d = root + 'web/public/data/', raw = inflateRawSync(readFileSync(d + 'filling/filling.bin')), { of, pieces } = JSON.parse(raw.toString('utf8', 4, 4 + raw.readUInt32LE(0))), want = [...json('web/public/data/rock/rock.json').forms, 'beyond', 'lighthouse'], old = ['granite', ...want].filter(k => json(`web/public/data/${k}/${k}.json`).made !== of[k]), none = want.filter(k => !pieces.some(p => p.name === k));
  must(!none.length, `there is none for: ${none.join(', ')}`); must(!old.length, `made before a change of: ${old.join(', ')}`); const size = statSync(d + 'filling/filling.bin').size; must(size <= 400e3, `${size} bytes`); return `${pieces.length} of them, ${size} bytes`;
});
test('rain that comes before its programs are there breaks no picture, and leaves no ground black', () => { const r = spawnSync(process.execPath, ['--import', './tools/register.mjs', 'tools/copies.mjs'], { cwd: root, encoding: 'utf8' }); must(r.status === 0, (r.stdout + r.stderr).trim().slice(-900)); return 'three.js itself on a pretended card'; });
test('several things can be made ready for the card at the same time', () => { const r = spawnSync(process.execPath, ['--import', './tools/register.mjs', 'tools/together.mjs'], { cwd: root, encoding: 'utf8' }); must(r.status === 0, (r.stdout + r.stderr).trim().slice(-900)); return 'four at once, and one that breaks'; });
if (existsSync(root + 'web/public/data/rock/rock.json')) test('every shader program of the page can be written, and none takes more room for its variables than Safari gives', () => {
  const r = spawnSync(process.execPath, ['--import', './tools/register.mjs', 'tools/shaders.mjs'], { cwd: root, encoding: 'utf8' }), said = (r.stdout + r.stderr).trim();
  must(r.status === 0, said.slice(-1500)); return said.split('\n').at(-1);
});
if (existsSync(root + 'web/public/data/walk/walk.json')) {
  test('the walking map lies on today\'s rock', () => {
    const { of } = json('web/public/data/walk/walk.json'), old = ['rock', 'granite'].filter(k => existsSync(root + `web/public/data/${k}/${k}.json`) && json(`web/public/data/${k}/${k}.json`).made !== of?.[k]); must(!old.length, `made before a change of: ${old.join(', ')} (tools/floor.mjs, then tools/walk.py)`); return Object.entries(of).map(([k, m]) => `${k} of ${m}`).join(', ');
  });
  // (the whole of it: tools/roam.mjs with 2000 walks, tools/edge.mjs)
  for (const [name, file, ...more] of [['300 people let loose on the land', 'roam.mjs', '300'], ['up to the lighthouse\'s wall, by the button, by keys and by a click', 'wall.mjs'], ['the eyes over a rising sea, standing and looking round', 'rise.mjs'], ['along everything that stops one', 'edge.mjs']]) test(name, () => { const r = spawnSync(process.execPath, ['--import', './tools/register.mjs', `tools/${file}`, ...more], { cwd: root, encoding: 'utf8' }), said = (r.stdout + r.stderr).trim(); must(r.status === 0, said.slice(-1500)); return said.split('\n').at(-1); });
}
test('the rain is as heavy as it says, by its own drops', () => {
  // (what all drops together bring to the ground, from their sizes and speeds, against the rate they were made for: Marshall and Palmer's sizes with these speeds bring up to a fifth more)
  const sum = (f, n = 4000, top = 9) => { let s = 0; for (let i = 0; i < n; i++) { const D = (i + 0.5) / n * top; s += f(D) * top / n; } return s; }, N = (R, D) => spread(R).much * Math.exp(-spread(R).slope * D), said = [];
  for (const R of [1, 5, 10, MOST]) {
    const falls = 3.6e-3 * Math.PI / 6 * sum(D => N(R, D) * D ** 3 * speedOf(D)); must(falls > 0.9 * R && falls < 1.25 * R, `${R} mm an hour bring ${falls.toFixed(2)}`); said.push(`${R}: ${falls.toFixed(1)}`);
    const n = sum(D => (D > 1 ? N(R, D) * speedOf(D) : 0)); must(Math.abs(strikes(R, 1) / n - 1) < 0.01, `${strikes(R, 1).toFixed(0)} strikes by formula, ${n.toFixed(0)} counted`);
    const d = 2 * Math.PI / 4 * 1e-6 * sum(D => N(R, D) * D ** 2); must(Math.abs(dims(R) / d - 1) < 0.01, `dims by ${dims(R)}, counted ${d}`);
  }
  must(rateOf(HALF) === 0 && rateOf(0.2) === 0 && rateOf(1) === MOST && strikes(0) === 0 && dims(0) === 0, 'rain without rain'); return `mm an hour asked for: brought, ${said.join(', ')}; ${strikes(MOST, 1).toFixed(0)} drops over 1 mm on a square metre in a second at the most, ${(3.912 / dims(MOST) / 1000).toFixed(1)} km to see`;
});
test('clouds come before the rain, the rain goes before the clouds, the puddles last, and then all is as it was', () => {
  const DT = 1 / 60, L = createLaw(), at = {}; must(L.clear, 'not clear at first'); let t = 0;
  for (; t < 40; t += DT) { L.step(DT, 1); must(!(L.rate > 0 && L.clouds < 0.95), 'rain out of an open sky'); if (L.rate > 0) at.first ??= t; if (L.wet > 0.5) at.wet ??= t; if (L.pond > 0.5) at.pond ??= t; }
  must(L.rate === MOST && L.clouds === 1 && L.wet === 1, `after 40 s ${JSON.stringify(goals(1))} asked, ${JSON.stringify(L)}`); must(at.first < 6 && at.first < at.wet && at.wet < at.pond, `first drops ${at.first}, wet ${at.wet}, puddles ${at.pond}`);
  const end = {}; for (t = 0; t < 600 && !L.clear; t += DT) { L.step(DT, 0); if (!L.rate) end.rain ??= t; if (!L.clouds) end.clouds ??= t; if (L.wet < 0.1) end.wet ??= t; if (L.pond < 0.1) end.pond ??= t; }
  must(L.clear && end.rain < end.clouds && end.wet < end.pond, `${JSON.stringify(end)}`); for (const k of ['clouds', 'thick', 'rate', 'wet', 'pond']) must(L[k] === 0, `${k} is left at ${L[k]}`);
  const O = createLaw(); for (t = 0; t < 60; t += DT) O.step(DT, HALF); must(O.clouds === 1 && !O.rate && !O.wet && !O.pond && !O.thick, 'overcast is not dry'); O.force(1); O.force(0); must(O.clear, 'not clear after force(0)');
  return `first drops after ${at.first.toFixed(1)} s, rock wet after ${at.wet.toFixed(1)}, puddles half full after ${at.pond.toFixed(1)}; turned back: no drop after ${end.rain.toFixed(1)}, dry after ${end.wet.toFixed(0)}, all as it was after ${t.toFixed(0)}`;
});
const turned = await (async () => {
  const { createWeather } = await import('../web/src/place/weather.js'), { Vector3, Quaternion } = await import('three/webgpu'), frames = [], asked = [], made = {}, DT = 1 / 60;
  const app = { params: new URLSearchParams(), time: 0, camera: { position: new Vector3(), quaternion: new Quaternion() }, onFrame: f => frames.push(f) }, w = createWeather({ app }), need = (name, o) => w.before(() => { asked.push(name); return new Promise(ok => { made[name] = ok; }); }, o), run = async s => { for (let i = 0; i < s * 60; i++) { for (const f of frames) f(DT); if (i % 10 === 0) await new Promise(ok => setImmediate(ok)); } };
  await w.ready(); need('drops', { idle: true }); need('sky', { idle: true, sky: true }); need('map', { file: true }); await run(1); must(!asked.length && w.clear, 'something was asked for in the clear morning');
  w.set(1); await run(3); must(asked.join() === 'map,sky' && w.clear, `asked for ${asked}, clouds ${w.now.clouds} without the sky's part`);
  made.sky(); await run(30); must(asked.join() === 'map,sky,drops' && w.now.clouds === 1, `asked for ${asked}, clouds ${w.now.clouds}`); must(!w.now.rate && !w.now.thick && !w.now.wet, 'rain before its programs are there');
  made.map(); await run(1); must(!w.now.rate, 'rain before all is there'); made.drops(); await run(3); must(w.now.rate > 1, 'no rain though all is there');
  need('pools', { idle: true }); const was = w.now.rate; await run(1); must(asked.at(-1) === 'pools' && w.now.rate > was, 'what comes later holds the rain up'); let there = false; const all = w.ready().then(() => { there = true; }); await run(.5); must(!there, 'ready before the pools are'); made.pools(); await all;
  w.set(0); await run(400); must(w.clear, 'not clear again');
})().catch(e => e);
test('turned while the page still loads: the clouds wait for the sky\'s part alone, the rain for all of it, and what comes later holds up neither', () => { if (turned) throw turned; });
test('under clouds the light goes one way, and back to that morning\'s very numbers', () => {
  const tile = pattern(), sun = place.sun.dir, L = place.light, none = daylight(place, { clouds: 0, thick: 0 }, sunshine(tile, sun, 0, 0)); must(tile.length === N * N * 4, 'no tile');
  must(JSON.stringify([none.sun, none.from, none.sky, none.bounce, none.day]) === JSON.stringify([L.sun, L.from, L.sky, L.bounce, [1, 1, 1]]), 'a clear sky has another light');
  let last = 1; for (let c = 0; c <= 1.0001; c += 0.02) { const s = sunshine(tile, sun, Math.min(1, c), 0); must(s <= last + 0.03 && s >= 0, `the sun comes back at ${c.toFixed(2)}: ${last.toFixed(2)}, ${s.toFixed(2)}`); last = s; } must(last === 0 && sunshine(tile, sun, 1, 500) === 0, 'the sun shines through a closed deck');
  // (what drifts before the sun changes its light slowly)
  let most = 0; for (let t = 0; t < 600; t += 0.5) most = Math.max(most, 2 * Math.abs(sunshine(tile, sun, 0.5, t + 0.5) - sunshine(tile, sun, 0.5, t))); must(most < 0.08, `the sun's light changes by ${most.toFixed(3)} a second`);
  // (the nine numbers of an overcast sky against the sky itself: 1 + 2 sin of the height, the light on a level and on an upright face)
  const face = N => { let q = 0, all = 0; for (let e = 0.5; e < 90; e++) for (let b = 0; b < 360; b += 3) { const r = Math.PI / 180, d = [Math.cos(e * r) * Math.sin(b * r), Math.sin(e * r), Math.cos(e * r) * Math.cos(b * r)], c = d[0] * N[0] + d[1] * N[1] + d[2] * N[2]; if (c > 0) q += (1 + 2 * d[1]) * c * Math.cos(e * r); all += 0; } return q; }, level = face([0, 1, 0]), law = y => CIE[0] + CIE[2] * y + CIE[8] * y * y;
  must(Math.abs(law(1) - 1) < 0.01 && Math.abs(law(0) - 2 * face([1, 0, 0]) / level) < 0.02, `level ${law(1)}, upright ${law(0)}, by the sky ${2 * face([1, 0, 0]) / level}`);
  return `the sun goes from 1 to 0, by at most ${most.toFixed(3)} a second as the clouds drift at half cover; an upright face has ${(face([1, 0, 0]) / level).toFixed(3)} of a level one's light`;
});
test('the sliders keep the weather in the address, and nothing where the page opens by itself', () => {
  const home = 'http://localhost/peggys/?look=gully';
  const wild = kept(kept(home, 'rain', 0.86, 0), 'sea', 1, PHOTO); must(wild === `${home}&rain=0.86&sea=1`, wild); must(kept(kept(wild, 'rain', 0, 0), 'sea', PHOTO, PHOTO) === home, 'the address does not come back');
  must(named(PHOTO) === 'as in the photographs' && skyNamed(0) === 'clear' && skyNamed(0.5) === 'overcast' && skyNamed(1) === 'heavy rain', 'other words'); must(caught(0.42) === PHOTO && cleared(0.02) === 0 && cleared(0.04) === 0.04, 'it rests elsewhere');
  // (and it says what the sky is doing until it has done it: thrown to rain, thrown back)
  const L = createLaw(), said = k => { const all = []; for (let t = 0; t < 60; t += 1 / 60) { L.step(1 / 60, k); const w = doing(k, L); if (w !== all.at(-1)) all.push(w); } return all.join(' > '); }, there = said(1), back = said(0);
  must(there === 'clouds are coming in > it is raining > ' && back === 'the rain is passing > it is clearing up > ', `${there} | ${back}`); must(said(0.5) === 'clouds are coming in > ', 'other words for clouds alone');
  return `${wild.slice(home.length)}; ${there}| ${back}`;
});
if (existsSync(root + 'web/dist')) test('the built page holds no photograph and nothing of the review', () => {
  const walk = d => readdirSync(d).flatMap(n => statSync(`${d}/${n}`).isDirectory() ? walk(`${d}/${n}`) : [`${d}/${n}`]), files = walk(root + 'web/dist'), bad = files.filter(f => /\.(jpe?g|heic|mov|png)$/i.test(f) || (/\.(js|css|html)$/.test(f) && /\/review\/|createReview/.test(readFileSync(f, 'utf8'))));
  must(!bad.length, bad.join(', ')); return `${files.length} files`;
});
console.log(failed ? `${failed} of ${ran} failed` : `all ${ran} hold`); process.exit(failed ? 1 : 0);
