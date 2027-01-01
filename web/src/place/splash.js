// Splashes: water thrown up where it runs into rising rock.
//   const splash = createSplash(ctx, water, foam, light) -> { mesh, U, update(dt), again() }
// The solver knows one speed over the whole depth and throws nothing upwards. Water that meets a steep face is squeezed upward at two to three times the speed it arrives with (Cooker and Peregrine 1991, flip-through);
// how many times, and from what speed on anything leaves the water at all, was read from that morning's videos place by place, good to a third (water.json's `splash`: [name, east, north, east, north, reach, times, from, most]: a line
// and how far about it, m; m/s; no drop is thrown higher over calm water than `most`, half again the highest splash seen there). Drops fly free under gravity, with the air's drag for their size. They leave in fingers, as in
// photograph 3150: a jet's drops start at one place in one direction, each a little faster than the one below it, and so stand in the air as a thread that tears; a few are fine mist. Along a fresh front lumps tear off and are thrown a little
// ahead of it and up, .45 to .6 m over the crest at most (3150).
// The far ledge is another matter: the solver sees no blow there that would explain its jets. They are read straight from the video, two a minute, 1.3 to 3.0 m high, up for .6 s; each starts when one of the solver's breakers
// arrives there, height and width by chance.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, int, uint, vec2, vec3, vec4, float, uniform, instancedArray, instanceIndex, texture, max, min, clamp, mix, select, length, floor, exp, sin, cos, sqrt, smoothstep, step, hash, atomicAdd, varyingProperty, positionGeometry, cameraProjectionMatrix, cameraViewMatrix, cameraPosition, normalize, dot, cross } from 'three/tsl';

const N = 32768, G = 9.81, JET = 24;

export function createSplash(ctx, water, foam, light, relief) {
  const { renderer, scene } = ctx.app, sim = water.inner, I = water.M.inner, S = water.M.splash, NX = I.nx, NZ = I.nz, NN = NX * NZ, wat = sim.watA, bed = sim.bed;
  const U = { storm: uniform(0), dt: uniform(1 / 60), turn: uniform(0, 'uint'), level: uniform(ctx.place.sea), many: uniform(9), bursts: uniform(new THREE.Vector4(0.45, 110, 0.35, 0.6)), fringe: uniform(50), fingers: uniform(0.5), beads: uniform(new THREE.Vector3(0.0035, 0.014, 3)), drops: uniform(new THREE.Vector3(0.0014, 0.0095, 6)), least: uniform(1), lift: uniform(new THREE.Vector2(0.85, 0.06)), ahead: uniform(0.5), up: uniform(new THREE.Vector2(1.1, 1)), wind: uniform(new THREE.Vector3(1.5, 0, 0.6)), shutter: uniform(1 / 4000), eye: uniform(new THREE.Vector2()), pixel: uniform(0.0008), clump: uniform(new THREE.Vector2(0.03, 0.012)), mist: uniform(0.08), dense: uniform(0.07) };   // (many: drops a cell at a full blow, in a sixtieth of a second; bursts: which share of a front's cells throws a high finger in a third of a second, its drops in a sixtieth, how high, m, at 1.5 m/s and at 3 and more; fringe: the same along a front; mist: what share of them is a puff of mist: chosen)
  // what each cell's place throws: how many times its speed, from what speed on (0: nothing), how high at most
  const says = new Float32Array(NN * 4);
  for (let j = 0, c = 0; j < NZ; j++) for (let i = 0; i < NX; i++, c++) {
    const e = I.origin[0] + (i + 0.5) * I.dx, n = I.origin[1] + (j + 0.5) * I.dx; let best = Infinity, r = S.else;
    for (const [, e0, n0, e1, n1, reach, times, from, most] of S.places) { const l2 = (e1 - e0) ** 2 + (n1 - n0) ** 2, t = l2 ? Math.min(1, Math.max(0, ((e - e0) * (e1 - e0) + (n - n0) * (n1 - n0)) / l2)) : 0, d = Math.hypot(e - e0 - t * (e1 - e0), n - n0 - t * (n1 - n0)) / reach; if (d < 1 && d < best) { best = d; r = [times, from, most]; } }
    if (i > 6 && j > 6 && j < NZ - 7) says.set(r, c * 4);
  }
  const kind = instancedArray(says, 'vec4').toReadOnly();
  // a drop: where (east, level, north), how long it has been up | how fast, how big (below 0: a clump), m
  const P = instancedArray(new Float32Array(N * 4).map((_, i) => i % 4 === 3 ? 99 : 0), 'vec4'), V = instancedArray(N, 'vec4'), head = instancedArray(1, 'uint').toAtomic(), J = instancedArray(2, 'vec4');
  const chance = (k, seed) => hash(uint(instanceIndex).mul(2654435).add(U.turn.mul(9176)).add(uint(seed * 15487 + 11)).add(uint(k).mul(7793)));
  const put = (en, level, v, size) => { const slot = int(atomicAdd(head.element(0), uint(1)).mod(uint(N))).toVar(); P.element(slot).assign(vec4(en.x, level, en.y, 0)); V.element(slot).assign(vec4(v, size)); };
  const sizeOf = (k, speed) => select(chance(k, 1).greaterThan(U.mist), float(0.0018).add(chance(k, 2).pow(5).mul(0.0075)), U.clump.x.add(U.clump.y.mul(speed)).mul(chance(k, 2).add(0.5)).negate());   // (drops of .4 to 1.9 cm across, most of them small, as pictured in 3150; puffs of mist as wide as the splash is strong)

  const crest = (k, speed) => select(chance(k, 1).greaterThan(U.mist), U.drops.x.add(chance(k, 2).pow(U.drops.z).mul(U.drops.y)), U.clump.x.add(U.clump.y.mul(speed)).mul(chance(k, 2).add(0.5)).negate());   // (off a front and off rock near by: from fine spray to a few clear drops of 2 cm: counted in 3150, where some two hundred stand out over three metres of it)

  const bead = (k, speed) => select(chance(k, 1).greaterThan(U.mist), U.beads.x.add(chance(k, 2).pow(U.beads.z).mul(U.beads.y)), U.clump.x.add(U.clump.y.mul(speed)).mul(chance(k, 2).add(0.5)).negate());   // (in the high fingers and in the jets off rock the threads tear into larger ones: 2 to 5 cm across as pictured in 3150, the blur of their flight counted)

  const throwUp = Fn(() => {
    const c = int(instanceIndex), k = kind.element(c).toVar();
    If(k.x.greaterThan(0), () => {
      const b = sim.impact(c).toVar();
      If(b.x.greaterThan(k.y), () => {
        const x = float(c.mod(NX)), z = float(c.div(NX)), t = float(U.turn).div(60), away = length(vec2(x, z).mul(I.dx).add(vec2(I.origin[0], I.origin[1])).sub(U.eye)), many = int(floor(U.many.mul(U.storm.mul(1.6).add(1)).mul(mix(mix(0.15, 1, U.storm), 1, smoothstep(45, 15, away))).mul(U.dt.mul(60)).add(chance(0, 3)))).toVar();   // (far off a drop is a hundredth of a picture point: there fewer do)
        Loop({ start: int(0), end: many, type: 'int', condition: '<', name: 'nr' }, ({ nr }) => {
          // (the finger a drop belongs to: one or two to a cell, each for a seventh of a second, and in it one of five threads)
          const sheet = select(chance(nr, 15).lessThan(U.storm.mul(0.4)), float(1), float(0)).toVar(), aside = k => chance(nr, k).sub(0.5).mul(sheet), which = floor(chance(nr, 11).mul(1.6)), thread = floor(chance(nr, 13).mul(5)), own = s => hash(uint(c).mul(41).add(uint(which.mul(5).add(thread)).mul(5417)).add(uint(s * 113 + 7))).sub(0.5), of = s => hash(uint(c).mul(97).add(uint(which).mul(7919)).add(uint(floor(t.mul(7).add(hash(uint(c).mul(13)))).mul(613))).add(uint(s * 131 + 5))), along = chance(nr, 12).toVar();
          const en = vec2(x.add(of(1)).add(chance(nr, 4).mul(0.16)).add(aside(17).mul(2.4)), z.add(of(2)).add(chance(nr, 5).mul(0.16)).add(aside(18).mul(2.4))).mul(I.dx).add(vec2(I.origin[0], I.origin[1])).toVar();
          // (a splash has fingers: along the front its strength goes up and down over a step or so)
          const finger = sin(en.x.mul(3.1).add(t.mul(2.3))).add(sin(en.y.mul(4.3).sub(t.mul(1.7)))).add(sin(en.x.add(en.y).mul(7.7).add(t))).mul(0.11).add(0.82), speed = min(b.x.mul(k.x).mul(U.storm.mul(select(k.z.greaterThan(10), 0.4, 0.9)).add(1)), sqrt(k.z.add(U.storm.mul(5)).sub(b.w).max(0.2).mul(2 * G))).mul(finger).mul(of(3).pow(2).mul(0.75).add(0.25)).mul(along.mul(0.7).add(0.3)).toVar();
          const side = vec2(b.z.negate(), b.y), v = vec3(b.y, 0, b.z).mul(of(4).mul(0.55).sub(0.15).add(own(1).mul(0.24)).add(chance(nr, 8).mul(0.05))).add(vec3(side.x, 0, side.y).mul(of(5).sub(0.5).mul(0.6).add(own(2).mul(0.3)).add(chance(nr, 9).sub(0.5).mul(0.05)))).add(vec3(0, 1, 0)).add(vec3(aside(19), aside(20), aside(21)).mul(0.5)).mul(speed).toVar();   // (the puffs of a storm's sheet a step and more apart: all from one place they lay on each other as one white ball)
          // (a storm throws so many that a finger with little speed stood on the rock as a clump of white dots: the slower, the fewer)
          If(sheet.greaterThan(0).or(chance(nr, 22).lessThan(mix(1, smoothstep(1, 4, speed), U.storm.mul(4).min(1)))), () => { put(en, b.w.add(v.y.mul(U.dt).mul(chance(nr, 10))), v, select(sheet.greaterThan(0), speed.mul(0.03).add(0.09).mul(chance(nr, 16).add(0.5)).negate(), bead(nr, speed))); });   // (a storm's blow throws a sheet: white, and in shreds only at its rim)
        });
      });
    });
    // along a fresh front, near by: where the water boils, runs and stands steep
    const en = vec2(float(c.mod(NX)).add(chance(9, 40)), float(c.div(NX)).add(chance(9, 41))).mul(I.dx).add(vec2(I.origin[0], I.origin[1])).toVar(), near = smoothstep(34, 16, length(en.sub(U.eye))).toVar();
    If(near.greaterThan(0).and(wat.element(c).x.greaterThan(0.03)), () => {
      const whose = s => hash(uint(c).mul(89).add(uint(floor(float(U.turn).div(60).mul(6).add(hash(uint(c).mul(17)))).mul(619))).add(uint(s * 137 + 3)));   // (a finger to a cell, for a sixth of a second)
      en.assign(vec2(float(c.mod(NX)).add(whose(5)), float(c.div(NX)).add(whose(6))).mul(I.dx).add(vec2(I.origin[0], I.origin[1])));
      const s = water.A.plain(water.A.T.shape, en).toVar(), f = water.A.plain(water.A.T.flow, en).toVar(), run = length(f.xy).toVar(), front = smoothstep(3.2, 3.7, f.z).mul(smoothstep(0.3, 1.3, run)).mul(smoothstep(0.08, 0.35, length(s.yz))).mul(smoothstep(0.04, 0.12, s.w)).mul(step(whose(7), U.fingers)).toVar(), finger = float(0).toVar(); If(front.greaterThan(0).or(f.z.greaterThan(3.2)), () => { finger.assign(relief.fingers(en, relief.roller(en))); });
      // (most of them break off the tops of the few high fingers: relief.js)
      const whole = float(0).toVar(); whole.assign(front); front.assign(front.mul(0.25).add(smoothstep(0.08, 0.3, finger)));
      const crestAt = float(s.x).toVar(); If(front.max(whole).greaterThan(0), () => { const back = f.xy.div(max(run, 0.1)); crestAt.assign(max(s.x, max(water.A.plain(water.A.T.shape, en.sub(back.mul(0.3))).x, water.A.plain(water.A.T.shape, en.sub(back.mul(0.6))).x))); });   // (they leave from the crest, which stands behind the steep place: from the place itself they stayed inside the white mass)
      // (the few high ones: a thick root, some seven threads out of it, each a string of drops, the fastest foremost, as in 3150. Thrown within a tenth of a second)
      const beat = float(U.turn).div(60).mul(3).add(hash(uint(c).mul(29))).toVar(), burst = s => hash(uint(c).mul(101).add(uint(floor(beat)).mul(727)).add(uint(s * 139 + 9)));
      If(near.greaterThan(0.2).and(whole.greaterThan(0.25)).and(burst(0).lessThan(U.bursts.x)).and(beat.fract().lessThan(0.33)), () => {
        const top = sqrt(mix(U.bursts.z, U.bursts.w, smoothstep(1.5, 3, run)).mul(burst(1).mul(0.7).add(0.3)).mul(2 * G).add(U.storm.mul(1.2).mul(run.mul(run)).mul(smoothstep(3, 5, run)).mul(burst(1).mul(0.7).add(0.3)))).toVar(), way = f.xy.div(max(run, 0.1)).toVar(), root = en.add(way.mul(burst(2).mul(0.3))).toVar();
        Loop({ start: int(0), end: int(U.bursts.y.mul(U.dt.mul(60)).add(chance(9, 60))), type: 'int', condition: '<', name: 'nb' }, ({ nb }) => {
          const thread = floor(chance(nb, 61).pow(1.4).mul(7)), own = s => hash(uint(c).mul(43).add(uint(thread).mul(5023)).add(uint(floor(beat)).mul(331)).add(uint(s * 127 + 3))).sub(0.5), far = chance(nb, 62).toVar(), up = top.mul(far.mul(0.85).add(0.15)).mul(own(1).mul(0.5).add(0.85)).toVar();
          put(root.add(vec2(own(2), own(3)).mul(0.14)).add(vec2(chance(nb, 63), chance(nb, 64)).sub(0.5).mul(0.05)), crestAt.add(foam.tallest(f.z, s.w).mul(U.lift.x)).add(chance(nb, 65).mul(0.05)), vec3(f.x, 0, f.y).mul(burst(3).mul(0.5).add(0.6)).add(vec3(own(4), 0, own(5)).mul(up.mul(0.75))).add(vec3(chance(nb, 66).sub(0.5), 0, chance(nb, 67).sub(0.5)).mul(0.09)).add(vec3(0, up, 0)), bead(nb, float(1.5)));
        });
      });
      const many = int(floor(front.mul(near).mul(U.fringe).mul(U.dt.mul(60)).add(chance(9, 42)))).toVar();
      Loop({ start: int(0), end: many, type: 'int', condition: '<', name: 'nf' }, ({ nf }) => {
        const of = whose, along = chance(nf, 43).toVar(), up = of(1).pow(1.5).mul(U.up.y).add(U.up.x).mul(along.mul(0.75).add(0.25)).mul(run.clamp(1, 3.5)).toVar(), way = f.xy.div(max(run, 0.1)).toVar();   // (as fast up as the water runs there, and up to twice that in a few fingers: .1 to .5 m high at 2 m/s, as the jets in 3150 stand over their crest)
        put(en.add(vec2(chance(nf, 47), chance(nf, 48)).sub(0.5).mul(0.06)).add(way.mul(of(8).mul(U.ahead))), crestAt.add(foam.tallest(f.z, s.w).mul(U.lift.x)).add(finger.mul(0.9)).add(chance(nf, 44).mul(U.lift.y)), vec3(f.x, 0, f.y).mul(of(2).mul(0.5).add(0.75)).add(vec3(chance(nf, 45).sub(0.5).mul(0.25).add(of(3).sub(0.5)), 0, chance(nf, 46).sub(0.5).mul(0.25).add(of(4).sub(0.5)))).add(vec3(0, up, 0)), crest(nf, float(1.5)));
      });
    });
  })().compute(NN);

  // the far ledge's jets: J0 = time left, its speed, how wide, a rest after a breaker | J1 = where
  const [, fe, fn, fw] = S.far, cellAt = (e, n) => int(floor(n.sub(I.origin[1]).div(I.dx))).mul(NX).add(int(floor(e.sub(I.origin[0]).div(I.dx))));
  const wait = Fn(() => {
    const a = J.element(0).toVar(), came = float(0).toVar(); a.x.subAssign(U.dt); a.w.subAssign(U.dt);
    for (let i = 0; i < 6; i++) { const c = cellAt(float(fe - fw + 2 * fw * i / 5), float(fn + 1.5)), u = j => wat.element(j).yz.div(max(wat.element(j).x, 0.05)); came.assign(max(came, u(c.sub(1)).x.sub(u(c.add(1)).x).add(u(c.sub(NX)).y.sub(u(c.add(NX)).y)).div(2 * I.dx).mul(wat.element(c).x))); }
    If(came.greaterThan(S.farBreaker).and(a.w.lessThan(0)), () => {
      a.w.assign(3); If(chance(0, 20).lessThan(S.farShare), () => { a.x.assign(0.22); a.y.assign(sqrt(mix(float(1.3), float(3), chance(0, 21).pow(1.5)).mul(2 * G))); a.z.assign(mix(float(0.4), float(1.5), chance(0, 22))); J.element(1).assign(vec4(float(fe).add(chance(0, 23).sub(0.5).mul(2 * fw)), fn, 0, 0)); });
    });
    J.element(0).assign(a);
  })().compute(1);
  const jet = Fn(() => {
    const a = J.element(0), o = J.element(1); If(a.x.greaterThan(0).and(chance(0, 30).lessThan(U.dt.mul(60))), () => {
      const en = o.xy.add(vec2(chance(0, 31).sub(0.5).mul(a.z), chance(0, 32).sub(0.5).mul(0.4))).toVar(), c = cellAt(en.x, en.y), speed = a.y.mul(chance(0, 33).mul(chance(0, 34)).mul(0.8).oneMinus());
      put(en, wat.element(c).x.add(bed.element(c)), vec3(chance(0, 35).sub(0.5).mul(0.25), 1, chance(0, 36).sub(0.5).mul(0.25)).mul(speed), sizeOf(0, speed));
    });
  })().compute(JET);

  const fly = Fn(() => {
    const p = P.element(instanceIndex).toVar(), v = V.element(instanceIndex).toVar();
    If(p.w.lessThan(9), () => {
      // (the air holds a drop back by .75 Cd 1.2/1000 over its width; a clump is a cloud of fine drops, which it holds back soon)
      const small = v.w.lessThan(0), air = v.xyz.sub(U.wind.mul(select(small, float(1), float(0.3)))).toVar(), k = select(small, float(0.12), float(0.00045).div(max(v.w.mul(2), 1e-3)));
      v.xyz.addAssign(vec3(0, -G, 0).sub(air.mul(length(air)).mul(k)).mul(U.dt)); p.xyz.addAssign(v.xyz.mul(U.dt)); p.w.addAssign(U.dt);
      const x = int(floor(p.x.sub(I.origin[0]).div(I.dx))), z = int(floor(p.z.sub(I.origin[1]).div(I.dx))), inside = x.greaterThanEqual(0).and(z.greaterThanEqual(0)).and(x.lessThan(NX)).and(z.lessThan(NZ));
      If(inside.not(), () => { p.w.assign(99); }).Else(() => {
        const c = z.mul(NX).add(x).toVar(), ground = bed.element(c).add(wat.element(c).x);
        // (what comes down on rock wets it)
        If(p.y.lessThan(ground.sub(0.03)).and(v.y.lessThan(0)), () => { p.w.assign(99); water.A.foam.element(c).z.assign(1); });
      });
      P.element(instanceIndex).assign(p); V.element(instanceIndex).assign(v);
    });
  })().compute(N);

  // seen: a square about each, drawn out by how far it goes while the shutter is open; what is smaller than a picture point is as wide as one and as much fainter
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = N;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });   // (the picture's alpha is a mark for shell/app.js: it stays as it is)
  const uvs = varyingProperty('vec2', 'vDrop'), look = varyingProperty('vec4', 'vLook'), seat = varyingProperty('vec3', 'vSeat'), cut = varyingProperty('vec2', 'vCut');
  m.vertexNode = Fn(() => {
    const p = P.element(instanceIndex).toVar(), v = V.element(instanceIndex).toVar(), at = vec3(p.x, U.level.add(p.y), p.z.negate()).toVar(), way = vec3(v.x, v.y, v.z.negate()).toVar(), to = cameraPosition.sub(at).toVar(), far = length(to).toVar(), eye = to.div(max(far, 1e-3)).toVar();
    const clump = v.w.lessThan(0), age = p.w, live = select(clump, mix(float(0.5), float(1.1), hash(uint(instanceIndex).mul(31))).mul(U.storm.mul(0.9).add(1)), float(4)), point = far.mul(U.pixel).mul(U.least).toVar(), size = select(clump, v.w.negate().mul(age.mul(1.6).add(0.6).min(2)), v.w.min(mix(float(1), far.mul(U.pixel).mul(1.8).max(0.0025), U.storm.mul(4).min(1)))).toVar(), wide = max(size, point).toVar();
    const flat = way.sub(eye.mul(dot(way, eye))).toVar(), sp = length(flat).toVar(), up = select(sp.greaterThan(0.05), flat.div(max(sp, 1e-3)), vec3(0, 1, 0)).toVar(), side = normalize(cross(up, eye)).toVar(), own = wide.mul(select(clump, float(1), hash(uint(instanceIndex).mul(41)).pow(3).mul(1.2).add(1))).toVar(), long = own.add(sp.mul(U.shutter.add(U.storm.mul(4).min(1).mul(0.005))).mul(0.5)).toVar();   // (some are threads not yet torn into drops: up to twice as long as wide)
    // (drops stay whole, clumps thin out; a faint one that is drawn wider is fainter by as much)
    const see = select(clump, U.dense.mul(U.storm.mul(2.2).add(1)).mul(smoothstep(live, live.mul(0.35), age)).mul(smoothstep(0, 0.04, age)).mul(mix(float(1), smoothstep(0.26, 0.1, wide.div(far)), U.storm.mul(4).min(1))), mix(float(1), smoothstep(0.02, 0.1, age), U.storm.mul(4).min(1))).mul(size.div(wide).pow(2)).mul(own.div(long)).mul(select(age.lessThan(9), float(1), float(0))).mul(mix(float(1), smoothstep(1.2, 4, far), U.storm.mul(4).min(1)));   // (a storm's drops right before the eye stood there as white discs; just thrown they still are part of the white water; and they are drawn as long as they fly in a two-hundredth of a second, or each stood alone as a hard dot: chosen)
    uvs.assign(positionGeometry.xy); look.assign(vec4(see, select(clump, float(1), float(0)), hash(uint(instanceIndex).mul(17)), hash(uint(instanceIndex).mul(23)))); seat.assign(at); cut.assign(vec2(wide.div(foam.size), U.storm.mul(4).min(1).mul(smoothstep(0.075, 0.035, wide.div(far)))));   // (y: how torn a puff's rim is: a storm's, and only one that is small in the picture. Near the eye the tile's own shapes stood in it as splinters of glass)
    const w = at.add(side.mul(positionGeometry.x.mul(wide))).add(up.mul(positionGeometry.y.mul(long)));
    return select(see.greaterThan(0.004), cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(w, 1)), vec4(0, 0, -9, 1));
  })();
  m.colorNode = Fn(() => {
    const r = length(uvs).toVar(), drop = smoothstep(1, mix(0.55, 0.1, cut.y), r);
    // a puff of mist: soft to its rim
    const t = texture(foam.tile, uvs.mul(cut.x.max(cut.y.mul(0.12))).add(look.zw)).depth(0).level(2).toVar(), threads = smoothstep(1, 0, r.add(t.z.sub(0.4).mul(1.3).mul(cut.y))).mul(mix(1, smoothstep(1, 0.75, r), cut.y)).mul(t.z.mul(0.5).add(0.5));   // (in a storm, where many lie on each other, its rim is torn)
    return vec4(light(seat), select(look.y.greaterThan(0.5), threads, drop).mul(look.x));
  })();
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 31; scene.add(mesh);
  return {
    mesh, U, P, V, J, says,
    update(dt) { const c = ctx.app.camera.position; U.eye.value.set(c.x, -c.z); U.dt.value = dt; U.turn.value = (U.turn.value + 1) >>> 0; renderer.compute([throwUp, wait, jet, fly]); },
    again() { U.turn.value = 0; for (const b of [P, V, J]) { b.value.array.fill(0); if (b === P) for (let i = 3; i < N * 4; i += 4) b.value.array[i] = 99; b.value.needsUpdate = true; } },
  };
}
