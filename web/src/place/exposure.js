// How far the eyes open. A phone opens up where little light comes back from what it looks at, and so do eyes: fourteen photographs of that morning (3118 to 3209, their exposures from 1 to 4.3 times the start's) follow the brightness
// round the middle of the page's own picture to the power -.76 (likeness .94, middle miss .2 of a doubling: MEASURED). So the page looks at its last picture four times a second and opens or closes accordingly: land, buildings and pools by
// the whole factor, sky and sea by its square root (shell/app.js; chosen, as the phone holds its sky back). At the start it is exactly 1.
//   place.exposure: strength (1: as the phone, 0: never), power, centre (the start's own brightness, measured in the page), least, most, still, opens, closes (chosen)
//   Before the lighthouse's shaded wall with the stickers it opens `wall` times farther (shell/before.js), in and out within about 1.5 s: there the phone opened farther than its rule elsewhere, for white paint in the shade is to look white
//     (needed: 1.4 to 1.8 times at 3177 to 3179, MEASURED; one number, so chosen).
//   With the sun in the picture it may close farther than `least`, down to `sun` (chosen among .8, .65 and .53 beside 3180 and 3186), for there the phone did; the limit moves within about 1.5 s as the sun comes in or goes out. What the picture asks for decides as before: a sun behind a rock closes nothing.
//   It is calm (shell/calm.js): nothing moves until the picture asks for `still` more or less than it has (an eighth: with a tenth it turned round twice as often on the walk to the lighthouse), and then it takes about `opens` or `closes` seconds; while one's look sweeps round it hardly opens.
//   While one walks another rule holds (shell/calm.js, `walk`): the whole picture and not its middle, the sky counted by `sky` of a point and what is paler than `pale` (the root of its brightness) no paler than that, so that neither a strip of sky nor sunlit stones close to the
//     way move it; centre: so that on the way to the lighthouse it asks on the average for as much as the middle does, MEASURED on a recorded way; least, most, lag, band, back, pace, home: chosen.
//   Under clouds nothing dazzles and no wall lies in the shade (ctx.eyes.sun, 1 in the sun, 0 under a closed deck), and a rainy day may stay darker than a clear one (ctx.eyes.day): place/daylight.js
//   URL: ?exposure=0 without it, ?exposure=<strength>.
//   createExposure(ctx) -> { factor(), wants(), moving(), centre(), settle() -> a promise: measured and moved at once, for stills }
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, ivec2, dot, exp, max, min, normalize, sqrt, step, texture, uniform, uv } from 'three/tsl';
import { asks, asksAll, createCalm, createLimit, within } from '../shell/calm.js';
import { before, createSoft, dazzle, share, sunlit } from '../shell/before.js';

const WIDE = 64, HIGH = 40, MID = 0.4, EVERY = 0.25, HOME = [0.8, 6];   // (points of the small picture; how wide the bell round the middle is, in half pictures x 2; s)
export function createExposure(ctx) {
  const { app } = ctx, { renderer: R, scenePass } = app, asked = app.params.get('exposure'), E = { ...ctx.place.exposure, ...(asked === null ? {} : { strength: +asked }) }, U = app.U.open, calm = createCalm(E); let seen = E.centre, whole = E.walk.centre, since = 0, busy = false, limit = createLimit(E), now = E;
  // (at the start's own place and look it stays at 1, whatever white water comes by: HOME, metres and degrees)
  const S = ctx.place.looks.start, D = Math.PI / 180, ahead = new THREE.Vector3(), was = new THREE.Vector3(), first = new THREE.Vector3(Math.sin(S.bearing * D) * Math.cos(S.pitch * D), Math.sin(S.pitch * D), -Math.cos(S.bearing * D) * Math.cos(S.pitch * D));
  const S_ = ctx.eyes ?? { sun: 1, day: 1 }, home = () => ctx.viewer && ctx.viewer.away() < HOME[0] && ahead.dot(first) > Math.cos(HOME[1] * D), ask = () => { app.camera.getWorldDirection(ahead); return home() ? 0 : asks(seen / S_.day, now); };
  // (whether one walks: faster than .25 m/s over the ground, or led by the page, which looks round before it sets off; and until STAND seconds after; STAND chosen)
  // (whoever was led keeps the walker's eyes on arrival, while the page turns the look to the place itself, and then until they turn or go themselves: nothing gets darker or lighter of itself there)
  const STAND = 0.8, stood = new THREE.Vector3(NaN), end = new THREE.Vector3(), there = new THREE.Vector3(); let still = 9, led = false; const going = dt => {
    const p = app.camera.position, v = Math.hypot(p.x - stood.x, p.z - stood.z) / Math.max(dt, 1e-3); stood.copy(p); if (ctx.viewer?.leading?.() || (led && ctx.viewer?.led?.())) { led = true; end.copy(ahead); there.copy(p); } else if (led && (end.angleTo(ahead) > 0.14 || there.distanceTo(p) > 0.5)) led = false;
    still = (v > 0.25 && v < 30) || led ? 0 : still + dt; return still < STAND; };
  // how far the sun stands in the picture
  const to = new THREE.Vector3(), sunny = () => { const c = app.camera; to.set(...ctx.place.sun.dir).transformDirection(c.matrixWorldInverse); if (to.z >= 0) return 0; const h = Math.tan(c.fov * D / 2); return within(to.x / to.z / (h * c.aspect), to.y / to.z / h); };
  const d = new THREE.Vector3(), eyes = app.camera.position, ray = (x, y) => d.set(x, y, 0.5).unproject(app.camera).sub(eyes).normalize(), wall = () => (ctx.lighthouse && Math.hypot(eyes.x, eyes.z) < 20 ? Math.log(E.wall) * S_.sun * Math.min(1, E.strength) * share(eyes, before(eyes, ray, ctx.place.sun.dir)) : 0); let more = 0, slow = false;
  // (the way that is led ends before the shaded wall: from 13 m before the tower's axis to 5 m the eyes are asked for more and more of what that wall wants; chosen)
  // (NEAR: how far the eyes open at most for one who stands before the tower, within so many metres of its walls, and from where on they are as free as anywhere: the plaque is black and the stickers are dark, and the white between them is to stay
  // as white as the photographs show it: 3177 to 3179, 132 to 151, 152 to 172, 179 to 202. MEASURED on the page: 144 165 194 at 1.21. Chosen)
  const NEAR = [1.35, 6, 10], cap = () => { const d = ctx.close?.distance() ?? 99, t = Math.min(1, Math.max(0, (d - NEAR[1]) / (NEAR[2] - NEAR[1]))), k = t * t * (3 - 2 * t); return Math.min(E.most, NEAR[0]) ** (1 - k) * E.most ** k; };
  // (ARM: whoever stands nearer to that wall than so many metres has it in the whole view: there the eyes hold as while one walks, and a dark sticker or the plaque in the middle doesn't open them wide; chosen)
  const ARM = 1.3;
  const soon = () => { const d = Math.hypot(eyes.x - 1.93, eyes.z - 5.21); return !ctx.lighthouse || d > 13 ? 0 : ctx.viewer?.leading?.() ? Math.log(E.wall) * S_.sun * Math.min(1, E.strength) * Math.min(1, (13 - d) / 8) : d < 5 ? more : 0; };
  // (before the tower's wall in the sun, white and in the middle of the view, the eyes close to E.white, however dark the rest is: shell/before.js, dazzle. There and until that is over they move by at most SOFT, a logarithm a second)
  const soft = createSoft(), glare = () => (ctx.lighthouse && Math.hypot(eyes.x, eyes.z) < 40 ? dazzle(sunlit(eyes, ray, ctx.place.sun.dir)) * S_.sun * Math.min(1, E.strength) : 0), held = (f, g) => (f > E.white ? f ** (1 - g) * E.white ** g : f);
  const target = new THREE.RenderTarget(WIDE, HIGH, { depthBuffer: false }), m = new THREE.MeshBasicNodeMaterial(), quad = new THREE.QuadMesh(m), picture = scenePass.getTextureNode('output'); target.texture.colorSpace = THREE.NoColorSpace;
  // (where the sky is seen it counts as it was before its own picture came: that one is darker towards the sun, and the land's light is not to change for it. sideways, upwards: half the picture's width and height at one metre)
  const view = { right: uniform(new THREE.Vector3()), up: uniform(new THREE.Vector3()), ahead: uniform(new THREE.Vector3()) }, depth = scenePass.getTextureNode('depth'), aim = () => { const c = app.camera, e = c.matrixWorld.elements, h = Math.tan(c.fov * D / 2); view.right.value.set(e[0], e[1], e[2]).multiplyScalar(h * c.aspect); view.up.value.set(e[4], e[5], e[6]).multiplyScalar(h); view.ahead.value.set(-e[8], -e[9], -e[10]); };
  // (sixteen looks to a point of the small picture; the root of the brightness, so that a bright spot does not outweigh the rest)
  m.fragmentNode = Fn(() => { const s = vec3(0).toVar(); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const p = uv().add(vec2((i - 1.5) / 4 / WIDE, (j - 1.5) / 4 / HIGH)).toVar(), c = picture.sample(p).toVar(), far = step(depth.load(ivec2(p.mul(vec2(depth.size(0))))).r, 0.08 / 4400).mul(step(0.99, c.a)), d = normalize(view.ahead.add(view.right.mul(p.x.mul(2).sub(1))).add(view.up.mul(p.y.mul(-2).add(1)))); s.y.addAssign(far); s.x.addAssign(sqrt(min(max(dot(c.rgb.div(exp((ctx.sky?.over?.(d) ?? vec3(0)).mul(far))), vec3(0.2126, 0.7152, 0.0722)), 0), 1))); } return vec4(s.x.div(16), s.y.div(16), 0, 1); })();
  const look = async () => {
    aim(); const was = R.getRenderTarget(), mrt = R.getMRT(); R.setRenderTarget(target); R.setMRT(null); quad.render(R); R.setRenderTarget(was); R.setMRT(mrt);
    const a = await R.readRenderTargetPixelsAsync(target, 0, 0, WIDE, HIGH); let sum = 0, all = 0; for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) { const u = ((x + 0.5) / WIDE - 0.5) / MID, v = ((y + 0.5) / HIGH - 0.5) / MID, k = Math.exp(-(u * u + v * v) / 2); sum += a[(y * WIDE + x) * 4] / 255 * k; all += k; }
    const middle = (sum / all) ** 2; let more = 0, of = 0; for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) { const i = (y * WIDE + x) * 4, u = (x + 0.5) / WIDE - 0.5, v = (y + 0.5) / HIGH - 0.5, k = Math.exp(-(u * u + v * v) / 2) * (1 - (1 - E.walk.sky) * a[i + 1] / 255); more += Math.min(a[i] / 255, E.walk.pale) * k; of += k; } return [middle, (more / of) ** 2];
  };
  // (how fast the land's own lift by place, app.U.land, changes: calm.js, drift)
  let lift = null, drift = 0; const drifts = dt => { const l = Math.log(app.U.land?.value ?? 1), v = lift === null || dt < 1e-4 ? 0 : (l - lift) / dt; lift = l; return (drift += (Math.min(0.2, Math.max(-0.2, v)) - drift) * (1 - Math.exp(-dt / 0.1))); };
  if (E.strength) app.onFrame(dt => {
    if ((since += dt) >= EVERY && !busy && app.drawn) { since = 0; busy = true; look().then(c => { [seen, whole] = c; }).catch(e => console.error(e)).finally(() => { busy = false; }); }
    now = limit.step(sunny() * S_.sun, Math.min(dt, 0.1)); const a = ask(), turned = was.lengthSq() ? was.angleTo(ahead) / D / Math.max(dt, 1e-3) : 0; was.copy(ahead); const w = wall(); const walks = going(dt) || (w > 0 && ctx.close?.distance() < ARM), T = Math.min(dt, 0.1), to = led ? Math.max(w, soon()) : w, had = more;
    // (led by the page the eyes open for the shaded wall as slowly as for all else on that way, `pace` a second, and begin before one is there; so also back, if one leaves the way before that is done. Whoever steps up to it by themselves: within half a second or so)
    if (led) slow = true; else if (Math.abs(to - more) < 0.003) slow = false;
    more = slow ? more + Math.sign(to - more) * Math.min(Math.abs(to - more), E.walk.pace * T) : Math.abs(to - more) < 0.003 ? to : more + (to - more) * (1 - Math.exp(-T / 0.5));
    const g = glare(); U.value = soft.step(held(Math.min(cap(), calm.step(a, T, turned, walks ? (home() ? 0 : asksAll(whole / S_.day, E)) : null, drifts(dt) + (dt > 1e-4 ? (more - had) / dt : 0)) * Math.exp(more)), g), g, eyes, T, more);
  });
  return { E, factor: () => U.value, wants: () => Math.exp(ask()), moving: () => calm.moving, centre: () => seen, whole: () => whole, async settle() { if (E.strength) { [seen, whole] = await look(); more = wall(); app.camera.updateMatrixWorld(); now = limit.still(sunny() * S_.sun); U.value = soft.still(held(Math.min(cap(), calm.still(ask()) * Math.exp(more)), glare())); } return U.value; } };
}
