// The dry turf underfoot: wherever the land's map says grass (granite.js, turf), blades of its own stand round whoever walks there, out to REACH metres; beyond, the ground's own picture goes on. They take the colour the ground has at their foot, so a patch stays the patch one saw from afar.
// (The tall grass round the light and by the way was planted from photographs: place/grass.js. How a blade bends, sways and lets light through is taken from there; how thick and how high the turf stands is chosen.)
// Data (tools/grass/turf.py): where turf stands, in cells of 12.5 cm, and the height of the ground there. The rest is made here, tile by tile, when one comes near; which tufts are drawn is chosen anew only when one has moved or turned.
//   const turf = await createTurf(ctx) -> { group, U, drawn(): tufts and triangles } or null where there is no such data.   ?hide=turf leaves it out; lean 1: half the tufts; lean 2: none
import * as THREE from 'three/webgpu';
import { Fn, float, vec2, vec3, attribute, uniform, varyingProperty, cameraPosition, normalize, cross, dot, abs, sin, cos, fract, max, min, mix, pow, smoothstep, length } from 'three/tsl';
import { meadow } from '../shared/morning.js';

const TILE = 2, REACH = 11.5, DENSE = 150;                          // (tufts a square metre at one's feet)
const NEAR = { blades: 7, joints: 3, to: 4.5 }, FAR = { blades: 4, joints: 2 };
const FULL = 3.2, share = d => Math.min(1, (FULL / Math.max(d, 1e-3)) ** 1.25);    // (which part of them stands at d metres; farther off they are wider)
const hash = p => fract(sin(p).mul(43758.5453));

export async function createTurf(ctx) {
  const lean = ctx.lean ?? 0, dir = `${ctx.data}/turf/`, M = lean > 1 || !ctx.granite?.turf ? null : await fetch(dir + 'turf.json').then(r => (r.ok && /json/.test(r.headers.get('content-type') ?? '') ? r.json() : null)); if (!M) return null;
  const raw = new Uint8Array(await fetch(`${dir}${M.file}?${encodeURIComponent(M.of)}`).then(r => new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())), all = M.nx * M.nz, cover = raw.subarray(0, all), high = new Float32Array(all); if (raw.length !== all + 2 * M.cells) throw new Error('the map of the turf is broken');
  for (let c = 0, i = all, h = 0; c < all; c++) if (cover[c]) { h = (h + raw[i] + 256 * raw[i + M.cells]) & 65535; high[c] = h / 100; i++; }
  const { app, light: L } = ctx, U = { time: uniform(0), point: uniform(0.001), wind: uniform(new THREE.Vector2(0.86, -0.5)), strength: uniform(1), tall: uniform(new THREE.Vector2(0.09, 0.32)), gold: uniform(0.55) }, sun = vec3(...new THREE.Vector3(...ctx.place.sun.dir).normalize().toArray()), group = new THREE.Group(); group.name = 'turf underfoot';
  const lit = (s, k, b) => (L.on ? L.on(vec3(s, k, b), vec3(0, 1, 0)) : L.sun.mul(s).add(L.sky.mul(k)).add(L.bounce.mul(b)));

  // a tile's tufts: at chance places where the map has turf, in a chance order (whoever draws the first few has them evenly spread). The heights between cells are laid through those of the four round about that have turf
  const N = Math.round(TILE * TILE * DENSE * (lean ? 0.5 : 1)), tiles = new Map(), lump = (x, z) => 0.5 + 0.25 * (Math.sin(x * 2.1 + 1.7 * Math.sin(z * 1.3)) + Math.sin(z * 2.7 + 2.1 * Math.sin(x * 0.9 + 4)));
  const make = (i, j) => {
    let s = (Math.imul(i + 511, 73856093) ^ Math.imul(j + 1023, 19349663)) >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const at = new Float32Array(N * 4), look = new Uint8Array(N * 4); let n = 0, lo = Infinity, hi = -Infinity;
    for (let k = 0; k < N; k++) {
      const x = (i + rnd()) * TILE, z = (j + rnd()) * TILE, luck = rnd(), one = rnd(), u = (x - M.x0) / M.cell - 0.5, v = (z - M.z0) / M.cell - 0.5, a = Math.floor(u), b = Math.floor(v); if (a < 0 || b < 0 || a > M.nx - 2 || b > M.nz - 2) continue;
      let c = 0, w = 0, h = 0; for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const m = (b + q) * M.nx + a + p, g = (p ? u - a : 1 - u + a) * (q ? v - b : 1 - v + b); if (!cover[m]) continue; c += g * cover[m] / 7; w += g; h += g * high[m]; }
      if (c < 0.15 + luck * 0.7) continue; h /= w; lo = Math.min(lo, h); hi = Math.max(hi, h);
      const clump = lump(x, z); at.set([x, h - 0.012, z, (0.55 + 0.45 * clump * clump) * (0.6 + 0.4 * one) * Math.min(1, c * 1.2)], n * 4); look.set([rnd() * 255, rnd() * 255, 0, 0], n * 4); n++;
    }
    for (let k = 0; k < n; k++) look[k * 4 + 2] = Math.floor(k / n * 255); return { n, at: at.slice(0, n * 4), look: look.slice(0, n * 4), c: new THREE.Vector3((i + 0.5) * TILE, n ? (lo + hi) / 2 : 0, (j + 0.5) * TILE), r: n ? Math.hypot(TILE, TILE) / 2 + (hi - lo) / 2 + 0.1 : 0 };
  };

  const MOST = Math.ceil(Math.PI * (REACH + TILE) ** 2 * DENSE * 0.5), ring = ({ blades, joints }, last) => {
    const B = [], I = []; for (let b = 0; b < blades; b++) { const o = B.length / 3; for (let k = 0; k <= joints; k++) { if (k === joints) B.push(b, 1, 0); else B.push(b, k / joints, -1, b, k / joints, 1); } for (let k = 0; k < joints - 1; k++) I.push(o + k * 2, o + k * 2 + 1, o + k * 2 + 3, o + k * 2, o + k * 2 + 3, o + k * 2 + 2); I.push(o + joints * 2 - 2, o + joints * 2 - 1, o + joints * 2); }
    const g = new THREE.InstancedBufferGeometry(), dyn = (K, name, norm) => { const a = new THREE.InstancedBufferAttribute(new K(MOST * 4), 4, norm); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; }; g.setAttribute('position', new THREE.Float32BufferAttribute(B, 3)); g.setIndex(I);
    const at = dyn(Float32Array, 'tuft', false), lk = dyn(Uint8Array, 'look', true), seen = varyingProperty('vec3', 'vTurf'), mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    mat.positionNode = Fn(() => {
      const V = attribute('position', 'vec3'), F = attribute('tuft', 'vec4'), K = attribute('look', 'vec4'), t = V.y, s = K.x.mul(255).add(K.y.mul(7919)).add(V.x.mul(17.3)).toVar(), r = [1.7, 3.1, 5.3, 7.9, 11.3].map(k => hash(s.mul(0.137).add(k)).toVar()), foot = F.xyz, d = length(cameraPosition.sub(foot)).toVar(), land = ctx.granite.turf(foot);
      // (a tuft that is about to go, for the distance or its turn, sinks into the ground first; so do the blades that only the near ring has)
      const some = min(float(FULL).div(max(d, 1e-3)).pow(1.25), 1), end = smoothstep(REACH - 3.5, REACH - 0.3, d).toVar(), stay = smoothstep(0, 0.15, some.mul(1.15).sub(K.z)).mul(end.oneMinus()).mul(last ? 1 : V.x.greaterThan(FAR.blades - 0.5).select(smoothstep(NEAR.to - 1.8, NEAR.to - 0.4, d).oneMinus(), 1)).toVar();
      const turn = r[0].mul(6.2832), go = vec2(cos(turn), sin(turn)).toVar(), out = go.mul(r[1].sqrt()).mul(0.05), long = r[4].greaterThan(0.9).select(1.5, 1), h = F.w.mul(mix(U.tall.x, U.tall.y, r[2].mul(r[2]).mul(0.6).add(0.4))).mul(long).mul(stay.mul(0.8).add(0.2)).toVar();
      const lay = go.mul(r[3].mul(0.75).add(0.35)).add(U.wind.mul(0.18)), along = dot(foot.xz, U.wind).toVar(), gust = sin(along.mul(0.9).sub(U.time.mul(2.3))).mul(0.5).add(0.5).mul(sin(along.mul(0.23).sub(U.time.mul(0.61)).add(foot.x.mul(0.31))).mul(0.5).add(0.5)).toVar(), tremble = sin(U.time.mul(r[4].mul(4).add(5)).add(r[0].mul(40))).mul(0.1).add(sin(U.time.mul(1.9).add(r[1].mul(30))).mul(0.12)), sway = U.wind.mul(gust.mul(0.12).add(tremble.mul(gust.mul(0.7).add(0.3)))).mul(U.strength);
      const bend = lay.add(sway).toVar(), side = length(bend).toVar(), t2 = t.mul(t), P = foot.add(vec3(out.x, 0, out.y)).add(vec3(bend.x.mul(t2), t.sub(side.mul(side).mul(0.42).min(0.6).mul(t2)), bend.y.mul(t2)).mul(h)).toVar(), run = normalize(vec3(bend.x.mul(t).mul(2), float(1).sub(side.mul(side).mul(0.84).min(1.1).mul(t)), bend.y.mul(t).mul(2))).toVar(), look = normalize(cameraPosition.sub(P)).toVar(), wide = normalize(cross(run, look));
      // (as wide as leaves are, 3 to 6 mm at the foot, or else one point of the screen; where fewer stand they are wider)
      const w = max(r[2].mul(0.003).add(0.003).mul(mix(1, 1.8, smoothstep(3, 9, d))).mul(t2.mul(0.75).oneMinus()), d.mul(U.point).mul(mix(1.05, 0.5, t))).mul(0.5).mul(smoothstep(0, 0.4, stay));
      // light: the sun's share is swallowed among the leaves below, the sky from above; against the sun a dry leaf glows. The colour is the ground's there, dark at the foot, pale at the tip, no two alike; toward the end of the turf's reach a blade has the ground's own brightness
      const dense = mix(smoothstep(-0.1, 0.8, t), 0.75, end).toVar(), leaf = abs(dot(normalize(cross(run, vec3(go.y.negate(), 0.35, go.x))), sun)), through = pow(max(dot(look.negate(), sun), 0), 3).mul(L.photos).toVar(), own = mix(mix(L.grey.mul(0.1).add(0.42), 1.75, t).mul(r[4].mul(0.7).add(0.65)), 1, end);
      // (dry leaves are golden, as in 3208, hue 31 to 34, also where the ground between them is red-brown earth: their green lies at least `gold` of the way from their blue to their red)
      const earth = land.colour.toVar(), leafy = vec3(earth.r, max(earth.g, mix(min(earth.b, earth.r), earth.r, U.gold)), earth.b);
      // (under a closed sky the light comes from all of it, in among the leaves too: their feet are no black specks there, but a third as bright as the ground between them, as the gaps among the straw on 8009 are, 35 to 44 beside 84; chosen)
      const c = leafy.mul(meadow(L, leafy)).mul(own).mul(mix(vec3(1), vec3(1.12, 1.02, 0.84), t.mul(r[3]))).mul(mix(vec3(1), vec3(1.12, 1, 0.86), through)); seen.assign(c.mul(lit(land.light.x.mul(dense).mul(leaf.mul(0.62).add(0.24).add(through.mul(0.45))), land.light.y.mul(mix(L.grey.mul(0.3).add(0.25), 0.95, dense)), mix(0.1, 0.5, dense))));
      return P.add(wide.mul(V.z.mul(w)));
    })();
    mat.colorNode = seen; const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = -9.2; mesh.name = last ? 'turf far' : 'turf near'; group.add(mesh); return { g, sets: [at, lk], n: 0, tris: blades * (joints * 2 - 1) };
  };
  const near = ring(NEAR, false), far = ring(FAR, true), was = { p: new THREE.Vector3(1e9, 0, 0), q: new THREE.Quaternion(), w: 0, owed: false }, at = new THREE.Vector3(), q = new THREE.Quaternion(), front = new THREE.Vector3(), v = new THREE.Vector3();
  const k = Math.ceil(REACH / TILE), ROUND = []; for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) if (Math.hypot(i, j) * TILE < REACH + TILE * 1.5) ROUND.push([i, j]); ROUND.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  const choose = () => {
    const cam = app.camera; cam.getWorldPosition(at); cam.getWorldQuaternion(q); const h = app.renderer.domElement.height, w = h + cam.aspect + cam.fov; if (!was.owed && at.distanceTo(was.p) < 0.15 && Math.abs(q.dot(was.q)) > 0.99985 && was.w === w) return;
    const leap = at.distanceTo(was.p) > 3; was.p.copy(at); was.q.copy(q); was.w = w; was.owed = false; U.point.value = 2 * Math.tan(cam.fov * Math.PI / 360) / h; front.set(0, 0, -1).applyQuaternion(q); const half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * Math.hypot(1, cam.aspect)) + 0.05, ci = Math.floor(at.x / TILE), cj = Math.floor(at.z / TILE); let made = 0;
    for (const r of [near, far]) r.n = 0;
    for (const [di, dj] of ROUND) {
      const i = ci + di, j = cj + dj, id = `${i},${j}`; let t = tiles.get(id); if (!t) { if (made >= 4 && !leap) { was.owed = true; continue; } tiles.set(id, t = make(i, j)); made++; } if (!t.n) continue;   // (the nearest first, at most four new ones a picture; all at once for whoever was put down somewhere else)
      v.copy(t.c).sub(at); const d = v.length(); if (d - t.r > REACH || (d > t.r && Math.acos(Math.max(-1, Math.min(1, v.dot(front) / d))) - Math.asin(t.r / d) > half)) continue;
      const close = Math.max(0, d - t.r), r = close < NEAR.to ? near : far, n = Math.min(MOST - r.n, t.n, Math.ceil(t.n * share(close) * 1.15)); r.sets[0].array.set(t.at.subarray(0, n * 4), r.n * 4); r.sets[1].array.set(t.look.subarray(0, n * 4), r.n * 4); r.n += n;
    }
    if (tiles.size > 900) for (const [id, t] of tiles) if (Math.hypot(t.c.x - at.x, t.c.z - at.z) > REACH * 2) tiles.delete(id);
    for (const r of [near, far]) { r.g.instanceCount = r.n; if (r.n) for (const a of r.sets) { a.clearUpdateRanges(); a.addUpdateRange(0, r.n * 4); a.needsUpdate = true; } }
  };
  choose(); app.onFrame(() => { U.time.value = ctx.stop ?? app.time; choose(); });
  return { group, meta: M, U, drawn: () => ({ near: near.n, far: far.n, triangles: near.n * near.tris + far.n * far.tris }) };
}
