// The ground in the rain: rock, walls, steps and grass get wet, water stands in the hollows and runs off along the joints and down the steep faces. One pass over the finished land, before the pools and the sea are drawn (they mirror and show the wet rock then): it finds
// the ground again by the picture's depth, as wet.js does, and is not there at all while the weather's numbers are 0.
//   const soaked = createSoaked(ctx, sky, sea) -> { mesh, U, ready(), come() }     visible by itself while ctx.weather's U.wet or U.pond is over 0. main.js calls ready() when the page is idle (the program is built) and come() at the first touch of the weather (the map, 450 KB)
// Where water stands and runs is worked out ahead on the very ground that is drawn (tools/rain/hollows.py, pack.py): every hollow filled up to its rim, and how many square metres of ground drain through each place. The drawn rock itself cuts the water's edge.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, Break, Discard, vec2, vec3, vec4, float, int, uniform, positionGeometry, cameraPosition, cameraViewMatrix, cameraWorldMatrix, cameraProjectionMatrix, cameraProjectionMatrixInverse, screenUV, screenSize, normalize, length, dot, cross, reflect, abs, max, min, mix, clamp, smoothstep, step, select, texture, texture3D, viewportTexture, pow, exp, fract, sin, floor, mat2 } from 'three/tsl';

export function createSoaked(ctx, sky, sea) {
  const W = ctx.weather.U, { depth } = sea.copies, heads = sea.foam.heads, lean = ctx.lean, time = W.time, LOOKS = lean ? 8 : 10;
  // (chosen: calm, how much of its grain wet rock loses near by; rich: how much deeper its colours get; relief: from which slope on a ring is a large drop's and where it counts whole; how much of its slope the small ones' keep and the large ones' have; rim: where the water's raised edge shines, m deep, and how much; floor: what the ground keeps of its light under a finger of water; soak, what wet rock keeps of its light and to which power (granite.js: photographs 3120 and 3124); plaster, steps, grass: what those keep; film: how much of a film lies on steep and on level faces; grain: how unevenly it lies on the crystals; lean: how far their flat faces lean from the rock's own, as a cosine; most: of the sky, at the most; tops: which of the grains' tops shine, from and to, and how much of the ground that is; gain: how much the rough film and those tops count; sheet: from which measure of the pattern on the film covers all, what a metre of hollow counts, and how much the grains' height;
  // pits: what a slope takes from the small pits, m, and what a metre of hollow gives; blur: the smaller copy of the sky it mirrors;
  // rough: lumps of the ground the drawn triangles leave out, m; pit: the small pits by rule: how many (more: fewer), how deep, m; absorb: 1/m; run: from how many m2 of ground a metre of breadth water is seen to run, and where it runs full; pace, m/s; white: of the threads where it falls steeply)
  const U = { soak: uniform(new THREE.Vector2(0.66, 1.15)), bright: uniform(1.2), calm: uniform(0.7), relief: uniform(new THREE.Vector4(0.04, 0.2, 0.5, 1.5)), rim: uniform(new THREE.Vector3(0.0004, 0.0014, 0.1)), floor: uniform(0.5), rich: uniform(1.18), plaster: uniform(0.82), steps: uniform(0.62), grass: uniform(0.72), film: uniform(new THREE.Vector2(0.6, 1.3)), grain: uniform(0.4), lean: uniform(0.35), most: uniform(0.55), tops: uniform(new THREE.Vector3(0.84, 0.98, 0.12)), gain: uniform(new THREE.Vector2(0.35, 0.6)), sheet: uniform(new THREE.Vector3(0.58, 8, 0.6)), pits: uniform(new THREE.Vector2(0.03, 12)), blur: uniform(3), rough: uniform(0.012), pit: uniform(new THREE.Vector2(0.1, 0.03)), absorb: uniform(new THREE.Vector3(1.6, 2.2, 3.4)), run: uniform(new THREE.Vector2(10, 300)), pace: uniform(0.55), white: uniform(0.35), rings: uniform(1), far: uniform(900), low: uniform(-0.35) };
  // (three puddles by choice, where the survey is flattest on the first stretch of the way, east, north, breadth of half, m, and the height of the ground there; the survey finds its next real hollow only at 44.6 east. A few cm deep)
  const POOLS = [[43.7, 26.1, 0.38, 7.07], [42.3, 29.0, 0.42, 6.43], [43.1, 24.8, 0.33, 6.31]];
  const spot = (w, format) => { const t = new THREE.DataTexture(new Uint8Array(w), 1, 1, format, THREE.UnsignedByteType); t.needsUpdate = true; return t; };
  const map = spot(4, THREE.RGBAFormat), flow = spot(1, THREE.RedFormat); flow.magFilter = flow.minFilter = THREE.LinearFilter;   // (map: the level in two bytes, how deep the hollow is, and nothing: read at the nearest cell; flow: the logarithm of what drains through, read evened out)
  const M = { from: uniform(new THREE.Vector2()), size: uniform(new THREE.Vector2(1, 1)), unit: uniform(0), deep: uniform(0), flow: uniform(12) };
  const before = viewportTexture(screenUV, float(0), new THREE.FramebufferTexture());
  // (lumps that come back nowhere, as in pools.js: the block of numbers `heads` is only a hand wide at that size, and its rows showed in a puddle seen from flat)
  const lump = q => { const i = floor(q), f = fract(q), u = f.mul(f).mul(f.mul(-2).add(3)), h = c => fract(sin(dot(i.add(c), vec2(12.9898, 78.233))).mul(43758.5453)); return mix(mix(h(vec2(0, 0)), h(vec2(1, 0)), u.x), mix(h(vec2(0, 1)), h(vec2(1, 1)), u.x), u.y).mul(2).sub(1); };
  const uneven = (at, wide) => { const n = float(0).toVar(); for (const [size, much] of [[0.4, 0.55], [0.15, 0.35], [0.06, 0.18]]) If(wide.lessThan(size * 0.6), () => { n.addAssign(lump(at.mul(mat2(0.8, 0.6, -0.6, 0.8)).div(size).add(size * 97)).mul(much).mul(smoothstep(size * 0.25, size * 0.6, wide).oneMinus())); }); return n; };
  // (what water gives back at an angle, c its cosine: Fresnel's own law for n = 1.333, both ways the light swings; Schlick's short form gives a seventh too much at 75 degrees)
  const fresnel = c_ => { const c = max(c_, 0.001).toVar(), g = c.mul(c).add(0.777).sqrt().toVar(), a = g.sub(c).div(g.add(c)).toVar(), b = c.mul(g.add(c)).sub(1).div(c.mul(g.sub(c)).add(1)).toVar(); return a.mul(a).mul(b.mul(b).add(1)).mul(0.5); };
  // (the sky as one sees it: the map for mirrors is bluer towards the sun, pools.js. Never brighter than 1.2, as in granite.js: when the sun comes back over wet rock its film would look like snow)
  const seenSky = (d, l) => { const map_ = sky.blurred(d, l).toVar(), hue = map_.mul(exp(sky.over(d))).toVar(), Y = vec3(0.2126, 0.7152, 0.0722); return min(hue.mul(dot(map_, Y).div(max(dot(hue, Y), 1e-4))), vec3(1.2)); };
  const back = d => float(1).div(d.mul(cameraProjectionMatrixInverse.element(2).w).add(cameraProjectionMatrixInverse.element(3).w)), away = uv => back(depth.sample(uv).level(0).r);   // (how far before the eye, m)
  const at = uv => { const far = away(uv).toVar(); return cameraWorldMatrix.mul(vec4(uv.x.mul(2).sub(1).mul(cameraProjectionMatrixInverse.element(0).x).mul(far), uv.y.oneMinus().mul(2).sub(1).mul(cameraProjectionMatrixInverse.element(1).y).mul(far), far.negate(), 1)).xyz; };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  m.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
  m.colorNode = Fn(() => {
    const z = depth.sample(screenUV).level(0).r.toVar(), was = before.sample(screenUV).toVar(); If(z.lessThanEqual(0), () => { Discard(); });
    const P = at(screenUV).toVar(), to = cameraPosition.sub(P).toVar(), far = length(to).toVar(), V = to.div(far).toVar(), high = P.y.sub(ctx.place.sea).toVar(); If(far.greaterThan(U.far).or(high.lessThan(U.low)), () => { Discard(); });
    const point = float(2).div(cameraProjectionMatrix.element(1).y).div(screenSize.y).mul(far).toVar();   // (as wide as a picture point there, m)
    const around = (mid, w, n) => { const sum = vec3(0).toVar(); for (let i = 0; i < n; i++) { const r = Math.sqrt((i + 0.5) / n), t = i * 2.39996; sum.addAssign(before.sample(mid.add(w.mul(vec2(r * Math.cos(t), r * Math.sin(t)))).clamp(0.001, 0.999)).rgb); } return sum.div(n); };   // (the picture's mean round a point, n looks along a spiral, as a sunflower's seeds lie: looks in rows wove a pattern like cloth out of the grain)
    // which way the ground faces, over some 5 cm each way, and more where a point is wider: the nearer side counts more, so that no edge stands in it. (torn: both sides lie elsewhere: blades of grass, an edge)
    const reach = clamp(float(0.05).div(point), 1.5, 28).toVar(), d3 = vec2(reach).div(screenSize).toVar(), torn = float(0).toVar();
    const side = v => { const a = at(screenUV.add(v)).sub(P).toVar(), b = P.sub(at(screenUV.sub(v))).toVar(), x = dot(a, a).toVar(), y = dot(b, b).toVar(); torn.assign(max(torn, min(x, y).sqrt().div(reach.mul(point)))); return a.mul(y.mul(y)).add(b.mul(x.mul(x))).div(x.mul(x).add(y.mul(y)).add(1e-12)); };
    const N = normalize(cross(side(vec2(0, d3.y)), side(vec2(d3.x, 0))).add(vec3(0, 1e-9, 0))).toVar(); N.assign(N.mul(dot(N, V).sign()));
    // (how hollow it is there, m: the ground a good foot to each side stands over it by so much. Water gathers there: the film, and the small pits. Much more than that is an edge before other ground, not a hollow)
    const wideways = v => { const m = at(screenUV.add(v)).add(at(screenUV.sub(v))).mul(0.5).sub(P); const h = dot(m, N).toVar(); return clamp(h, -0.03, 0.03).mul(smoothstep(0.2, 0.08, abs(h))); }, d30 = vec2(clamp(float(0.35).div(point), 3, 150)).div(screenSize).toVar(), hollow = float(0).toVar(); If(point.lessThan(0.1).and(N.y.greaterThan(0.2)), () => { hollow.assign(wideways(vec2(d30.x, 0)).add(wideways(vec2(0, d30.y))).mul(0.5)); });
    // what it is: rock, wall, steps by the picture's alpha; grass by its colour
    const wall = step(0.88, was.a).mul(step(was.a, 0.92)).toVar(), stair = step(0.92, was.a).mul(step(was.a, 0.96)).toVar(), rock = wall.add(stair).oneMinus().clamp(0, 1).toVar();
    const light = ctx.light.from(N).add(ctx.light.sun.mul(0.35)).toVar(), own = clamp(was.rgb.div(max(light.mul(U.bright), vec3(1e-3))), 1e-4, 0.95).toVar(), Y = vec3(0.2126, 0.7152, 0.0722), grey = dot(own, Y).toVar(), green = smoothstep(0.12, 0.4, own.y.sub(own.z).div(max(own.y, 1e-3))).mul(smoothstep(-0.12, 0.04, own.y.sub(own.x.mul(0.93)).div(max(own.y, 1e-3)))).mul(rock).toVar();
    // how wet: first in spots, then all of it; what hangs over stays drier
    const n = texture3D(heads, P.add(vec3(P.z.mul(0.21), 0, P.x.mul(-0.21))).div(1.7), 0).toVar(), fine = vec4(0.8, 0.8, 0.8, 0.5).toVar(); If(point.lessThan(0.05), () => { fine.assign(texture3D(heads, P.div(0.11), 0)); }); const blot = clamp(fine.w.mul(0.6).add(n.w.mul(0.4)), 0, 1).toVar(), under = smoothstep(-0.35, 0.12, N.y).toVar();
    const wet = smoothstep(blot.mul(0.55), blot.mul(0.55).add(0.45), W.wet).mul(under).toVar();
    // a wall is less wet and in streaks that run down from its ledges
    // (what stands out over it, a sill, a ledge, the roof's edge: found in the picture's depth straight above. Close under it the wall stays drier, farther down it the water comes off in streaks)
    const shelter = float(0).toVar(), drips = float(0).toVar();
    If(wall.greaterThan(0).and(N.y.lessThan(0.5)), () => { for (const h of [0.12, 0.3, 0.6, 1.1, 1.8]) { const Q = P.add(vec3(0, h, 0)).toVar(), q = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(Q, 1))).toVar(), out = dot(at(q.xy.div(q.w).mul(vec2(0.5, -0.5)).add(0.5).clamp(0.001, 0.999)).sub(Q), normalize(vec3(N.x, 0, N.z))).toVar(), juts = smoothstep(0.03, 0.08, out).mul(smoothstep(1.2, 0.8, out)).toVar(); if (h < 0.5) shelter.assign(max(shelter, juts.mul(1 - h))); drips.assign(max(drips, juts.mul(1.15 - h * 0.45))); } });
    const wallwet = wet.toVar();
    If(wall.greaterThan(0), () => { const streak = texture3D(heads, P.mul(vec3(1, 0.06, 1)).div(0.5), 0).w.mul(0.6).add(texture3D(heads, P.mul(vec3(1, 0.1, 1)).div(0.13), 0).w.mul(0.4)).toVar(); wallwet.assign(wet.mul(mix(smoothstep(0.35, 0.7, streak).mul(drips.mul(0.6).add(0.4)).add(0.3).mul(shelter.mul(0.8).oneMinus()), 1, smoothstep(0.4, 0.8, N.y)))); });
    const soaked = own.pow(vec3(U.soak.y)).mul(U.soak.x).div(own).toVar(), dry = smoothstep(0.8, 1.35, high).mul(0.75).add(0.25).toVar();   // (dry: by the sea the rock is dark already)
    const keep = mix(vec3(1), mix(soaked, vec3(U.grass), green), wet.mul(dry).mul(rock)).mul(mix(1, U.steps, wet.mul(stair))).mul(mix(1, U.plaster, wallwet.mul(wall))).toVar();
    const broad = texture3D(heads, P.add(vec3(P.z.mul(0.31), 0, P.x.mul(-0.27))).div(5.3), 0).w.toVar();   // (as n, three times as wide)
    // standing water: where the drawn ground, with the lumps its triangles leave out, lies lower than the level
    const cell = vec2(P.x, P.z.negate()).sub(M.from).div(M.size).toVar(), on = step(0, min(min(cell.x, cell.y), min(cell.x.oneMinus(), cell.y.oneMinus()))).mul(rock).toVar();
    const c = texture(map, cell).level(0).mul(255).round().toVar(), s = c.x.add(c.y.mul(256)).mul(M.unit).toVar(), full = W.pond.toVar(), stands = float(-1).toVar();
    If(s.greaterThan(0.001).and(on.greaterThan(0)), () => { stands.assign(s.sub(c.z.mul(M.deep).mul(full.oneMinus())).sub(P.y)); If(abs(stands).lessThan(0.03), () => { stands.subAssign(uneven(P.xz, point.div(max(V.y, 0.05))).mul(U.rough)); }); });
    // (small pits, a hand to an arm wide, which the survey does not know: by rule, only on level bare rock and near by. Dark places of the rock's own picture lie lower: they fill first)
    If(N.y.greaterThan(0.94).and(point.lessThan(0.014)).and(rock.greaterThan(0)).and(green.lessThan(0.5)).and(full.greaterThan(0)), () => {
      const pit = n.w.sub(0.5).mul(1.1).add(broad.sub(0.5).mul(0.7)).add(hollow.mul(U.pits.y)).add(grey.oneMinus().sub(0.6).mul(0.25)).sub(mix(1.1, U.pit.x, full)).mul(U.pit.y).sub(smoothstep(0.985, 0.94, N.y).mul(U.pits.x)).sub(green).sub(smoothstep(0.006, 0.014, point)).toVar();
      If(pit.greaterThan(-0.012), () => { stands.assign(max(stands, pit.add(lump(P.xz.div(0.11)).mul(0.25).add(fine.w.sub(0.5).mul(0.3)).mul(U.pit.y)))); });
    });
    If(point.lessThan(0.02).and(full.greaterThan(0)).and(length(P.xz.sub(vec2(43, -26.6))).lessThan(4)), () => {
      // (at its brim the water goes round the grains and hand-wide humps that the drawn ground is too smooth for, m)
      const brim = lump(P.xz.div(0.13)).mul(0.007).add(lump(P.xz.div(0.04)).mul(0.004)).add(fine.w.sub(0.4).mul(0.012)).toVar();
      for (const [e, n, wide, y] of POOLS) { const d = P.xz.sub(vec2(e, -n)).div(wide).toVar(), q = dot(d, d).toVar(); If(q.lessThan(4), () => { const h = uneven(P.xz.add(e), point).mul(0.45).add(1).sub(q).mul(0.045).min(0.03).add(clamp(float(y).sub(P.y), -0.05, 0.02).mul(0.6)).sub(max(float(y).sub(P.y).sub(0.03), 0).mul(2)).sub(full.oneMinus().mul(0.03)).toVar(); stands.assign(max(stands, h.add(brim.mul(smoothstep(0.022, 0.006, h))))); }); }
    });
    const soft = point.mul(0.7).div(max(V.y, 0.15)).mul(0.25).add(0.0012).clamp(0.0012, 0.04).toVar(), water = smoothstep(soft.negate(), soft, stands).mul(smoothstep(0, 0.03, full)).mul(rock).mul(smoothstep(0.35, 0.6, N.y)).toVar();
    // (all that follows only where the ground itself is seen, not under standing water)
    const slope = vec2(0).toVar(), known = float(0).toVar(), out = was.rgb.toVar(); If(water.lessThan(0.995), () => {
      // (water between the grains evens them out: near by, the harsh salt and pepper of dry granite gets calmer, towards what the picture holds there from one grain to the next)
      const even = was.rgb.toVar(); If(point.lessThan(0.0055).and(rock.greaterThan(0)).and(green.lessThan(0.9)), () => { const d = vec2(clamp(float(0.0034).div(point), 0.9, 6)).div(screenSize).toVar(), sum = around(screenUV, d, 5).toVar(); even.assign(mix(even, sum, wet.mul(green.oneMinus()).mul(U.calm).mul(smoothstep(0.006, 0.003, point)))); });
      const rich = even.mul(keep).toVar(); out.assign(max(mix(vec3(dot(rich, Y)), rich, mix(1, U.rich, wet.mul(rock).mul(dry))), 0)); const level = smoothstep(0.75, 0.97, N.y).toVar(), near = smoothstep(0.03, 0.006, point).toVar(), whole = smoothstep(4, 2, torn).toVar();
      // what drains through here
      const drains = texture(flow, cell.add(vec2(fine.x, fine.z).sub(0.8).mul(0.09).div(M.size))).level(0).r.mul(255).div(M.flow).mul(on).toVar(), run = smoothstep(U.run.x.log2(), U.run.y.log2(), drains).mul(W.share).mul(green.mul(0.7).oneMinus()).toVar();   // (log2 of m2 a metre)
      // the film: it mirrors the sky, broad and dull on the crystals, smoother where water runs or stands
      const lies = mix(U.film.x, U.film.y, smoothstep(0.45, 0.9, N.y)).mul(rock.add(stair.mul(0.9)).add(wall.mul(wallwet))).mul(green.mul(0.85).oneMinus()).mul(whole).mul(wet).toVar();
      // (broken: the grains' tops and small flat faces lean away from the eye and throw the sky back, most where one looks along the rock; the rest is rough, hides much of itself at that angle and stays dark. More of them where the film is thick, in patches and where water comes together. What is finer than a picture point counts as its mean)
      const thick = smoothstep(0.36, 0.66, n.w.mul(0.5).add(broad.mul(0.5)).add(run.mul(0.35))).mul(0.8).add(0.2).toVar();
      const tops = (q, size) => mix(smoothstep(U.tops.x, U.tops.y, q.y.add(q.z).mul(0.5)), U.tops.z, smoothstep(size * 0.18, size * 0.5, point)), faces = max(tops(fine, 0.012), tops(n, 0.12).mul(0.6)).mul(thick).mul(rock.add(stair.mul(0.6)).add(wall.mul(0.15))).mul(green.oneMinus()).toVar();   // (tops: an eighth of the ground on the mean, worked out from the block's own numbers)
        // (and in sheets, where so much runs together that it covers the grains: nearly as good a mirror as a puddle, by the angle at each place and never more. They thin out: over a hand's breadth the grains come through one after the other, the high ones first; far off that is a soft edge)
      const grains = fine.y.add(fine.z).mul(0.5).sub(0.8).mul(smoothstep(0.012, 0.003, point)).toVar(), wide_ = mix(0.035, 0.11, smoothstep(0.002, 0.012, point)).toVar();
      const film = n.w.mul(0.6).add(broad.mul(0.4)).add(fine.w.sub(0.5).mul(0.06)).add(hollow.mul(U.sheet.y)).add(run.mul(0.3)).sub(U.sheet.x).toVar(), sheet = smoothstep(wide_.negate(), wide_, film.sub(grains.mul(U.sheet.z))).mul(clamp(W.share.mul(2).add(W.pond.mul(0.12)), 0, 1)).mul(rock.add(stair)).toVar();
      const ring = vec2(0).toVar(); If(point.lessThan(0.008).and(level.greaterThan(0.01)).and(sheet.greaterThan(0.01)), () => { slope.assign(ctx.rings.slope(P.xz, point.div(max(V.y, 0.08).sqrt())).mul(U.rings)); known.assign(1); ring.assign(slope.mul(level).mul(smoothstep(0.008, 0.005, point))); });
      const face = normalize(N.add(vec3(fine.x, fine.y, fine.z).sub(0.8).mul(U.grain).mul(near)).add(vec3(ring.x.negate(), 0, ring.y.negate()).mul(0.5))).toVar();
      const nv = max(dot(face, V), 0).toVar(), dry_ = fresnel(nv).mul(thick.mul(U.gain.x).add(0.2)).add(fresnel(nv.sub(U.lean)).mul(faces).mul(U.gain.y)).toVar();
      const smooth = normalize(N.add(vec3(fine.x, fine.y, fine.z).sub(0.8).mul(0.07).mul(near)).add(vec3(ring.x.negate(), 0, ring.y.negate()).mul(0.7))).toVar();
      const F = mix(min(dry_.mul(lies), U.most), fresnel(dot(smooth, V)).mul(min(lies, 1)), sheet).toVar(), R = reflect(V.negate(), normalize(mix(face, smooth, sheet))).toVar(); R.y.assign(max(R.y, 0.03));
      F.mulAssign(smoothstep(0.007, 0.018, F));   // (below a hundredth of the sky nobody can tell it, and nothing more is worked out)
      const dull = vec3(0).toVar(), sees = N.y.mul(0.5).add(0.5).toVar(); If(F.greaterThan(0).or(run.greaterThan(0.04)), () => { dull.assign(seenSky(normalize(R), U.blur)); }); out.assign(out.mul(F.oneMinus()).add(dull.mul(F).mul(sees)));
      // water running: a pattern drawn out downhill that goes down with it, in two turns that fade into each other
      If(run.greaterThan(0.04), () => {
        const down = normalize(vec3(N.x, 0, N.z).sub(N.mul(dot(vec3(N.x, 0, N.z), N))).add(vec3(0, -1e-5, 0))).toVar(), steep = N.y.abs().oneMinus().toVar(), v = U.pace.mul(steep.sqrt().mul(1.6).add(0.35)).toVar(), sum = float(0).toVar();
        for (const o of [0, 0.5]) { const t = fract(time.mul(0.9).add(o)).toVar(), q = P.sub(down.mul(v).mul(t.div(0.9))).add(o * 3.7).toVar(); const s = texture3D(heads, q.div(0.3), 0).x.toVar(); if (!lean) If(point.lessThan(0.04), () => { s.assign(s.add(texture3D(heads, q.add(down.mul(0.09)).div(0.3), 0).x).add(texture3D(heads, q.sub(down.mul(0.09)).div(0.3), 0).x).div(3)); }); sum.addAssign(s.mul(t.mul(2).sub(1).abs().oneMinus())); }
        const thread = smoothstep(0.95, 0.55, sum.add(run.oneMinus().mul(0.35))).mul(smoothstep(0.04, 0.08, run)).mul(run).toVar(), white = smoothstep(0.86, 1.25, sum.add(run.mul(0.25))).mul(smoothstep(0.12, 0.45, steep)).mul(smoothstep(0.35, 0.8, run)).mul(U.white).mul(whole).toVar();
        out.assign(mix(out, out.mul(0.8).add(dull.mul(max(nv, 0.1).oneMinus().pow(4).mul(0.5).add(0.03)).mul(sees)), thread.mul(whole)));
        out.assign(mix(out, ctx.light.from(vec3(0, 1, 0)).mul(0.62).add(ctx.light.sun.mul(0.2)), white));
      });
    });
    If(water.greaterThan(0.004), () => {
      const deep = max(stands, 0).toVar(), S = P.add(V.mul(deep.div(max(V.y, 0.1)))).toVar(), wide = point.div(max(V.y, 0.08).sqrt()).toVar(), calm = smoothstep(0, 0.006, deep).mul(0.75).add(0.25), a = vec2(0).toVar(); If(known.lessThan(0.5), () => { slope.assign(ctx.rings.slope(S.xz, wide).mul(U.rings)); }); { const l = length(slope).toVar(); a.assign(slope.mul(calm).mul(mix(U.relief.z, U.relief.w, smoothstep(U.relief.x, U.relief.y, l)))); } const up = normalize(vec3(a.x.negate(), 1, a.y.negate())).toVar(), R = reflect(V.negate(), up).toVar(); R.y.assign(max(R.y, 0.02)); R.assign(normalize(R));
      const f = fresnel(dot(V, up)).mul(smoothstep(0, 0.003, deep).mul(0.5).add(0.5)).add(smoothstep(0, U.rim.x, deep).mul(smoothstep(U.rim.y, U.rim.x, deep)).mul(U.rim.z).mul(smoothstep(0.006, 0.002, point))).min(1).toVar(), long = deep.mul(float(1).add(float(1).div(float(1).sub(V.y.mul(V.y).oneMinus().div(1.777)).sqrt()))), ground = (() => { const mid = screenUV.add(a.mul(deep.add(0.003)).mul(0.3).div(max(far, 0.5))).toVar(), w = vec2(clamp(mix(0.0008, 0.013, smoothstep(0.003, 0.024, deep)).div(point), 0.9, 16)).div(screenSize).toVar(), sum = before.sample(mid.clamp(0.001, 0.999)).rgb.toVar(); If(point.lessThan(0.005), () => { sum.assign(around(mid, w, lean ? 6 : 12)); }); return sum; })(), bottom = ground.mul(soaked).mul(mix(1, U.floor, smoothstep(0, 0.014, deep))).mul(exp(long.negate().mul(U.absorb))).toVar(), seen = seenSky(R, float(1)).toVar();
      // (the many small drops only make it uneven; the rings one sees are the large ones', from above by the ground that swims under them, from flat by the sky)
      // (ground: seen through moving water, softer than bare, the more the deeper: at the brim the grains go on under it)
      // (S: where the look meets the water, P the ground under it: a ray that set out from there struck the puddle's own floor)
      // (what stands beyond it is mirrored as in calm water, the rings only change how strongly: along rays that go up and down with every ring a tuft of grass broke into specks)
      R.assign(vec3(V.x.negate(), max(V.y, 0.02), V.z.negate()).normalize());
      // (looked up in the picture along the mirrored ray, each place nearly twice as far as the one before, from a hand's breadth on: the near bank stands in it down to the water)
      // (in the picture's own numbers a ray is a straight line: its two ends once, then a sum a step)
      const eye = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(S, 1))).toVar(), on_ = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(R, 0))).toVar(), place = l => eye.add(on_.mul(l)).toVar(), uvOf = q => q.xy.div(q.w).mul(vec2(0.5, -0.5)).add(0.5), hides = away;
      const from = float(0).toVar(), go = float(0.05).toVar();
      Loop({ start: int(0), end: int(LOOKS), type: 'int', condition: '<' }, () => {
        const q = place(go), uv = uvOf(q).toVar(); If(q.w.lessThan(0.05).or(uv.x.lessThan(0)).or(uv.x.greaterThan(1)).or(uv.y.lessThan(0)).or(uv.y.greaterThan(1)), () => { Break(); });
        const below = q.w.sub(hides(uv)).toVar();
        If(below.greaterThan(0.01).and(below.lessThan(go.sub(from).mul(1.2).add(0.15))), () => {
          const a = from.toVar(), b = go.toVar(); for (let i = 0; i < 3; i++) { const h = a.add(b).mul(0.5).toVar(), ch = place(h), hit = ch.w.greaterThan(hides(uvOf(ch))); a.assign(select(hit, a, h)); b.assign(select(hit, h, b)); }
          const t = uvOf(place(b)).toVar(), over = smoothstep(-0.002, 0.01, at(t).y.sub(S.y)), inside = over.mul( smoothstep(0, 0.04, min(min(t.x, t.x.oneMinus()), min(t.y, t.y.oneMinus())))); seen.assign(mix(seen, before.sample(t.clamp(0.001, 0.999)).rgb.mul(mix(1, 0.6, W.wet)), inside)); Break();
        });
        from.assign(go); go.mulAssign(lean ? 1.9 : 1.7);
      });
      out.assign(mix(out.max(0).sqrt(), mix(bottom, seen, f).max(0).sqrt(), water).pow(2));
    });
    return vec4(out, was.a.sub(water.mul(0.008)));
  })();
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 28; mesh.name = 'soaked'; mesh.visible = false;
  // (a file that fails is asked for again, three times. Urgent, shared/line.js: they are asked for only when somebody turns the weather, and in a slow line they stood behind 100 MB of finer pictures, 14 s until the first cloud)
  const get = async (url, as) => { for (let i = 0; ; i++) try { const r = await fetch(url, { urgent: true }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return await r[as](); } catch (e) { if (i > 2) throw e; await new Promise(ok => setTimeout(ok, 400 << i)); } };
  const come = async () => {
    const dir = `${ctx.data}/rain/`, J = await get(dir + 'ground.json', 'json'), [w, h] = J.size, k = w * h, a = new Uint8Array(k * 4), f = new Uint8Array(k);
    const raw = new Uint8Array(await new Response((await get(`${dir}${J.file}?${J.bytes}`, 'blob')).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    // (four planes, one byte a cell, each the difference to its neighbour in the west. In pieces, with room for a picture between them: in one it took 15 to 28 ms, some 100 on a telephone, just when somebody touches the slider)
    const rest = () => new Promise(ok => setTimeout(ok, 0));
    for (let p = 0; p < 4; p++) for (let y = 0, i = p * k; y < h; y++) { for (let x = 0, v = 0, j = p < 3 ? y * w * 4 + p : y * w, d = p < 3 ? 4 : 1, to = p < 3 ? a : f; x < w; x++, i++, j += d) to[j] = v = (v + raw[i]) & 255; if (y % 300 === 299) await rest(); }
    for (const [t, data] of [[map, a], [flow, f]]) { await rest(); t.dispose(); t.image = { data, width: w, height: h }; t.unpackAlignment = 1; t.needsUpdate = true; ctx.app.renderer.initTexture(t); }
    M.from.value.set(...J.from); M.size.value.set(w * J.step, h * J.step); M.unit.value = J.unit; M.deep.value = J.deep; M.flow.value = J.flow;
  };
  let there = false, shows = false; const show = () => { const now = there && (W.wet.value > 0 || W.pond.value > 0); if (now !== shows) mesh.visible = shows = now; }, ready = async () => { mesh.visible = true; const done = ctx.app.prepare(mesh, ctx.weather.goal > 0); await done; mesh.visible = false; ctx.app.scene.add(mesh); there = true; };
  ctx.app.onFrame(show);
  return { mesh, U, ready, come };
}
