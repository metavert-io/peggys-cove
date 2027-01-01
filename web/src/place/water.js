// The moving water, solved while one looks: the outer sea on 1 m cells with that morning's swell let in along its south and west edges, and inside it the water on the rocks on 25 cm cells, drawn to the
// outer sea in a band along its own open edges (one way). Both are daedala/solvers/swe on three.js's own device, so the pictures below read the solver's numbers where they lie, with no way through the processor.
//   const water = await createWater(ctx) -> { shape(en), beyond(en), lies(en), rock(en) (what they give: see there), step(dt), to(t, each), again(), now, share(en), wide(en), M }
// Places are (east, north) in metres, level over calm water (ctx.place.sea); in the page x is east and z is south.
// sea/water.json, water.bin (tools/water): the beds, the swell as a list of waves, and the state at the start, a moment before a good surge, so that the sea is in motion from the first picture on.
// What a picture reads is made once a picture by skin(): the level carried on a little way under the rock, so that the rock's own shape cuts the water off and not the edge of a cell; its slope; the flow;
// how old the foam is that lies there (4 boiling, 3 a thick sheet, 2 a net, 1 the last lace, 0 none), carried by the water; the haze of fine bubbles under it; how wet the rock is.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, step as from, int, vec2, vec3, vec4, ivec2, float, uniform, instancedArray, instanceIndex, textureStore, texture, max, min, clamp, mix, select, sqrt, exp, cos, sin, length, floor, fract, smoothstep, abs } from 'three/tsl';
import { ask } from '../shared/ask.js';
import { createSWE, checkSWE } from 'daedala/solvers/swe';

const GALE = 36, G = 9.81, DISP = { split: true }, DRY = 1e-3;

// A cubic B-spline through a picture's points by four looks between them: where they look (the nearer two, the farther two), and how much the nearer count. Functions of their own in the program, for what they work with then takes
// no room among the module-wide variables, of which Safari allows 8192 bytes. (Only functions that read no picture and no number from outside can be: three.js writes them once for all programs.)
const weigh = p => { const f = fract(p).toVar(), f2 = f.mul(f).toVar(), f3 = f2.mul(f).toVar(), w1 = f3.mul(3).sub(f2.mul(6)).add(4).div(6).toVar(); return { w1, w3: f3.div(6), g0: f3.negate().add(f2.mul(3)).sub(f.mul(3)).add(1).div(6).add(w1).toVar() }; };
const splineBy = Fn(([p]) => weigh(p).g0).setLayout({ name: 'splineBy', type: 'vec2', inputs: [{ name: 'p', type: 'vec2' }] });
const splineAt = Fn(([p]) => { const { w1, w3, g0 } = weigh(p), i = floor(p).toVar(); return vec4(i.sub(0.5).add(w1.div(g0)), i.add(1.5).add(w3.div(g0.oneMinus()))); }).setLayout({ name: 'splineAt', type: 'vec4', inputs: [{ name: 'p', type: 'vec2' }] });   // (i - 1 + w1/g0, i + 1 + w3/g1, each at a cell's middle)

/** water.bin's parts as numbers: whole steps, each the difference from the cell before it, low bytes first, then high bytes. */
const EAST = [505, 60, 632];   // (E, N: where the coast has turned north again, from the national metre grid; E: where the drawn land ends, beyond.json. Behind that the sea goes on to the horizon, or it would end there in a slanting edge against the sky)
const NORTH = [264, 220], COVE = [62, 420, 124, 264], CALM = 0.07;   // (N and E: beyond the outer sea's northern rim there is sea again up to about that far east; the harbour, E and N from and to; the share of the swell that comes into it, chosen)
export function unpack(M, bytes) {
  const out = {};
  for (const p of M.parts) {
    const n = p.nx * p.nz, a = new Float32Array(n); let up = 0;
    for (let z = 0, k = 0; z < p.nz; z++) { let q = up; for (let x = 0; x < p.nx; x++, k++) { const d = bytes[p.at + k] | (bytes[p.at + n + k] << 8); q += d & 1 ? -((d + 1) >> 1) : d >> 1; if (!x) up = q; a[k] = q * p.step; } }
    out[p.name] = a;
  }
  return out;
}

/** Where and when the patches of old foam come up: by chance, the same run every time, `rate` a second in all, over the wet squares by their depth (rates: [[depth, births a second and square metre], ..]). */
function sower(m, bed, born, SOWN) {
  let seed = 1, list = [], total = 0, sum = null; const chance = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  return {
    rate: 1,   // (how much more or less of it than that morning: storm.js)
    plan(rates) { sum = new Float32Array(m.nx * m.nz); total = 0; const a = m.dx * m.dx, at = d => { let r = 0; for (let i = 0; i + 1 < rates.length; i++) if (d >= rates[i][0] && d < rates[i + 1][0]) { const f = (d - rates[i][0]) / (rates[i + 1][0] - rates[i][0]); r = rates[i][1] * (1 - f) + rates[i + 1][1] * f; } return r; }; for (let i = 0; i < sum.length; i++) { total += at(-bed[i]) * a; sum[i] = total; } },
    /** One step: patches a second old go, new ones come. (That they stand still for this second does not show.) */
    step(dt) {
      const b = born.value.array; let any = false; for (const p of list) p.age += dt; if (list.some(p => p.age > 1)) { list = list.filter(p => p.age <= 1); any = true; }
      for (let due = total * dt * this.rate; due > 0; due -= 1) {
        if (chance() > due || list.length >= SOWN) continue;
        let lo = 0, hi = sum.length - 1; const q = chance() * total; while (lo < hi) { const c = (lo + hi) >> 1; if (sum[c] < q) lo = c + 1; else hi = c; }
        const way = -0.54 + (chance() + chance() - 1) * 0.9, long = 1.2 + 2.6 * chance() ** 1.5; any = true;   // (along the crests, give or take 50 degrees; 2.4 to 7.6 m long, a third as wide)
        list.push({ age: 0, x: (lo % m.nx) + chance(), z: Math.floor(lo / m.nx) + chance(), c: Math.cos(way), s: Math.sin(way), a: long / m.dx, b: long * (0.3 + 0.25 * chance()) / m.dx, stage: 2.1 + 1.1 * chance(), n: Math.floor(chance() * 999) });
      }
      if (any) { b.fill(0); list.forEach((p, i) => b.set([p.x, p.z, p.c, p.s, p.a, p.b, p.stage, p.n], i * 8)); born.value.needsUpdate = true; }
    },
    again() { seed = 1; list = []; born.value.array.fill(0); born.value.needsUpdate = true; },
  };
}

export async function createWater(ctx) {
  const { renderer } = ctx.app, dir = `${ctx.data}/sea/`, get = async f => { const r = await ask(dir + f); if (!r.ok) throw new Error(`${f} is missing`); return r; };
  const M = await (await get('water.json')).json(), D = unpack(M, new Uint8Array(await new Response(new Blob([await (await get('water.bin')).arrayBuffer()]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()));
  if (M.sea !== ctx.place.sea) throw new Error(`the solved water lies over a calm sea at ${M.sea} m, the page's stands at ${ctx.place.sea} m: tools/level.py`);
  const start = (tag, m, bed) => { const n = m.nx * m.nz, h = new Float32Array(n), u = new Float32Array(n), v = new Float32Array(n), L = D[tag + 'Level'], W = D[tag + 'Deep'], E = D[tag + 'East'], N = D[tag + 'North']; for (let i = 0; i < n; i++) if (W[i] > 0.5) { h[i] = Math.max(0, L[i] - bed[i]); u[i] = h[i] * E[i]; v[i] = h[i] * N[i]; } return { water: h, hu: u, hv: v }; };

  const time = uniform(M.start);
  // ---- the outer sea. Every wave of the swell carries its level and, its speed times as much, the flow; they are let in along the south and west edges, and swallowed at the north one
  const O = M.outer, bedO = D.outerBed, wO = new Float32Array(O.nx * O.nz), q2 = d => Math.max(0, 1 - d) ** 2, OWN = M.waves.length, WAVES = uniform(OWN, 'int');
  for (let j = 0; j < O.nz; j++) for (let i = 0; i < O.nx; i++) wO[j * O.nx + i] = Math.max(q2((i + 0.5) / 40), q2((j + 0.5) / 40), q2((O.nz - j - 0.5) / 104));
  // (a storm's own swell comes from elsewhere: GALE waves more, of no height that morning and not asked for then: storm.js)
  const waves = instancedArray(new Float32Array([...M.waves.flatMap(([a, kx, kn, o, f, ue, un]) => [a, kx, kn, o, f, ue, un, 0]), ...new Array(GALE * 8).fill(0)]), 'vec4').toReadOnly(), surge = uniform(0);   // (surge: how much higher than that morning the still sea stands, m)
  /** The swell alone at a place, as if nothing stood in its way: vec3(level, flow a metre's width east, north). */
  const swell = Fn(([en, t]) => { const v = vec3(0).toVar(); Loop({ start: int(0), end: WAVES, type: 'int', condition: '<' }, ({ i }) => { const A = waves.element(i.mul(2)), B = waves.element(i.mul(2).add(1)), e = cos(A.y.mul(en.x).add(A.z.mul(en.y)).sub(A.w.mul(t)).add(B.x)).mul(A.x); v.addAssign(vec3(e, e.mul(B.y), e.mul(B.z))); }); return v; });
  const calmed = en => float(1).sub(smoothstep(160, 200, en.y));
  const outer = createSWE(renderer, checkSWE({ nx: O.nx, nz: O.nz, dx: O.dx, bed: bedO, ...start('outer', O, bedO), origin: O.origin, order: 2, limiter: 'mc', dispersion: DISP, manning: M.manning[0], dry: DRY, sea: { weight: wO, mean: 0, rate: 3, level: (en, t) => swell(en, t).x.mul(calmed(en)), velocity: (en, t, d) => swell(en, t).yz.mul(calmed(en)).div(max(d, 1)) } }));

  // ---- the water on the rocks
  const I = M.inner, bedI = D.innerBed, wI = new Float32Array(I.nx * I.nz);
  for (let j = 0; j < I.nz; j++) for (let i = 0; i < I.nx; i++) wI[j * I.nx + i] = Math.max(0, 1 - Math.min((i + 0.5) * I.dx, (j + 0.5) * I.dx, (I.nz - j - 0.5) * I.dx) / 10) ** 2;
  // (the outer sea at a place, from the wet cells of the four about it: vec4(level, flow east, north, whether any is wet))
  const outerAt = Fn(([en]) => {
    const p = en.sub(vec2(O.origin[0], O.origin[1])).div(O.dx).sub(0.5), c = p.floor(), f = p.sub(c), x0 = int(c.x), z0 = int(c.y), s = vec4(0).toVar(), wt = float(0).toVar();
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const j = clamp(z0.add(b), 0, O.nz - 1).mul(O.nx).add(clamp(x0.add(a), 0, O.nx - 1)), w = outer.watA.element(j), k = (a ? f.x : f.x.oneMinus()).mul(b ? f.y : f.y.oneMinus()).mul(select(w.x.greaterThan(0.02), float(1), float(0))); s.addAssign(vec4(w.x.add(outer.bed.element(j)), w.y, w.z, w.x).mul(k)); wt.addAssign(k); }
    return select(wt.greaterThan(1e-4), vec4(s.x.div(max(wt, 1e-4)), s.yz.div(max(s.w, 1e-3)), 1), vec4(-99, 0, 0, 0));
  });
  const inner = createSWE(renderer, checkSWE({ nx: I.nx, nz: I.nz, dx: I.dx, bed: bedI, ...start('inner', I, bedI), origin: I.origin, order: 2, limiter: 'mc', dispersion: DISP, manning: M.manning[1], dry: DRY, sea: { weight: wI, mean: 0, rate: 8, seaOnly: true, level: en => outerAt(en).x.sub(surge), velocity: en => outerAt(en).yz } }));
  inner.setHistory({ broke: D.innerBreaks }); outer.U.time.value = inner.U.time.value = M.start;
  // while the sea is changing, the swell is let in over all the deep water west of E -110 as well, not along the rims alone: from the rims it takes 40 s to the rocks, from there some 20 (chosen, so that one who turns the storm up sees it come)
  const push = uniform(0), pushes = Fn(() => {
    const c = int(instanceIndex), en = vec2(float(c.mod(O.nx)).add(0.5), float(c.div(O.nx)).add(0.5)).mul(O.dx).add(vec2(O.origin[0], O.origin[1])).toVar(), b = outer.bed.element(c).toVar(), k = smoothstep(-110, -190, en.x).mul(smoothstep(-6, -9, b)).mul(push).toVar();
    If(k.greaterThan(0), () => { const s = swell(en, time).mul(calmed(en)).toVar(), h = max(s.x.add(surge).sub(b), 0).toVar(), w = outer.watA.element(c).toVar(); outer.watA.element(c).assign(vec4(mix(w.x, h, k), mix(w.yz, s.yz.mul(h.div(max(b.negate(), 1))), k), w.w)); });
  })().compute(O.nx * O.nz);

  // ---- what the pictures read
  const U = {
    // foam: made where the water breaks, within `make` seconds; how long it stays each stage (boiling, sheet, net, lace), s; the haze of bubbles under it, s; how long rock stays wet, s, and a film runs on it, s
    make: uniform(0.12), shears: uniform(new THREE.Vector3(0.4, 1, 0)), stay: uniform(new THREE.Vector4(...M.foam.stay)), haze: uniform(5), wet: uniform(70), film: uniform(1.4), under: uniform(0.03),
    // water breaks where it piles up fast: its rate of rise over the shallow-water speed, from .. to (Kennedy and others 2000 let breaking set in at .65); how deep it must be for that, m; how fast it must run at a wall, m/s
    breaks: uniform(new THREE.Vector2(...M.foam.breaks)), ease: uniform(new THREE.Vector3(...M.foam.ease)), deep: uniform(new THREE.Vector2(...M.foam.deep)), hits: uniform(new THREE.Vector2(...M.foam.hits)),
    // old foam is drawn together where the flow runs together: how little will do for that, up to what stage; to what depth, m (from there on less and less, to nothing); how long it takes, s. `uneven`: how much more easily in some places than in others,
    // in bands along the crests some 5 to 10 m wide that wander: the short breakers and eddies the solver does not carry (chosen: so that the foam's larger forms stand out as much as in photograph 3120)
    drawn: uniform(new THREE.Vector4(...M.foam.drawn.slice(0, 4))), gather: uniform(M.foam.drawn[4]), uneven: uniform(new THREE.Vector2(...(M.foam.uneven ?? [0, 0]))),
    // far out only what breaks in earnest counts: from .. to that depth, m, and how much of the threshold is asked there at least; foam ages faster on shallow water, for its bubbles come from less depth: from what depth on it has its full time, m, and the least share of it
    out: uniform(new THREE.Vector3(...M.foam.out)), thin: uniform(new THREE.Vector2(...M.foam.thin)),
    // what a surge leaves behind on a ledge is a film a finger thick that hardly moves: foam on it bursts and drains away in a few seconds (as photograph 3120 shows the ledges bare; the numbers are chosen). A film no deeper than .. to .., m, and slower than .3 to 1 m/s; the share of its time foam has there
    left: uniform(new THREE.Vector3(0.02, 0.06, 0.15)),
    // (hems: old foam's outer rim wanders, in tongues some 15 to 40 m long that come and go within a minute or two: how much more easily here than there, in the threshold's logarithm: chosen by photograph 3118)
    hems: uniform(M.foam.hems ?? 0), spares: uniform(0.6), lasts: uniform(1.3),
    dt: uniform(1 / 60),
  };
  // where that morning's videos and photographs show how much foam lies (sea-work/foamfit.py, foamfitpage.mjs), its place says how easily it is drawn together and to what stage, not the depth alone: with the depth alone it filled a
  // bank 5 to 7 m deep to its rim, and that rim stood across the picture as a straight line. RGBA: the threshold's logarithm, its part over 0, for breakers, the stage, how far the map holds
  const Q = M.foam.map, easyPic = Q ? (() => { const n = Q.nx * Q.nz, a = new Uint16Array(n * 4), h = THREE.DataUtils.toHalfFloat; for (let i = 0; i < n; i++) a.set([h(Q.K[i]), h(Math.max(Q.K[i], 0)), h(Q.G[i]), h(Q.h[i])], i * 4); const p = new THREE.DataTexture(a, Q.nx, Q.nz, THREE.RGBAFormat, THREE.HalfFloatType); p.minFilter = p.magFilter = THREE.LinearFilter; p.generateMipmaps = false; p.needsUpdate = true; return p; })() : null;
  const picture = (m, type = THREE.HalfFloatType) => { const t = new THREE.StorageTexture(m.nx, m.nz); t.type = type; t.format = THREE.RGBAFormat; t.colorSpace = THREE.NoColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.mipmapsAutoUpdate = false; return t; };
  function skin(sim, m, seed, dry, coarse = 1, wanders = false) {
    const NX = m.nx, NZ = m.nz, NN = NX * NZ, dx = m.dx, under0 = Float32Array.from({ length: 2 * NN }, (_, i) => i % 2 ? 0 : dry[i >> 1] - 0.4), bed = sim.bed, wat = sim.watA, foam = instancedArray(seed, 'vec4'), next = instancedArray(NN, 'vec4'), lev = instancedArray(under0, 'vec2');
    const T = { shape: picture(m), flow: picture(m), rock: picture(m) }, X = () => int(instanceIndex).mod(NX), Z = () => int(instanceIndex).div(NX), at = (x, z) => clamp(z, 0, NZ - 1).mul(NX).add(clamp(x, 0, NX - 1)), wetAt = j => wat.element(j).x.greaterThan(0.003);
    // foam (x its stage, y the haze under it, z how wet the rock is, w the film on it, m): carried back along the flow, read with a cubic held between its four neighbours, for a straight line would wash it out in a second
    const carry = Fn(() => {
      const c = int(instanceIndex), w = wat.element(c).toVar(), h = w.x, v = select(h.greaterThan(0.003), clamp(w.yz.div(max(h, 0.01)), vec2(-9), vec2(9)), vec2(0)).toVar(), p = vec2(float(X()), float(Z())).sub(v.mul(U.dt).div(dx)).toVar(), b = floor(p).toVar(), f = p.sub(b).toVar(), x0 = int(b.x), z0 = int(b.y);
      const cub = t => { const t2 = t.mul(t), t3 = t2.mul(t); return [t3.mul(-0.5).add(t2).sub(t.mul(0.5)), t3.mul(1.5).sub(t2.mul(2.5)).add(1), t3.mul(-1.5).add(t2.mul(2)).add(t.mul(0.5)), t3.mul(0.5).sub(t2.mul(0.5))].map(q => q.toVar()); }, wx = cub(f.x), wz = cub(f.y), s = vec2(0).toVar(), lo = vec2(99).toVar(), hi = vec2(-99).toVar();
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const e = foam.element(at(x0.add(i - 1), z0.add(j - 1))).xy.toVar(); s.addAssign(e.mul(wx[i].mul(wz[j]))); if ((i === 1 || i === 2) && (j === 1 || j === 2)) { lo.assign(min(lo, e)); hi.assign(max(hi, e)); } }
      s.assign(clamp(s, lo, hi)); const own = foam.element(c).toVar(), stage = s.x.toVar(), haze = s.y.toVar();
      const here = vec2(float(X()), float(Z())).add(0.5).mul(dx).add(vec2(m.origin[0], m.origin[1])).toVar(), eased = Q ? texture(easyPic, here.sub(vec2(Q.origin[0], Q.origin[1])).div(vec2(Q.nx * Q.step, Q.nz * Q.step))).level(0).toVar() : null;
      // (where the photographs show the water white all the time, more waves break than the solver has: a sheet there is churned anew before it has burst. Boiling foam falls together as fast as anywhere)
      const churned = Q ? eased.x.min(0).negate().mul(eased.w).mul(U.lasts).add(1) : float(1);
      const age = select(stage.greaterThan(3), U.stay.x, select(stage.greaterThan(2), churned.mul(U.stay.y), select(stage.greaterThan(1), U.stay.z, U.stay.w))); const runs = max(smoothstep(U.left.x, U.left.y, h), smoothstep(0.3, 1, length(v))); stage.subAssign(U.dt.div(age.mul(clamp(h.div(U.thin.x), U.thin.y, 1)).mul(mix(U.left.z, 1, runs)))); haze.mulAssign(exp(U.dt.div(U.haze).negate()));
      // (out where the water is deep the solver's waves are smoother than real ones, which spill at the crest: there less will do, by the still water's depth; fitted to how white the videos are, place by place)
      const deep = max(bed.element(c).negate(), 0.01).toVar(), easing = deep.div(U.ease.x).pow(U.ease.y.negate()).toVar(), ease = max(clamp(easing, U.ease.z, 1), smoothstep(U.out.x, U.out.y, deep).mul(U.out.z)).mul(coarse), less = clamp(easing, U.drawn.x, 1).mul(coarse);
      const flowOf = j => { const q = wat.element(j); return select(q.x.greaterThan(0.003), clamp(q.yz.div(max(q.x, 0.01)), vec2(-9), vec2(9)), vec2(0)); }, x = X(), z = Z();
      const piles = flowOf(at(x.sub(1), z)).x.sub(flowOf(at(x.add(1), z)).x).add(flowOf(at(x, z.sub(1))).y).sub(flowOf(at(x, z.add(1))).y).div(2 * dx).max(0).mul(sqrt(max(h, 0.02).div(G))).toVar(), wetter = smoothstep(U.deep.x, U.deep.y, h).toVar();
      const off = here.dot(vec2(0.854, 0.52)).toVar(), along = here.dot(vec2(0.52, -0.854)).toVar();
      const bands = sin(off.mul(1.25).add(sin(along.mul(0.55).add(time.mul(0.11))).mul(1.4)).add(time.mul(0.16))).add(sin(off.mul(0.71).sub(along.mul(0.33)).add(sin(off.mul(0.4).add(along.mul(0.6)).sub(time.mul(0.07))).mul(1.1)).sub(time.mul(0.13)))).mul(U.uneven.x).add(U.uneven.y).toVar();
      if (Q) bands.addAssign(eased.x.add(sin(off.mul(0.17).add(sin(along.mul(0.11).add(time.mul(0.05))).mul(1.9)).add(time.mul(0.043))).add(sin(along.mul(0.23).sub(off.mul(0.09)).add(sin(off.mul(0.14).sub(time.mul(0.037))).mul(1.6)).sub(time.mul(0.05)))).mul(U.hems)).mul(eased.w));
      stage.addAssign((Q ? mix(U.drawn.y, eased.z, eased.w) : U.drawn.y).sub(stage).max(0).mul(smoothstep(U.breaks.x, U.breaks.y, piles.div(less.mul(exp(bands)))).mul(wetter).mul(Q ? mix(smoothstep(U.drawn.w, U.drawn.z, deep), 1, eased.w) : smoothstep(U.drawn.w, U.drawn.z, deep)).mul(U.dt).div(U.gather).min(1)));
      const breaks = smoothstep(U.breaks.x, U.breaks.y, piles.div(Q ? ease.mul(exp(eased.y.mul(eased.w).mul(U.spares))) : ease)).mul(wetter).toVar(), hit = smoothstep(U.hits.x, U.hits.y, sim.impact(c).x), made = max(breaks, hit).mul(U.dt).div(U.make).min(1).toVar();
      stage.addAssign(float(4.2).sub(stage).max(0).mul(made)); haze.addAssign(float(1).sub(haze).mul(made));
      const wet = select(h.greaterThan(0.002), float(1), own.z.mul(exp(U.dt.div(U.wet).negate()))), film = max(min(h, 0.05), own.w.mul(exp(U.dt.div(U.film).negate())));
      next.element(c).assign(vec4(clamp(stage, 0, 4.2), clamp(haze, 0, 1), wet, film));
    })().compute(NN);
    // foam of breakers too small for the solver, or that drifted in from elsewhere: how much of it lies where was read from that morning's videos and photographs (M.foam.old: births a second and square metre by depth). A patch
    // comes up within a second as a net with a ragged rim and then goes with the water and ages as all foam does. (Written straight into `next`, a square of SIDE x SIDE cells a patch)
    const SIDE = Math.ceil(9 / dx), SOWN = 40, born = instancedArray(new Float32Array(SOWN * 8), 'vec4');   // (a patch: its middle in cells, its way as a unit vector | half its length and width in cells, the stage it goes to, its number)
    const sow = Fn(() => {
      const k = int(instanceIndex), me = k.div(SIDE * SIDE), A = born.element(me.mul(2)).toVar(), B = born.element(me.mul(2).add(1)).toVar();
      If(B.z.greaterThan(0), () => {
        const x = int(A.x).add(k.mod(SIDE)).sub(SIDE >> 1).toVar(), z = int(A.y).add(k.div(SIDE).mod(SIDE)).sub(SIDE >> 1).toVar();
        If(x.greaterThanEqual(0).and(z.greaterThanEqual(0)).and(x.lessThan(NX)).and(z.lessThan(NZ)), () => {
          const c = z.mul(NX).add(x).toVar(), d = vec2(float(x), float(z)).sub(A.xy).toVar(), q = vec2(d.dot(A.zw).div(B.x), d.x.mul(A.w).sub(d.y.mul(A.z)).div(B.y)).toVar(), n = next.element(c).toVar();
          const rag = sin(d.x.mul(dx * 1.9).add(B.w.mul(1.7))).add(sin(d.y.mul(dx * 2.3).add(B.w.mul(2.9)))).add(sin(d.x.add(d.y).mul(dx * 4.1).add(B.w))).mul(0.16), goal = B.z.mul(smoothstep(1, 0.35, q.length().add(rag))).toVar();
          If(wat.element(c).x.greaterThan(0.1).and(goal.greaterThan(n.x)), () => { n.x.addAssign(goal.sub(n.x).mul(U.dt.mul(4).min(1))); next.element(c).assign(n); });
        });
      });
    })().compute(SIDE * SIDE * SOWN);
    // (outer sea only) how far the water has come from where it lay, some twenty seconds back: what is drawn on it by where it lies goes to and fro with the swell
    const drift = wanders ? instancedArray(NN, 'vec2') : null, drift2 = wanders ? instancedArray(NN, 'vec2') : null;
    const wander = wanders ? Fn(() => {
      const c = int(instanceIndex), w = wat.element(c).toVar(), v = select(w.x.greaterThan(0.003), clamp(w.yz.div(max(w.x, 0.01)), vec2(-9), vec2(9)), vec2(0)).toVar(), p = vec2(float(X()), float(Z())).sub(v.mul(U.dt).div(dx)).toVar(), b = floor(p).toVar(), f = p.sub(b).toVar(), x0 = int(b.x), z0 = int(b.y), e = (i, j) => drift.element(at(x0.add(i), z0.add(j)));
      // (beside a rock fast water runs past slow water: within twenty seconds the way come differed there from cell to cell by more than the cell is wide, and the foam drawn by it was drawn out into threads thinner than a picture point, dotted like
      // stitching, with a corner at every cell. Where it differs by more than U.shears.x of the way between two cells it is evened out with the cells round it, fully from U.shears.y on, by U.shears.z a second: chosen; storm.js sets it, 0 up to that morning's sea)
      const o = e(0, 0).toVar(), W = e(-1, 0).toVar(), E = e(1, 0).toVar(), S = e(0, -1).toVar(), N = e(0, 1).toVar(), most = max(max(length(E.sub(o)), length(o.sub(W))), max(length(N.sub(o)), length(o.sub(S)))).div(dx), was = mix(mix(o, E, f.x), mix(N, e(1, 1), f.x), f.y);
      drift2.element(c).assign(mix(was, W.add(E).add(S).add(N).mul(0.25), smoothstep(U.shears.x, U.shears.y, most).mul(U.dt.mul(U.shears.z).min(0.8))).mul(exp(U.dt.div(20).negate())).add(v.mul(U.dt)));
    })().compute(NN) : null;
    // the level, carried on into dry cells from the wet ones within two cells, but never over the rock there: under it by `under`, so the sheet dives into the rock where the water ends
    const spread = Fn(() => {
      const c = int(instanceIndex), x = X(), z = Z(), h = wat.element(c).x, b = bed.element(c), out = vec2(h.add(b), 1).toVar();
      If(h.lessThanEqual(0.003), () => {
        const s = float(0).toVar(), k = float(0).toVar();
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i || j) { const q = at(x.add(i), z.add(j)), g = 1 / (i * i + j * j); If(wetAt(q), () => { s.addAssign(wat.element(q).x.add(bed.element(q)).mul(g)); k.addAssign(g); }); }
        // (a cell that falls dry or gets wet does not jump: it takes a twentieth of a second)
        const goal = min(select(k.greaterThan(0), s.div(max(k, 1e-4)), b.sub(0.4)), b.sub(U.under)); out.assign(vec2(mix(lev.element(c).x, goal, min(U.dt.mul(20), 1)), 0));
      });
      lev.element(c).assign(out);
    })().compute(NN);
    const draw = Fn(() => {
      const c = int(instanceIndex), x = X(), z = Z(), w = wat.element(c), h = w.x, F = next.element(c).toVar(), e = (i, j) => lev.element(at(x.add(i), z.add(j))).x; foam.element(c).assign(F);
      const v = select(h.greaterThan(0.003), clamp(w.yz.div(max(h, 0.01)), vec2(-9), vec2(9)), vec2(0)), xy = ivec2(x, z);
      textureStore(T.shape, xy, vec4(e(0, 0), e(1, 0).sub(e(-1, 0)).div(2 * dx), e(0, 1).sub(e(0, -1)).div(2 * dx), h)).toWriteOnly();
      if (wanders) drift.element(c).assign(drift2.element(c)); textureStore(T.flow, xy, vec4(wanders ? drift2.element(c) : v, F.x, F.y)).toWriteOnly();   // (out at sea nobody asks for the flow: there it is how far the water has come)
      textureStore(T.rock, xy, vec4(F.z, F.w, F.x.mul(select(h.greaterThan(0.003), float(0), float(1))), smoothstep(3.1, 4.1, F.x).mul(smoothstep(0.03, 0.2, h)))).toWriteOnly();
    })().compute(NN);
    const uvOf = en => en.sub(vec2(m.origin[0], m.origin[1])).div(vec2(NX * dx, NZ * dx)), size = vec2(NX, NZ);
    // a cubic B-spline through the cells, by four looks between them: smooth from cell to cell, slopes included
    const smooth = (t, en) => {
      const p = uvOf(en).mul(size).sub(0.5).toVar(), h = splineAt(p).toVar(), h0 = h.xy, h1 = h.zw, g0 = splineBy(p).toVar();
      const L = (a, b) => texture(t, vec2(a, b).div(size)).level(0);
      return mix(mix(L(h1.x, h1.y), L(h0.x, h1.y), g0.x), mix(L(h1.x, h0.y), L(h0.x, h0.y), g0.x), g0.y);
    };
    return { T, foam, lev, uvOf, smooth, plain: (t, en) => texture(t, uvOf(en)).level(0), update(dt) { U.dt.value = dt; renderer.compute([carry, sow, spread, ...(wanders ? [wander] : []), draw]); }, bed, drift, sower: sower(m, dry, born, SOWN) };
  }
  const seedI = new Float32Array(I.nx * I.nz * 4), seedO = new Float32Array(O.nx * O.nz * 4);
  for (const [seed, tag, m] of [[seedI, 'inner', I], [seedO, 'outer', O]]) for (let i = 0; i < m.nx * m.nz; i++) { seed[i * 4] = D[tag + 'Foam'][i]; seed[i * 4 + 1] = D[tag + 'Haze'][i]; seed[i * 4 + 2] = D[tag + 'Wet'][i]; }
  const A = skin(inner, I, seedI, bedI), B = skin(outer, O, seedO, bedO, M.foam.coarse, true);

  for (const k of [A, B]) k.sower.plan(M.foam.old);
  /** How much of the inner water counts at a place (its rim goes over into the outer sea), and of the outer sea. */
  const share = en => { const lo = en.sub(vec2(I.origin[0], I.origin[1])), hi = vec2(I.origin[0] + I.nx * I.dx, I.origin[1] + I.nz * I.dx).sub(en); return smoothstep(0.5, 6, min(min(lo.x, lo.y), min(hi.x, hi.y))); };
  const wide = en => { const lo = en.sub(vec2(O.origin[0], O.origin[1])), hi = vec2(O.origin[0] + O.nx * O.dx, O.origin[1] + O.nz * O.dx).sub(en); return smoothstep(0, 30, min(min(lo.x, lo.y).sub(30), min(hi.x, hi.y))); };   // (nearer its rims to the open sea the level is held to the swell, and trembles from cell to cell: from 300 m off that was a band of dots)
  const cove = en => en.x.greaterThan(COVE[0]).and(en.x.lessThan(COVE[1])).and(en.y.greaterThan(COVE[2])).and(en.y.lessThan(COVE[3]));
  /** Whether a place is dry land for the outer sea, 0 or 1. Beyond its rim the land goes on as it stands at the rim: north of N -100 everything east of E 60 is land. But south-east of EAST the open sea begins again, and so it does north of the rim and in the harbour: there the land beyond (place/beyond.js) stands in it as high as it is. */
  const land = en => from(B.plain(B.T.shape, en).w, 0.003).mul(en.x.greaterThan(EAST[0]).and(en.y.lessThan(EAST[1])).or(en.x.greaterThan(EAST[2])).or(en.y.greaterThan(NORTH[0]).and(en.x.lessThan(NORTH[1]))).or(cove(en)).select(0, 1));
  /** Level and its slope east and north at a place, the depth: vec4. Beyond the outer sea the swell goes on alone. `many`: also there (dear: every wave is counted, for a mesh's corners, not for picture points). */
  const shape = Fn(([en]) => {
    const k = share(en).toVar(), o = wide(en).toVar(), s = vec4(0).toVar();
    If(k.lessThan(1).and(o.greaterThan(0)), () => { s.assign(B.smooth(B.T.shape, en)); });
    If(k.greaterThan(0), () => { s.assign(mix(s, A.smooth(A.T.shape, en), k)); });
    return s.mul(max(o, k));
  });
  /** The outer sea's slope east and north, evened out over two cells: on the tall crests its level goes up and down from cell to cell, and from 300 m each of those cells was a bright dot. For picture points far off. */
  const evened = en => { const s = vec2(0).toVar(); Loop({ start: int(0), end: int(4), type: 'int', condition: '<', name: 'four' }, ({ four }) => { s.addAssign(B.plain(B.T.shape, en.add(vec2(float(four.mod(2)), float(four.div(2))).sub(0.5).mul(O.dx))).yz); }); return s.mul(0.25); };
  const beyond = Fn(([en]) => {   // the swell beyond the outer sea: vec3(level, slope east, north)
    const v = vec3(0).toVar(), o = wide(en).oneMinus().mul(cove(en).select(CALM, 1)).toVar();
    If(o.greaterThan(0), () => { Loop({ start: int(0), end: WAVES, type: 'int', condition: '<' }, ({ i }) => { const W = waves.element(i.mul(2)), P = waves.element(i.mul(2).add(1)), q = W.y.mul(en.x).add(W.z.mul(en.y)).sub(W.w.mul(time)).add(P.x).toVar(), s = sin(q).mul(W.x).negate(); v.addAssign(vec3(cos(q).mul(W.x), s.mul(W.y), s.mul(W.z))); }); });
    return vec3(v.x.mul(o).add(surge.mul(wide(en).oneMinus())), v.yz.mul(o));
  });
  /** The foam's stage and the haze: vec2. (The pictures' first two numbers are the flow, or out at sea the drift.) */
  const lies = Fn(([en]) => { const k = share(en).toVar(), s = vec2(0).toVar(); If(k.lessThan(1), () => { s.assign(B.plain(B.T.flow, en).zw.mul(wide(en))); }); If(k.greaterThan(0), () => { s.assign(mix(s, A.plain(A.T.flow, en).zw, k)); }); return s; });
  /** How far the water of the outer sea has come from where it lay, m: vec2(east, north). */
  const drift = Fn(([en]) => B.plain(B.T.flow, en).xy.mul(wide(en)));
  /** The rock: how wet (1 under water, going down as it dries), the film on it (m), the stage of foam left lying on it, how much the water breaks there: vec4. */
  const rock = Fn(([en]) => { const k = share(en); return select(k.greaterThan(0), A.plain(A.T.rock, en).mul(k), B.plain(B.T.rock, en).mul(wide(en))); });

  let owed = 0, count = 0;
  const once = () => { outer.step(1 / 60, 1); if (push.value > 0 && count % 2) renderer.compute(pushes); inner.step(1 / 60, 4); A.sower.step(1 / 60); B.sower.step(1 / 60); count++; time.value = M.start + count / 60; }, draw = dt => { A.update(dt); B.update(dt); }, fresh = b => { b.value.needsUpdate = true; };
  return {
    M, U, D, OWN, GALE, WAVES, surge, push, inner, outer, A, B, easyPic, waves, swell, shape, evened, beyond, lies, drift, rock, share, wide, land, time, bed: { inner: bedI, outer: bedO },
    get now() { return M.start + count / 60; },
    /** The water moved on by so many seconds (sixtieths of a second; what is left over waits for the next picture; at most MOST steps, a slow page sees a slower sea). Gives back how far it went, s. */
    step(dt, MOST = 3) { owed += dt; let n = Math.floor(owed * 60 + 1e-6); if (n > MOST) { n = MOST; owed = 0; } else owed -= n / 60; for (let i = 0; i < n; i++) once(); if (n) draw(n / 60); return n / 60; },
    /** Back to the start: the same water as when the page opened. */
    again() { count = 0; owed = 0; A.sower.again(); B.sower.again(); for (const b of [outer.watA, inner.watA, A.foam, B.foam, A.lev, B.lev, B.drift]) fresh(b); inner.setHistory({ broke: D.innerBreaks }); outer.resetHistory(); outer.U.time.value = inner.U.time.value = time.value = M.start; draw(1 / 60); },
    /** On to a moment without drawing (stills, tests), foam and all; back to the start first where that moment has gone by. each(dt): what else goes along. */
    async to(t, each) { if (t < M.start + count / 60 - 1e-6) this.again(); while (M.start + count / 60 < t - 1e-6) { for (let i = 0; i < 10 && M.start + count / 60 < t - 1e-6; i++) { once(); draw(1 / 60); each?.(1 / 60); } await renderer.backend.device.queue.onSubmittedWorkDone(); } },
    begin() { draw(1 / 60); },
  };
}
