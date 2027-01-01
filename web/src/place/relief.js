// Foam with a body. Near the viewer the foam is not painted on the water but stands on it, and every line of sight is followed until it meets it: so a lump hides what lies behind it, has an outline against rock and water,
// and throws a shadow; the holes in a net show water that lies lower.
//   const relief = createRelief(ctx, water, foam, base) -> { map, U, weight(r), meet(..), slope(..), light(..), update(..) }     base(xz, r) -> vec4(the height of the water's surface over calm water as the rings draw it, the foam's stage, the water's depth, how open the water is)
// The map: once a picture, what stands where, on a grid of lines of sight: one side the direction from the viewer, the other the distance's logarithm, NEAR to FAR metres. So it is as fine everywhere as the picture is, and a line of
// sight runs along ONE row of it. A point of it holds: the foam's top over calm water, how much of the water it hides, how thick it is, how old (water.js's stages).
// Sizes read from photographs 3120 and 3150 with the solved cameras: a front's white mass stands .2 to .35 m over what it runs on where the water is shallow, .4 to .8 in the gully; its lumps are 14 to 34 cm, their lobes 3.5 to 8.
// How thick old foam is could not be read: 1.5 to 4 cm, chosen.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, Break, int, ivec2, vec2, vec3, vec4, mix, select, normalize, dot, texture3D, float, uniform, globalId, textureStore, texture, max, clamp, length, smoothstep, step, exp, log, atan, cos, sin, fract, sqrt, floor, min } from 'three/tsl';

const NEAR = 2, FAR = 46, SPAN = Math.log(FAR / NEAR);

export function createRelief(ctx, water, foam, base) {
  const { renderer } = ctx.app, sun = ctx.light.dir, NA = ctx.lean ? 640 : 1280, NR = NA;   // (NA, NR: the map's points, a multiple of 64; on phones and tablets half as many each way, a tenth off the picture's time and at their size of picture not to be seen)
  const U = { eye: uniform(new THREE.Vector2()), mid: uniform(0), wide: uniform(1.5), torn: uniform(new THREE.Vector2(0.04, 0.12)), fade: uniform(new THREE.Vector2(26, 42)), on: uniform(1), reach: uniform(1.4), skip: uniform(2), bound: uniform(0.55), coarse: uniform(1), through: uniform(0.07), hollow: uniform(1), strides: uniform(new THREE.Vector2(14, 5)), tear: uniform(0.19), soft: uniform(0.04), dense: uniform(200), ends: uniform(0.12), core: uniform(0.2), thin: uniform(0.25), milky: uniform(0.65), milks: uniform(0.4), dell: uniform(0.6), begins: uniform(1), big: uniform(new THREE.Vector3(6, 0.7, 1)), shy: uniform(new THREE.Vector2(0, 0.7)), inside: uniform(0.25), cloud: uniform(1.6), floor: uniform(0.1), hides: uniform(0.05), gain: uniform(1.35), between: uniform(0.15), step: uniform(0.025), even: uniform(12), calm: uniform(0.8), flat: uniform(0.5), lean: uniform(0.15), floors: uniform(new THREE.Vector2(0.3, 0.4)), foot: uniform(new THREE.Vector3(0.08, 0.4, 0.3)), jets: uniform(new THREE.Vector4(0.25, 0.45, 0.9, 0.25)) };   // (reach, skip, bound, coarse: how the steps through the cloud go: how steep the face before it is taken to be, how much longer a step is where there is nothing yet, how far out the cloud's lumps are looked for, a share of their depth, a step in points of the map: chosen by pictures side by side, the cheapest that show no difference)   // (strides: the longest step over empty air and close over the foam, points of the map: a front's face is steeper than the steps count on, longer ones jump past the edge of a lump)   // (through: how far light gets into foam, m; hollow: how much darker its hollows are: both chosen)
  const map = new THREE.StorageTexture(NA, NR); map.type = THREE.HalfFloatType; map.format = THREE.RGBAFormat; map.colorSpace = THREE.NoColorSpace; map.minFilter = map.magFilter = THREE.LinearFilter; map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping; map.generateMipmaps = false; map.mipmapsAutoUpdate = false;
  const weight = r => smoothstep(U.fade.y, U.fade.x, r).mul(smoothstep(NEAR, NEAR * 2, r)).mul(U.on);   // (the map begins at NEAR: before that the foam is painted on the water)
  // The solver's front is a step, one or two cells wide. A real one is a roller: its white mass falls forward over its foot. So where fresh foam is about, the level is the mean over ROLL metres round it (a cone; chosen),
  // and the foam lies out over the foot. rolled: that level, how much of what lies round it is fresh, 0 to 1
  const A = water.A, I = water.M.inner, ROLL = 0.9, NC = Math.round(ROLL / I.dx), rolled = new THREE.StorageTexture(I.nx, I.nz); rolled.type = THREE.HalfFloatType; rolled.format = THREE.RGBAFormat; rolled.colorSpace = THREE.NoColorSpace; rolled.minFilter = rolled.magFilter = THREE.LinearFilter; rolled.generateMipmaps = false; rolled.mipmapsAutoUpdate = false; const drift = rolled.clone(), before = rolled.clone(), went = uniform(0);   // (drift: xy the way its lumps go, zw the way the white water runs, its mean over the same cone; before: the level a picture ago)
  const roll = Fn(() => {
    const x = int(globalId.x), y = int(globalId.y), uv = vec2(float(x).add(0.5), float(y).add(0.5)).div(vec2(I.nx, I.nz)).toVar(), own = texture(A.T.shape, uv).level(0).toVar(), sum = vec3(own.x, 0, 1).mul(0.01).toVar(), runs = vec3(0, 0, 1e-4).toVar(), tilt = vec4(0).toVar(), arm = float(1e-3).toVar();
    // (beyond the body's end, U.fade, nobody asks for it)
    If(length(vec2(float(x).add(0.5).mul(I.dx).add(I.origin[0]), float(y).add(0.5).mul(I.dx).add(I.origin[1]).negate()).sub(U.eye)).lessThan(U.fade.y.add(3)), () => {
      for (let j = -NC; j <= NC; j++) for (let i = -NC; i <= NC; i++) { const k = 1 - Math.hypot(i, j) * I.dx / (ROLL + I.dx); if (k > 0) { const q = uv.add(vec2(i / I.nx, j / I.nz)), s = texture(A.T.shape, q).level(0).toVar(), F = texture(A.T.flow, q).level(0).toVar(), f = F.z; const here = smoothstep(0.01, 0.05, s.w).mul(k).toVar(); sum.addAssign(vec3(s.x, smoothstep(2.6, 3.4, f), 1).mul(here)); const fresh = here.mul(smoothstep(2.4, 3.4, f).add(0.03)).toVar(); runs.addAssign(vec3(F.xy, 1).mul(fresh)); tilt.addAssign(vec4(i * I.dx, j * I.dx, s.x.mul(i * I.dx), s.x.mul(j * I.dx)).mul(here)); arm.addAssign(here.mul((i * i + j * j) * I.dx * I.dx / 2)); } }
    });
    const level = sum.x.div(sum.z).toVar(), up = tilt.zw.sub(tilt.xy.mul(level)).div(arm).toVar(), steep = length(up).toVar(), u = runs.xy.div(runs.z).toVar(), on = up.div(max(steep, 1e-3)).negate().toVar(), along = dot(u, on).toVar();
    // (a front runs faster than its water, by as much as the water before it is deep: a bore. Its lumps ride with it, so on its slope they go at the front's own pace, read from how fast the level rises there; at most .8 of the water's speed faster, chosen. Measured before that: the front slid 4 to 5 cm through its lumps in a thirtieth of a second, and the small ones blinked)
    const pace = level.sub(texture(before, uv).level(0).x).div(max(went, 1e-3)).div(max(steep, 0.05)).toVar(), more = clamp(pace.sub(along), 0, length(u).mul(0.8)).mul(smoothstep(0.1, 0.25, steep)).mul(select(went.greaterThan(0.004).and(went.lessThan(0.1)), float(1), float(0)));
    textureStore(rolled, ivec2(x, y), vec4(level, sum.y.div(sum.z), steep, 1)).toWriteOnly(); textureStore(drift, ivec2(x, y), vec4(u.add(on.mul(more)), u)).toWriteOnly();
  })().compute([Math.ceil(I.nx / 8), Math.ceil(I.nz / 8), 1], [8, 8, 1]);
  // What tears foam and lumps it goes with the water. Displaced by the speed of the moment times its age, a lump at a front that gathers speed jumps by its own width from picture to picture (measured: 65 % like itself after a thirtieth of a
  // second, the owner's video 91 to 95). So how far the water has come is carried along with it, step by step: two sets, each let go after LIFE seconds (chosen) while the other is at its strongest. come: xy the first set's way back, zw the second's
  const LIFE = uniform(1.2), late = uniform(0), turnsAt = k => fract(water.time.div(LIFE).add(late).add(k * 0.5)), fullAt = k => float(1).sub(turnsAt(k).mul(2).sub(1).abs()), come = rolled.clone(), next = rolled.clone(); let last = null;
  const carry = Fn(() => {
    const x = int(globalId.x), y = int(globalId.y), uv = vec2(float(x).add(0.5), float(y).add(0.5)).div(vec2(I.nx, I.nz)).toVar(), way = texture(drift, uv).level(0).xy.mul(went).toVar(), was = texture(come, uv.sub(way.div(vec2(I.nx * I.dx, I.nz * I.dx)))).level(0).sub(way.xyxy).toVar();
    // (after a leap in time, as for a still: speed times age)
    const u = way.div(max(went, 1e-5)).toVar(), leap = vec4(u.mul(turnsAt(0)), u.mul(turnsAt(1))).mul(LIFE.negate());
    // (where a front runs into slower water the way come changes from cell to cell, and what is drawn by it is squeezed together along the front's way, but not in height: threads became upright hairs. So it is evened out with the cells half a metre round it, a little at every step, over a metre or so in a set's life: chosen)
    const there = uv.sub(way.div(vec2(I.nx * I.dx, I.nz * I.dx))).toVar(), round = vec4(0).toVar(); for (const [i, j] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) round.addAssign(texture(come, there.add(vec2(i / I.nx, j / I.nz))).level(0)); was.assign(mix(was, round.mul(0.25).sub(way.xyxy), min(went.mul(U.even), 0.6)));
    textureStore(next, ivec2(x, y), select(went.greaterThan(0.1), leap, was.mul(vec4(vec2(step(went.div(LIFE), turnsAt(0))), vec2(step(went.div(LIFE), turnsAt(1))))))).toWriteOnly();
  })().compute([Math.ceil(I.nx / 8), Math.ceil(I.nz / 8), 1], [8, 8, 1]);
  const hold = Fn(() => { const q = ivec2(int(globalId.x), int(globalId.y)); textureStore(come, q, texture(next).load(q)).toWriteOnly(); textureStore(before, q, texture(rolled).load(q)).toWriteOnly(); })().compute([Math.ceil(I.nx / 8), Math.ceil(I.nz / 8), 1], [8, 8, 1]);
  /** vec3(the level of a front as a roller, how much of one there is, how steep it is on the average) at a place (east, north). */
  const roller = en => texture(rolled, A.uvOf(en)).level(0).xyz, drifts = en => texture(drift, A.uvOf(en)).level(0).zw, comes = en => texture(come, A.uvOf(en)).level(0), carried = { comes, fullAt, big: U.big, shy: U.shy };

  /** The few high fingers a fresh front throws from its crest (3150: .2 to .5 m over it, roots as thick as an arm to a thigh, one to a step or two): how high one stands at a place, m. They go with the water, rise and sink within a set's life, as high as twice the water's own speed carries (jets: from what unevenness on there is one, all of them from; the speed's share; the highest, m: chosen). */
  const fingers = (en, R) => { const go = comes(en).toVar(), v = length(drifts(en)).toVar(), most = v.mul(U.jets.z).pow(2).mul(4 / 19.62).min(U.jets.w).mul(smoothstep(0.1, 0.2, R.z)).mul(smoothstep(0.35, 0.6, R.y)).toVar(), high = float(0).toVar(); for (const k of [0, 1]) { const q = texture3D(foam.heads, vec3(en.add(k ? go.zw : go.xy).add(k * 0.7).div(1.7), 0.3 + k * 0.4), 0).toVar(); high.assign(max(high, smoothstep(0.92, 1, q.x).pow(1.4).mul(smoothstep(U.jets.x, U.jets.y, q.w)).mul(fullAt(k).mul(1.6).min(1)))); } return high.mul(most); };

  /** The heaps a storm's front is thrown up in, 0 to 1 at a place (east, north). */
  const heaps = en => { const go = comes(en).toVar(), n = float(0).toVar(); for (const k of [0, 1]) { const q = texture3D(foam.heads, vec3(en.add(k ? go.zw : go.xy).div(U.big.x).add(k * 0.37), water.time.mul(0.12)), 0).toVar(); n.addAssign(q.x.mul(0.65).add(q.w.mul(0.35)).mul(fullAt(k))); } return n; };
  const fill = Fn(() => {
    const x = int(globalId.x), y = int(globalId.y), a = U.mid.add(float(x).add(0.5).div(NA).sub(0.5).mul(U.wide)).toVar(), r = float(NEAR).mul(exp(float(y).add(0.5).div(NR).mul(SPAN))).toVar(), g = vec2(cos(a), sin(a)).toVar(), xz = U.eye.add(g.mul(r)).toVar(), en = vec2(xz.x, xz.y.negate()).toVar();
    const lies = base(xz, r, roller, carried).toVar(), out = vec4(lies.x, 0, 0, select(lies.z.greaterThan(0.002), lies.y, float(-1))).toVar(), w = weight(r).toVar();
    If(lies.y.greaterThan(0.01).and(lies.z.greaterThan(0.002)).and(w.greaterThan(0)), () => {
      // (in a front's mass nothing of the pattern shows, only how high it stands: there the pattern is not worked out)
      const c = vec3(1, 0, lies.y).toVar(); If(lies.y.lessThan(3.5), () => { c.assign(foam.body(en, lies.y, lies.z, vec2(g.y.negate(), g.x.negate()).mul(r.mul(U.wide).div(NA)), vec2(g.x, g.y.negate()).mul(r.mul(SPAN / NR)), lies.w, lies.x, water.shape(en).yz)); });
      const R = roller(en).toVar(), jet = float(0).toVar(); If(c.z.greaterThan(3.1).and(R.z.greaterThan(0.1)), () => { jet.assign(fingers(en, R).mul(smoothstep(3.1, 3.6, c.z))); });
      // (big: a storm's front is taller than a man, and lumps of a hand's breadth alone make an even wall of it: it is thrown up in heaps too, some 1.3 m wide, that go with the water as the small lumps do; the size of their pattern, how much higher and lower they stand, how far they push the foot out and in, m: chosen beside 3150. shy: from .. to that far from dry rock, m, the push comes in: beside rock it drew the foam off it, and dark water stood in the gap like glass; chosen)
      const heap = float(0).toVar(); If(foam.U.side.greaterThan(0).and(c.z.greaterThan(2.6)).and(R.z.greaterThan(0.08)), () => { heap.assign(heaps(en).sub(0.5).mul(U.big.y).mul(foam.U.side).mul(smoothstep(2.6, 3.4, c.z)).mul(smoothstep(0.08, 0.25, R.z))); });
      const face = max(smoothstep(0.14, 0.32, R.z).mul(smoothstep(2, 3, c.z)), smoothstep(2.9, 3.5, c.z)).toVar(), high = mix(c.y, foam.even(c.z, lies.z).mul(mix(U.foot.z, 1, smoothstep(U.foot.x, U.foot.y, R.y))), face).add(jet).add(heap).mul(w).mul(smoothstep(0.002, 0.03, lies.z)).toVar(); out.assign(vec4(lies.x.add(high), mix(c.x, 1, face), high, c.z));
    });
    textureStore(map, ivec2(x, y), out).toWriteOnly();
  })().compute([NA / 8, NR / 8, 1], [8, 8, 1]);

  const turn = a => fract(a.sub(U.mid).div(2 * Math.PI).add(0.5)).sub(0.5).mul(2 * Math.PI).div(U.wide).add(0.5), row = r => log(max(r, NEAR).div(NEAR)).div(SPAN);
  const read = uv => texture(map, uv).level(0);
  // the highest thing in every square of 8 x 8 points of the map (and one point round it), with the lumps that are cut into it: over that a line of sight passes free
  const roofs = new THREE.StorageTexture(NA / 8, NR / 8); roofs.type = THREE.HalfFloatType; roofs.format = THREE.RGBAFormat; roofs.colorSpace = THREE.NoColorSpace; roofs.minFilter = roofs.magFilter = THREE.NearestFilter; roofs.generateMipmaps = false; roofs.mipmapsAutoUpdate = false;
  const deepest = q => smoothstep(2.6, 3.1, q.w).mul(foam.U.rough).mul(U.cloud).mul(clamp(q.z.div(0.1), 0, 1));   // (how deep lumps are cut there, m)
  const cap = Fn(() => {
    const x = int(globalId.x), y = int(globalId.y), top = float(-99).toVar();
    Loop({ start: int(0), end: int(25), type: 'int', condition: '<' }, ({ i: k }) => { const q = texture(map, vec2(float(x.mul(8)).add(float(k.mod(5)).mul(2)), float(y.mul(8)).add(float(k.div(5)).mul(2))).div(vec2(NA, NR))).level(0).toVar(); top.assign(max(top, q.x.add(deepest(q).mul(U.bound)))); });
    for (let j = -4; j <= 12; j += 4) for (let i = -4; i <= 12; i += 4) if (i < 0 || i > 8 || j < 0 || j > 8) { const q = texture(map, vec2(float(x.mul(8)).add(i), float(y.mul(8)).add(j)).div(vec2(NA, NR))).level(0).toVar(); top.assign(max(top, q.x.add(deepest(q).mul(U.bound)))); }   // (and a hand's breadth round it, for lumps push a face forward by that: below)
    textureStore(roofs, ivec2(x, y), vec4(top.add(0.02), 0, 0, 1)).toWriteOnly();
  })().compute([NA / 64, NR / 64, 1], [8, 8, 1]);
  // (a place a little way off, as it lies on the map: from a line of sight already known, without an angle or a logarithm; good to a hundredth of the way within a metre)
  const aside = (o, by) => { const on = by.x.mul(o.g.x).add(by.y.mul(o.g.y)).div(o.r).toVar(); return o.uv.add(vec2(by.y.mul(o.g.x).sub(by.x.mul(o.g.y)).div(o.r.mul(on.add(1)).mul(U.wide)), on.sub(on.mul(on).mul(0.5)).div(SPAN))); };
  /** The slope of the map's top at a place { g: the way there, r: how far, uv: its point of the map }, along x and z of the page, over `by` metres to each side. */
  const slope = (o, by) => {
    const da = max(by.div(o.r), U.wide.div(NA)).toVar(), dr = max(by.div(o.r), SPAN / NR).toVar(), du = da.div(U.wide), dv = dr.div(SPAN);
    const across = read(o.uv.add(vec2(du, 0))).x.sub(read(o.uv.sub(vec2(du, 0))).x).div(da.mul(o.r).mul(2)), along = read(o.uv.add(vec2(0, dv))).x.sub(read(o.uv.sub(vec2(0, dv))).x).div(dr.mul(o.r).mul(2));
    return o.g.mul(along).add(vec2(o.g.y.negate(), o.g.x).mul(across));
  };
  const flat = vec2(sun.x, sun.z), rises = sun.y.div(length(flat)), to = flat.div(length(flat));
  // (foam in the shade of foam still has a little of the sun, thrown on from lump to lump: floors, chosen: the sun's part and the sky's)
  /** Light on the foam or on the water beside it, at a height over calm water: vec2(how much of the sun gets there, how much of the sky). */
  const light = (o, high) => {
    const thick = float(0).toVar(), shut = float(0).toVar(), over = uv => texture(roofs, uv).level(0).x.sub(high).sub(0.045); let was = 0;
    // (only where something near by stands higher)
    const own = over(o.uv).toVar(); If(max(own, over(aside(o, to.mul(0.18))).sub(rises.mul(0.1)), over(aside(o, to.mul(0.5))).sub(rises.mul(0.35)), over(aside(o, to.mul(0.95))).sub(rises.mul(0.75))).greaterThan(0), () => {
      // (towards the sun: through how much foam its light has come. Foam lets some of it through, so an edge is soft and bright)
      for (const s of [0.03, 0.07, 0.14, 0.27, 0.5, 0.95]) { const q = read(aside(o, to.mul(s))).toVar(), in_ = q.x.sub(high.add(rises.mul(s)).add(0.004)); thick.addAssign(smoothstep(0, 0.02, in_).mul(smoothstep(0, 0.02, q.z)).mul(s - was)); was = s; }
    });
    If(own.greaterThan(0), () => { for (let k = 0; k < 4; k++) { const s = [0.04, 0.18][k % 2], a = k * Math.PI * 0.75 + 0.2, up = max(read(aside(o, vec2(Math.cos(a) * s, Math.sin(a) * s))).x.sub(high), 0).div(s).toVar(); shut.addAssign(up.div(sqrt(up.mul(up).add(1)))); } });   // (the sines of what stands round it: what that takes of the sky)
    return vec2(exp(thick.div(U.through).negate()).mul(U.floors.x.oneMinus()).add(U.floors.x), float(1).sub(shut.div(4).mul(U.hollow)).max(U.floors.y));
  };

  // Boiling foam is more than a height over a place, and it is no closed body: photograph 3150 has a front as torn water, ridges and skins and threads standing out of a milky inside, with holes one sees through and an edge
  // that ends in the air. So over the map's top lies a cloud with a density, and a line of sight goes on through it until it has met enough of it. Round heads that meet in creases look like soap; so it is their creases that stand out
  // (sharp ridges, round hollows between them), 24 and 12 cm apart, and what lies between the threads, 18, 9 and 4.5 cm apart, is worn away from outside, TEAR deep. All of it goes with the water: two sets, one let go while the other
  // is at its strongest, a little taller than wide, for it is flung up, and tumbles down the front as it goes (the tumbling: chosen, a twentieth of the way it runs). Shaped beside 3150 on a made-up front: chosen, all of these numbers.
  const SIDE = 0.675, SMALL = SIDE / 1.6, ridge = (v, from, to) => smoothstep(float(1).sub(from), float(1).sub(to), v);
  /** How far out the cloud stands at a place, 0 to 1.2; keep: where its threads are to be looked up there (one for each set), w: how large they are, 0 to 1; still: how smooth and milky it is there. */
  const cloud = (p, c, keep = null, calm = null) => { let sum = float(0); if (calm) calm.assign(0); for (const k of [0, 1]) {
    const d = k ? c.zw : c.xy, q = p.add(vec3(d.x, length(d).mul(0.05), d.y.negate())).add(k * 0.31), pull = texture3D(foam.heads, q.yzx.div(SIDE * 2.3), 0).toVar(), torn = q.add(vec3(pull.w, pull.x, pull.y).sub(0.5).mul(vec3(0.34, 0.12, 0.09))).toVar(), big = texture3D(foam.heads, torn.div(SIDE * 1.4), 0).toVar();
    // (its threads are bent by the ridges they stand on, so that they go every way, in fans and curls; some places have large ones, some small; and here and there there are none: 3150)
    if (keep) keep[k].assign(vec4(torn.add(big.xwx.mul(0.25)).zxy.add(big.w.mul(0.08)).div(SMALL * 1.7), smoothstep(0.35, 0.65, big.w)));
    if (calm) calm.addAssign(smoothstep(0.45, 0.7, pull.w.add(big.w).mul(0.5)).mul(fullAt(k)));
    sum = sum.add(pull.w.sub(0.5).mul(0.9).add(pull.x.sub(0.8).mul(0.8)).add(ridge(big.x, 0.02, 0.42).sub(0.45).mul(0.5)).add(ridge(big.y, 0.02, 0.45).sub(0.4).mul(0.25)).add(0.5).clamp(0, 1.2).mul(fullAt(k)));
  } return sum; };
  /** Its threads there, 0 to 1; fine: how much of the finest ones a picture point can still show. A set that is let go wears away, thin places first, and what is left of both stands: their mean would be flat, without a thread in it. (.18 and 2.3: so there is always as much of them, and a set is gone before it starts anew.) */
  const threads = (keep, calm, fine) => { const [a, b] = keep.map((q, k) => { const s = texture3D(foam.heads, q.xyz, 0).toVar(), mid = ridge(s.y, 0.1, 0.4).toVar(); return mix(max(mid, ridge(s.z, 0.12, 0.42).mul(0.8).mul(fine)), max(ridge(s.x, 0.08, 0.4), mid.mul(0.6)), q.w).sub(float(1).sub(fullAt(k)).mul(2).pow(2.3).mul(0.18)); }); return mix(max(a, b).clamp(0, 1), U.flat, calm.mul(U.calm)); };
  /** How dense it is, 0 to 1: f, m inside its outermost shape; s: how much of a front there is. */
  const dense = (f, th, s) => smoothstep(0, U.soft.mul(s), f.sub(U.tear.mul(s).mul(float(1).sub(th)))).mul(mix(U.thin, 1, smoothstep(0.03, U.core.mul(s).add(0.031), f)));
  // What every picture point meets, once a picture: seen[x, y] = how far along the ground, how much of the water it hides, its stage, how much of the sun gets there | seen[x, y + HIGH] = the way it faces (x, z), how much of the sky it sees, its height over calm water. Far 0: nothing within FAR. | seen[x, y + 2 HIGH] = the veil before it.
  const WIDE = 2048, MOST = 1536, HIGH = uniform(64, 'int'), seen = new THREE.StorageTexture(64, 3 * 64);   // (as large as the picture, by 64 points, and no larger than WIDE x MOST: update() sees to it. HIGH: the rows of each of the three)
  seen.type = THREE.HalfFloatType; seen.format = THREE.RGBAFormat; seen.colorSpace = THREE.NoColorSpace; seen.minFilter = seen.magFilter = THREE.NearestFilter; seen.generateMipmaps = false; seen.mipmapsAutoUpdate = false;
  const V = { size: uniform(new THREE.Vector2(1600, 900)), out: uniform(new THREE.Matrix4()), eye: uniform(new THREE.Vector3()), pixel: uniform(0.0008), tall: uniform(2.6), least: uniform(0.02) };   // (tall: no foam stands higher over calm water, m: a storm's does; least: the lines of sight that fall less than this meet nothing. An eye lower than the foam's tops sees them over the horizon: there lines that go up are followed as well, or the roofs over them stood there like ice)
  // Where the lines of sight of a square of 8 x 8 picture points begin: as far off as all of them pass free over the roofs, found once for the square with its steepest line and all the squares of the map it crosses
  const first = new THREE.StorageTexture(WIDE / 8, MOST / 8); first.type = THREE.HalfFloatType; first.format = THREE.RGBAFormat; first.colorSpace = THREE.NoColorSpace; first.minFilter = first.magFilter = THREE.NearestFilter; first.generateMipmaps = false; first.mipmapsAutoUpdate = false;
  const ways = (x, y) => { const uv = vec2(x, y).div(V.size).toVar(), w = V.out.mul(vec4(uv.x.mul(2).sub(1), uv.y.oneMinus().mul(2).sub(1), 0.5, 1)).toVar(); return w.xyz.div(w.w).sub(vec3(V.eye.x, V.eye.y.add(ctx.place.sea), V.eye.z)); };
  const start = Fn(() => {
    const x = int(globalId.x).toVar(), y = int(globalId.y).toVar(), falls = float(-1).toVar(), from = float(9).toVar(), upto = float(-9).toVar(), begin = float(0).toVar();
    for (const [i, j] of [[0, 0], [8, 0], [0, 8], [8, 8]]) { const d = ways(float(x.mul(8).add(i)), float(y.mul(8).add(j))).toVar(), u = turn(atan(d.z, d.x)).toVar(); falls.assign(max(falls, d.y.negate().div(length(d.xz)))); from.assign(min(from, u)); upto.assign(max(upto, u)); }
    // (looking down the square is wider than the four squares of the map that are asked: there every line looks for itself)
    If(falls.greaterThan(0.02).and(upto.sub(from).lessThan(3 * 8 / NA)).and(upto.greaterThan(0)).and(from.lessThan(1)), () => {
      const r = max(V.eye.y.sub(V.tall).div(falls), NEAR * 1.01).toVar(); from.assign(clamp(from, 0, 0.9999)); upto.assign(clamp(upto, 0, 0.9999));
      Loop({ start: int(0), end: int(160), type: 'int', condition: '<' }, () => {
        If(r.greaterThan(FAR), () => { begin.assign(FAR + 1); Break(); });
        const v = int(row(r).mul(NR / 8)).toVar(), top = float(-99).toVar(); for (let k = 0; k < 4; k++) top.assign(max(top, texture(roofs).load(ivec2(int(mix(from, upto, k / 3).mul(NA / 8)), v)).x));
        const free = V.eye.y.sub(falls.mul(r)).sub(top).toVar(); If(free.lessThanEqual(0), () => { Break(); });
        begin.assign(r); r.addAssign(r.mul(SPAN / NR).mul(clamp(free.div(falls.add(3)).div(r.mul(SPAN / NR)), 4, 8)));
      });
    });
    textureStore(first, ivec2(x, y), vec4(begin, 0, 0, 1)).toWriteOnly();
  })().compute([WIDE / 64, MOST / 64, 1], [8, 8, 1]);
  // The rings nearest to the eye at every picture point: how far off, m along the ground (sea.js draws it first, NEAREST). It goes along in seen's third part.
  const nearest = new THREE.RenderTarget(64, 64, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }), whole = uniform(1);
  const see = Fn(() => {
    const x = int(globalId.x).toVar(), y = int(globalId.y).toVar();
    If(float(x).lessThan(V.size.x).and(float(y).lessThan(V.size.y)), () => {
      const A = vec4(0).toVar(), B = vec4(0, 0, 1, 0).toVar(), C = vec4(0).toVar(), uv = vec2(float(x).add(0.5), float(y).add(0.5)).div(V.size), w = V.out.mul(vec4(uv.x.mul(2).sub(1), uv.y.oneMinus().mul(2).sub(1), 0.5, 1)).toVar(), d = w.xyz.div(w.w).sub(vec3(V.eye.x, V.eye.y.add(ctx.place.sea), V.eye.z)).toVar(), l = length(d.xz).toVar(), falls = d.y.negate().div(l).toVar(), g = d.xz.div(l).toVar(), u = turn(atan(g.y, g.x)).toVar();
      If(falls.greaterThan(V.least).and(u.greaterThan(0)).and(u.lessThan(1)), () => {
        const r = max(V.eye.y.sub(V.tall).max(0).div(falls.max(0.02)), NEAR * 1.01).max(texture(first).load(ivec2(x.div(8), y.div(8))).x).toVar(), high = float(0).toVar(), met = float(0).toVar(), before = r.toVar(), go = vec3(0).toVar(), c = vec4(0).toVar(), hit = vec4(0).toVar(), dr = float(0).toVar(), ux = int(clamp(u, 0, 0.9999).mul(NA / 8)).toVar();
        const keep = [vec4(0).toVar(), vec4(0).toVar()], calm = float(0).toVar(), cloudy = float(0).toVar(), still = float(1).toVar(), out_ = float(-1).toVar(), sum = vec4(0).toVar(), slant = sqrt(falls.mul(falls).add(1)).toVar(), stage = float(0).toVar();   // (cloudy: how much of a front there is here; still: how much of the light still comes through; sum: of what the cloud took of it: how much, how far off, how deep inside, how much thread)
        // (a change of height alone hardly moves a steep face: so the cloud pushes it as well, along the way it runs, by PUSH of its height)
        const PUSH = 0.14, ahead = () => go.xy.div(max(length(go.xy), 0.05)), pushed = (o, m) => aside(o, ahead().mul(m.mul(-PUSH)));
        const stands = (r, q) => { const h = V.eye.y.sub(falls.mul(r)).toVar(), back = read(vec2(u, row(r.add(0.15)))).toVar(), a = max(deepest(q), deepest(back)).toVar(), over = h.sub(q.x).toVar(); cloudy.assign(0); If(a.greaterThan(0.004).and(h.sub(max(q.x, back.x)).lessThan(a.mul(U.bound))), () => {
          const xz = U.eye.add(g.mul(r)), f = drifts(vec2(xz.x, xz.y.negate())).toVar();   // (the mean round about: a front's own sharp change of speed would crush its lumps to dust)
          go.assign(vec3(f.x, f.y.negate(), length(f.xy).mul(-0.35))); c.assign(comes(vec2(xz.x, xz.y.negate())).sub(f.xyxy.mul(h.mul(U.lean)))); cloudy.assign(a.div(foam.U.rough.mul(U.cloud)).min(1));   // (asked for at every step: taken once for a line of sight, where it first came near, it differed from row to row, and a steep face was torn into teeth)
          const m = cloud(vec3(U.eye.x.add(g.x.mul(r)), h, U.eye.y.add(g.y.mul(r))), c, keep, calm).sub(0.5).toVar(); q.assign(read(pushed({ g, r, uv: vec2(u, row(r)) }, m))); over.assign(h.sub(q.x).sub(m.mul(a))); }).Else(() => { over.subAssign(a.mul(U.bound)); }); return over; };
        // (water nearer than the map: such a line begins under it, and drew it as a wall at NEAR. It is left to the rings)
        If(r.lessThan(NEAR * 1.02).and(V.eye.y.sub(falls.mul(r)).lessThan(read(vec2(u, row(r))).x)), () => { r.assign(FAR + 1); A.x.assign(-1); });   // (-1: the line is under the foam's top already where the map begins: sea.js draws the rings themselves there, or a black slit gaped behind a crest at one's feet)
        Loop({ start: int(0), end: int(260), type: 'int', condition: '<', name: 'nth' }, ({ nth }) => {
          If(r.greaterThan(FAR), () => { Break(); });
          dr.assign(r.mul(SPAN / NR)); high.assign(V.eye.y.sub(falls.mul(r)));
          const free = high.sub(texture(roofs).load(ivec2(ux, int(row(r).mul(NR / 8)))).x).toVar();
          If(free.greaterThan(0), () => { before.assign(r); out_.assign(free.mul(-0.6)); r.addAssign(clamp(free.div(falls.add(3)), dr.mul(4), dr.mul(U.strides.x))); }).Else(() => {
            const q = read(vec2(u, row(r))).toVar(), over = stands(r, q).toVar(), next = clamp(over.div(falls.add(U.reach)), dr.mul(0.65), dr.mul(U.strides.y)).toVar(), step = U.step.mul(dr.mul(U.coarse).div(U.step).ceil()).toVar();
            If(over.lessThanEqual(0.001), () => {
              If(cloudy.lessThan(0.15), () => { met.assign(1); hit.assign(q); Break(); });
              // (.6: a face is steep, and height over it more than distance from it)
              const f = over.mul(-0.6).toVar(), th = threads(keep, calm, smoothstep(0.03, 0.015, r.mul(V.pixel))).toVar(), took = float(1).sub(exp(dense(f, th, cloudy).mul(U.dense).mul(step).mul(slant).negate())).mul(still).toVar();
              // (a step is longer than a thread is thick, and all that was met in one step looked equally deep: a front was laid out in flat slabs, and on the phone, whose steps are longer, a slope lay in rows like knitted cloth. So where the cloud begins between the last step and this one is worked out: a straight line between how deep both are)
              const back = f.sub(U.tear.mul(cloudy).mul(float(1).sub(th))).div(max(f.sub(out_), 1e-4)).clamp(0, 1).mul(select(sum.x.greaterThan(0), 0, 1)).mul(foam.U.side.mul(U.begins)).toVar();
              sum.addAssign(vec4(1, r.sub(r.sub(before).mul(back)), f.sub(f.sub(out_).mul(back)), th).mul(took)); still.subAssign(took); If(took.greaterThan(0), () => { stage.assign(q.w); }); hit.assign(q); next.assign(select(took.greaterThan(0.002), step, step.mul(U.skip)));
              If(still.lessThan(U.ends), () => { met.assign(2); Break(); });
            }).ElseIf(sum.x.greaterThan(0), () => {
              // (out of it again: what it took so far is a veil before whatever comes behind)
              If(C.y.equal(0), () => { C.x.assign(sum.y.div(sum.x)); }); C.y.addAssign(sum.x); sum.assign(vec4(0));
            });
            // (a line that skims the water from a low eye had used up its steps before it met the wave behind, and that wave stood there as bare blue water, in squares: from the 130th step on they grow longer)
            If(cloudy.lessThan(0.15), () => { next.mulAssign(float(nth.sub(130).max(0)).div(26).add(1)); });
            before.assign(r); out_.assign(over.mul(-0.6)); r.addAssign(next);
            // (in the cloud all lines of sight look at the same distances: each at its own, one point of the picture met a thread and the next passed it, and the shade was full of grain)
            If(cloudy.greaterThanEqual(0.15), () => { r.assign(max(floor(r.div(step).add(0.01)), floor(before.div(step).add(1.01))).mul(step)); });
          });
        });
        If(met.equal(0).and(sum.x.greaterThan(0)), () => { met.assign(2); });
        If(met.equal(0).and(r.lessThan(FAR)).and(falls.greaterThan(0)), () => { met.assign(1); before.assign(r); hit.assign(read(vec2(u, row(r)))); });   // (and one that still comes to no end ends on the water it is over)
        If(met.equal(1), () => { If(sum.x.greaterThan(0), () => { If(C.y.equal(0), () => { C.x.assign(sum.y.div(sum.x)); }); C.y.addAssign(sum.x); });
          const a = before.toVar(), b = r.toVar(); Loop({ start: int(0), end: int(4), type: 'int', condition: '<', name: 'half' }, () => { const c = a.add(b).mul(0.5).toVar(); const q = read(vec2(u, row(c))).toVar(); If(q.x.lessThan(V.eye.y.sub(falls.mul(c))), () => { a.assign(c); }).Else(() => { b.assign(c); hit.assign(q); }); }); r.assign(b); });
        If(met.equal(2), () => { r.assign(sum.y.div(sum.x)); hit.w.assign(stage); });
        If(met.greaterThan(0), () => {
          const o = { g, r, uv: vec2(u, row(r)).toVar() }, xz = U.eye.add(g.mul(r)).toVar(), h = V.eye.y.sub(falls.mul(r)).toVar(), q = hit, point = r.mul(V.pixel).toVar(), s = vec2(0).toVar(); If(q.y.greaterThan(0.003).or(met.equal(2)), () => { s.assign(slope(o, max(point.mul(1.2), select(met.equal(2), float(0.08), float(0.008))))); });   // (bare water and rock need none)
          // (water that stands upright beside a rock, one cell of the solver wide, had the look of a pane of green glass, for thin foam does not cling to it, below. In a storm sea.js paints the photographed foam on such places, laid from the side. wall: how much of one)
          const wall = float(0).toVar(); If(foam.U.side.greaterThan(0).and(met.equal(1)).and(q.w.greaterThanEqual(0)), () => { wall.assign(smoothstep(0.6, 1.1, length(slope(o, float(0.15)))).mul(foam.U.side)); If(wall.greaterThan(0), () => {
            // (asked for by its place alone it began and ended in straight upright edges: so up to a step aside, by its height too)
            const at = vec3(xz.x, h.sub(water.time.mul(0.6)), xz.y).toVar(), a = texture3D(foam.heads, at.div(1.9), 0).toVar(), b = texture3D(foam.heads, at.add(a.wxy.mul(0.2)).div(0.7), 0).toVar(), by = vec2(a.w.sub(0.5).add(b.w.sub(0.5).mul(0.5)), a.y.sub(0.6).add(b.w.sub(0.5).mul(-0.5))).mul(1.3).toVar();
            C.z.assign(a.w.mul(0.5).add(b.x.mul(0.3)).add(b.y.mul(0.2))); wall.mulAssign(smoothstep(0.35, 0.15, roller(vec2(xz.x.add(by.x), xz.y.add(by.y).negate())).y).mul(smoothstep(3.1, 2.5, read(aside(o, by)).w))); }); });
          const steep = max(length(s).div(2.5), 1).toVar(), n = vec3(s.x.div(steep).negate(), 1, s.y.div(steep).negate()).toVar();
          const lit = vec2(1).toVar(); If(q.w.greaterThanEqual(0), () => { lit.assign(light(o, max(h, q.x, read(o.uv).x).toVar())); }); const cover = q.y.toVar();
          // (thin foam does not cling to water that stands upright against a rock's side: drawn from above, a line of it there became a white stroke a metre high)
          If(met.equal(1).and(q.y.greaterThan(0.003)), () => { cover.mulAssign(max(foam.U.side, max(smoothstep(1.1, 0.5, length(slope(o, float(0.12)))), smoothstep(2.2, 2.8, q.w).mul(smoothstep(0.08, 0.25, roller(vec2(xz.x, xz.y.negate())).y))))); });   // (but a front's own face is white)
          // (round a front the water is full of bubbles: between its lumps one looks on milky water, not on clear, 3120 and 3150. How much: chosen)
          If(q.w.greaterThanEqual(0), () => { cover.assign(max(cover, smoothstep(0.12, 0.5, roller(vec2(xz.x, xz.y.negate())).y).mul(smoothstep(0.8, 1.6, q.w)).mul(0.24))); });
          If(met.equal(2), () => {
            // (whole: far off a low patch of it is a point or two of the picture high. There one point met it and the next the foam beside it, which is lit as a flat sheet is, and the patch was an island of grey specks: so there it is lit as that sheet. A front is high enough to keep its own light. 16 to 28 mm to a point: chosen)
            const plain = vec3(lit, cover).toVar(), whole = max(smoothstep(0.028, 0.016, point), smoothstep(0.3, 0.6, cloudy)).toVar();
            // (in its own shade: through how much of the cloud the sun's light comes, at three places on the way; but white foam all round throws a part of the light into its own shade: chosen. A cloud has no face that turns to the light)
            const p = vec3(xz.x, h, xz.y).toVar(), thick = float(0).toVar(); for (const [k, by] of [[0.04, 0.05], [0.1, 0.08], [0.22, 0.14]]) { const w = p.add(sun.mul(k)).toVar(), t = read(aside(o, w.xz.sub(xz))).toVar(), a = deepest(t).toVar(), f = (k > 0.05 ? t.x : t.x.add(cloud(w, c, keep, calm).sub(0.5).mul(a))).sub(w.y).mul(0.6); thick.addAssign(dense(f, k < 0.05 ? threads(keep, calm, float(1)) : float(0.45), a.div(foam.U.rough.mul(U.cloud)).clamp(0.1, 1)).mul(by)); }
            lit.x.mulAssign(exp(thick.div(U.hides).negate()).mul(float(1).sub(U.floor)).add(U.floor));
            // (deep between the threads one looks into milky water)
            const deep = sum.z.div(sum.x).toVar(), th = sum.w.div(sum.x).toVar(); lit.y.mulAssign(exp(deep.div(U.inside).negate()).mul(mix(U.between, 1, smoothstep(0.35, 0.9, th))).mul(0.8).add(0.2).mul(U.gain)); cover.assign(float(1).sub(smoothstep(0.02, 0.12, deep).mul(mix(U.milky, U.milks, foam.U.side)).mul(float(1).sub(th.mul(0.7)))));
            // (between its heaps, where less of the sky and of the sun gets, it is darker: 3150)
            If(foam.U.side.greaterThan(0), () => { lit.mulAssign(mix(float(1), mix(U.dell.oneMinus(), 1.06, smoothstep(0.36, 0.66, heaps(vec2(xz.x, xz.y.negate())))), foam.U.side.mul(cloudy))); });
            lit.assign(mix(plain.xy, lit, whole)); cover.assign(mix(plain.z, cover, whole));
          });
          // (where a front runs out over the rock, a hand or two deep, its mass is torn: white patches, and between them the strokes sea.js paints. As one body it lay on the dark rock like a cloth. Not the front's own face, which stands higher over the water there. How much is left goes by the depth: chosen)
          If(foam.U.side.greaterThan(0).and(q.w.greaterThan(2.4)), () => { const en = vec2(xz.x, xz.y.negate()).toVar(), S = water.shape(en).xw.toVar(), deep = S.y; If(deep.lessThan(0.4).and(h.sub(S.x).lessThan(U.torn.y)), () => {
            const at = vec3(xz.x.add(go.x.mul(0.1)), h, xz.y.add(go.z.mul(0.1))).toVar(), a = texture3D(foam.heads, at.div(1.3), 0).toVar(), b = texture3D(foam.heads, at.add(a.wxy.mul(0.15)).div(0.5), 0).toVar();
            wall.assign(max(wall, smoothstep(-0.05, 0.05, a.w.mul(0.5).add(b.w.mul(0.3)).add(b.x.mul(0.2)).sub(deep.mul(1.5).add(0.3))).mul(foam.U.side).mul(water.share(en)).mul(smoothstep(U.torn.y, U.torn.x, h.sub(S.x))))); }); });
          const f = normalize(n).toVar(); A.assign(vec4(r, cover, q.w, lit.x)); B.assign(vec4(f.x, f.z, lit.y, wall));
        });
      });
      C.w.assign(texture(nearest.texture).load(ivec2(x, y)).x.mul(whole));
      textureStore(seen, ivec2(x, y), A).toWriteOnly(); textureStore(seen, ivec2(x, y.add(HIGH)), B).toWriteOnly(); textureStore(seen, ivec2(x, y.add(HIGH.mul(2))), C).toWriteOnly();
    });
  })().compute([WIDE / 8, MOST / 8, 1], [8, 8, 1]);   // (in squares of 8 x 8, whose lines of sight go nearly the same way; update() says how many)
  /** What stands at a picture point: [vec4(far, cover, stage, sun), vec4(faces x, faces z, sky, height)], and the veil of thin foam before it: vec4(far, how much of it it hides, the pattern of steep water, how far off the nearest of the rings is). */
  const at = uv => { const q = ivec2(uv.mul(V.size)); return [texture(seen).load(q), texture(seen).load(q.add(ivec2(0, HIGH))), texture(seen).load(q.add(ivec2(0, HIGH.mul(2))))]; };
  const passes = [roll, carry, hold, fill, cap, start, see];
  return {
    /** How long a set of lumps lives, s, and how much its way is evened out: in a storm the water runs so fast that in the old time its lumps were drawn out into bands, like combed hair. On a change the sets go on where they are. */
    lives(s, even, anew) { const t = water.time.value; late.value = anew ? 0 : (late.value + t / LIFE.value - t / s) % 1; LIFE.value = s; U.even.value = even; },
    LIFE, start, fingers, roller, passes, nearest, whole, map, seen, drift, come, rolled, U, V, NEAR, FAR, weight, at,
    /** Before a picture: the camera, the picture's size, which way it looks (the page's angle from x to z), how wide. */
    update(camera, size, mid, wide) {
      const now = water.time.value; went.value = last === null || now < last ? 1 : now - last; last = now;
      const w = Math.min(2 * Math.PI, Math.ceil(wide * 10 + 0.5) / 10), d = w / NA, k = Math.max(1, size.x / WIDE, size.y / MOST), c = camera.position; U.eye.value.set(c.x, c.z); U.wide.value = w; U.mid.value = Math.round(mid / d) * d;
      camera.updateMatrixWorld(); V.size.value.set(Math.floor(size.x / k), Math.floor(size.y / k)); V.out.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); V.eye.value.set(c.x, c.y - ctx.place.sea, c.z); V.least.value = V.eye.value.y < V.tall.value ? -0.6 : 0.02;
      const wd = Math.ceil(V.size.value.x / 64) * 64, hg = Math.ceil(V.size.value.y / 64) * 64; if (seen.image.width !== wd || HIGH.value !== hg) { seen.setSize(wd, 3 * hg); HIGH.value = hg; } whole.value = k === 1 && this.first ? 1 : 0; this.first?.(V.size.value); V.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / V.size.value.y; see.dispatchSize = [Math.ceil(V.size.value.x / 8), Math.ceil(V.size.value.y / 8), 1]; start.dispatchSize = [Math.ceil(V.size.value.x / 64), Math.ceil(V.size.value.y / 64), 1]; if (passes.length) renderer.compute(passes);
    },
  };
}
