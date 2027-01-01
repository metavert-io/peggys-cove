// The rings that rain makes on water: a square of real water on the card, WIDE metres across and joined to itself at its rims, on which as many drops fall as the weather lets fall (shared/rain.js, strikes). Its waves spread, cross and die; whatever water lies in the rain
// tilts its surface by them: pools, puddles, the film on the rock, the sea near the viewer.
//   const rings = createRings(ctx) -> { slope(q, wide), rough(wide), U, ready(), running }     (ctx.rings, made before land and sea)
//   slope(q, wide)  vec2 node: how the surface leans at the place q (metres in the world, x and z), dy/dx and dy/dz. wide: how much of the water a picture point covers, m: what is smaller fades out. 0 where it does not rain
//   rough(wide)     float node: what is lost by that, as unevenness: the root of the mean square of the slopes a point covers but does not show. For the mirror's blur or its dullness
//   U.much          how high the rings are against what is made up here (1); a puddle's film a finger thin may multiply slope() by less
//   ready()         a promise: builds the programs beside the running pictures (nobody has to call it: it is called when the page is idle or the weather turned)
// Water a centimetre deep: waves whose crests are far apart run at the root of g h (.31 m/s), close ones faster, by the water's skin (h s / rho k^4): so the finest ripples run ahead of each ring, as one sees it in a puddle. Both are nature's numbers, and so are how many drops fall and how large they are;
// how high a drop's ring stands and how long it lives are chosen: it goes to a third in .2 s. At 25 mm an hour the slopes' root mean square is .11.
// It goes by the weather's own clock in steps of its own: the same second gives the same rings (a still can be made again); after a jump of the clock it begins anew LEAD earlier, by which time all that was before is gone.
import * as THREE from 'three/webgpu';
import { Fn, If, int, uint, ivec2, vec2, vec4, float, uniform, uniformArray, instancedArray, globalId, texture, textureStore, max, exp, log, hash, dot, select, sqrt, clamp, mix, fract, floor } from 'three/tsl';
import { strikes } from '../shared/rain.js';

const FIRST = 1, LEAD = 1.2, LEAST = 0.9, BLOCK = 8, DEPTH = 0.01, SKIN = 7.3e-5;   // (FIRST: mm an hour, chosen; LEAD: s; LEAST: mm, the smallest drop that makes a ring one could see; BLOCK: cells: in each step at most one drop to a square of so many; SKIN: s / rho of cold water, m^3/s^2)
export function createRings(ctx) {
  const { renderer } = ctx.app, small = (ctx.lean ?? 0) > 0, N = small ? 256 : 512, CELL = small ? 0.008 : 0.005, PER = small ? 120 : 180, WIDE = N * CELL;   // (phones: half as many cells each way, twice as wide)
  const U = { much: uniform(1.5), fall: uniform(0), size: uniform(1), dies: uniform(5), high: uniform(new THREE.Vector4(0.0055, 1.5, 0.0085, 0.0015)), step: uniform(0, 'uint'), left: uniform(1) };
  // (fall: how likely a drop falls into a square in one step; size: how the larger ones grow fewer, 1/mm; dies: 1/s; high: how high the crest is thrown by a drop 2 mm wide, m, by which power of its width; the thrown spot's reach, m, and how much of it goes with the width, m a mm)
  const h = instancedArray(N * N, 'float'), v = instancedArray(N * N, 'float'), out = new THREE.StorageTexture(N, N);
  out.type = THREE.HalfFloatType; out.format = THREE.RGBAFormat; out.colorSpace = THREE.NoColorSpace; out.wrapS = out.wrapT = THREE.RepeatWrapping; out.magFilter = THREE.LinearFilter; out.minFilter = THREE.LinearMipmapLinearFilter; out.generateMipmaps = true; out.anisotropy = 4;
  const cell = (x, y) => int(x).add(N).mod(N).add(int(y).add(N).mod(N).mul(N)), dt = 1 / PER, here = () => { const i = int(uint(globalId.x)), j = int(uint(globalId.y)); return [i.toVar(), j.toVar()]; };
  // how fast each place moves: pulled back by gravity where the surface is bent, and by its skin where that bend is bent
  const pull = Fn(() => {
    const [x, y] = here(), a = (i, j) => h.element(cell(x.add(i), y.add(j))), c = a(0, 0).toVar(), one = a(1, 0).add(a(-1, 0)).add(a(0, 1)).add(a(0, -1)).toVar(), two = a(1, 1).add(a(-1, 1)).add(a(1, -1)).add(a(-1, -1)).toVar(), far = a(2, 0).add(a(-2, 0)).add(a(0, 2)).add(a(0, -2)).toVar();
    const bend = one.sub(c.mul(4)).div(CELL ** 2), again = far.add(two.mul(2)).sub(one.mul(8)).add(c.mul(20)).div(CELL ** 4), at = cell(x, y).toVar(), u = v.element(at).toVar();
    u.addAssign(bend.mul(9.81 * DEPTH).sub(again.mul(SKIN * DEPTH)).mul(dt));
    // the drops of this step: the squares lie elsewhere in every step, or a drop could never fall on their borders
    const n = U.step.mul(7919).toVar(), shift = ivec2(int(hash(n.add(3)).mul(N)), int(hash(n.add(11)).mul(N))).toVar(), p = ivec2(x, y).add(shift).mod(N).toVar(), b = p.div(BLOCK).toVar(), of = s => hash(uint(b.y.mul(N / BLOCK).add(b.x)).mul(2654435).add(n.mul(31)).add(uint(s * 15487 + 11)));
    If(of(0).lessThan(U.fall), () => {
      const D = float(LEAST).sub(log(max(of(1), 1e-4)).div(U.size)).min(5).toVar(), reach = U.high.z.add(D.sub(2).mul(U.high.w)).max(CELL * 1.25).toVar(), at = vec2(of(2), of(3)).mul(3).add((BLOCK - 3) / 2).toVar(), r = vec2(p.sub(b.mul(BLOCK))).add(0.5).sub(at).mul(CELL).div(reach).toVar(), q = dot(r, r).toVar();
      // (a hollow with a wall round it, no water added: it swings back and sends its ring out)
      u.subAssign(q.oneMinus().mul(exp(q.negate())).mul(U.high.x).mul(D.div(2).pow(U.high.y)).mul(120));
    });
    v.element(at).assign(u);
  })().compute([N / 8, N / 8, 1], [8, 8, 1]);
  const go = Fn(() => { const at = int(globalId.x).add(int(globalId.y).mul(N)).toVar(); h.element(at).assign(h.element(at).add(v.element(at).mul(dt)).mul(U.left)); v.element(at).mulAssign(U.left); })().compute([N / 8, N / 8, 1], [8, 8, 1]);
  const still = Fn(() => { const at = int(globalId.x).add(int(globalId.y).mul(N)).toVar(); h.element(at).assign(0); v.element(at).assign(0); })().compute([N / 8, N / 8, 1], [8, 8, 1]);
  // r, g: the slopes; b: their square, so that a coarser copy still knows how uneven the water is that it has evened out; a: the height, mm
  const write = Fn(() => { const [x, y] = here(), a = (i, j) => h.element(cell(x.add(i), y.add(j))), s = vec2(a(1, 0).sub(a(-1, 0)), a(0, 1).sub(a(0, -1))).div(2 * CELL).toVar(); textureStore(out, ivec2(x, y), vec4(s, dot(s, s), a(0, 0).mul(1000))).toWriteOnly(); })().compute([N / 8, N / 8, 1], [8, 8, 1]);
  // Two layers of it, each with half of the drops, turned against each other and shifted: what they are together comes back nowhere near by.
  const LAYERS = [[0.6, 0.137, 0.71], [2.23, 0.533, 0.29]].map(([turn, x, y]) => [Math.cos(turn), Math.sin(turn), x, y]);
  const level = wide => log(max(wide.div(CELL), 1)).div(Math.LN2);
  const slope = Fn(([q, wide]) => { const s = vec2(0).toVar(), l = level(wide).toVar(); for (const [c, d, x, y] of LAYERS) { const t = texture(out, vec2(q.x.mul(c).add(q.y.mul(d)), q.y.mul(c).sub(q.x.mul(d))).div(WIDE).add(vec2(x, y))).level(l).xy; s.addAssign(vec2(t.x.mul(c).sub(t.y.mul(d)), t.x.mul(d).add(t.y.mul(c)))); } return s.mul(U.much); });
  // (the coarsest copy but two holds the mean of the squares all over the patch; how much of it a point still shows by itself: KEPT, by the width of what makes most of the slope)
  const KEPT = 0.0125, rough = Fn(([wide]) => texture(out, vec2(0.5)).level(Math.log2(N)).z.mul(2).mul(float(1).sub(float(1).div(wide.div(KEPT).pow(2.5).add(1)))).max(0).sqrt().mul(U.much));
  let last = -1, rain = 0, built = false, there = false, wetUntil = -1, making = null;   // (there: the programs are. three.js takes a program that is still being built for one it can use, and the picture ends with an error: weather.force() on a page that is running asks that early)
  const steps = (from, to) => { for (let n = from; n < to; n++) { U.step.value = n >>> 0; renderer.compute(pull); renderer.compute(go); } };
  const rings = {
    slope, rough, U, map: out, wide: WIDE, cell: CELL, get running() { return last >= 0; },
    ready: () => (making ??= (async () => { await renderer.compileComputeAsync([still, pull, go, write]); there = true; if (built) return; built = true; U.fall.value = 0; U.step.value = 0; renderer.compute([still, pull, go, write]); })()),
    /** The water as it is at the weather's own second t, rain R mm an hour. */
    to(t, R) {
      if (!there) { rings.ready(); return; }
      const n = Math.max(0, Math.round(t * PER)); if (n === last && R === rain) return; const much = strikes(R, LEAST) / 2, at = 2.5;
      U.fall.value = Math.min(1, much * (BLOCK * CELL) ** 2 / PER); U.size.value = much > 0 ? Math.log(2 * much / Math.max(strikes(R, at), 1e-9)) / (at - LEAST) : 1; U.left.value = Math.exp(-U.dies.value / PER);
      if (last < 0 || n < last || n - last > PER * 0.25 || n === last) { built = true; last = R < FIRST && ctx.stop == null ? Math.max(0, n - 1) : Math.max(0, n - Math.round(LEAD * PER)); renderer.compute(still); }   // (a jump, a picture that took a quarter of a second, or other weather at the same second; FIRST: where it only begins to rain there are no rings to catch up with, and 216 steps in one picture would be seen)
      steps(last, n); last = n; rain = R; renderer.compute(write);
    },
  };
  ctx.app.onFrame(() => {
    const W = ctx.weather, t = W.U.time.value, R = W.now.rate; if (R > 0) wetUntil = t + LEAD; else if (last < 0) return;
    if (R > 0 || t < wetUntil && t >= last / PER - 0.1) rings.to(t, R); else { last = -1; renderer.compute([still, write]); }
  });
  return rings;
}
