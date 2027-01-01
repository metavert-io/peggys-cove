// The dry grass round the light: stalks of the last summer, knee-high where 3169 and 3118 show them, the low russet turf between, a few dead twigs. Every blade is a bent ribbon of its own.
// Data (tools/grass/plant.py): some 18000 tufts, each with its place on the page's own ground, its height, one of six tones taken from the photographs, and how much sun its foot and its tip get; and the mat of turf they grow
// out of, a skin on a 10 cm grid that rises out of the rock where the grass begins. So the ground under the blades is dark turf, and far off it takes the blades' own mean colour: no ring shows where they thin out.
// Near by a tuft has seven blades of four joints, farther off four of two; with the distance fewer tufts are drawn, and no blade narrower than a point of the screen. A tuft that goes grows thin first. Which tufts are drawn is
// worked out again only when the viewer has moved or turned.
// From afar (tools/grass/photo1 to photo4.py) one sees the photographs' own grass: 3169 and 3118, cut out hair by hair, are thrown from where they were taken onto a shell as high as the grass stands. It comes in between 5.5 and 9.5 m,
// while the blades go down into the turf one by one, each at a distance of its own, so nothing changes at once; and it holds only for who looks more or less the way the photographs do. From elsewhere the stalks stay, as thin as
// they are: a point wide at least, but only as opaque as their true width.
//   const grass = await createGrass(ctx) -> { group, meta, U, drawn(): blades and triangles of the last choice } or null where there is no such data. ctx: { app, light, place, lean, data }. Moves by app.time (ctx.stop holds it, as it holds the sea), so it stands when the page does
//   ?hide=grass leaves it out; lean 1: half the tufts; lean 2: the mat alone
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, float, vec2, vec3, vec4, attribute, uniform, varyingProperty, positionWorld, cameraPosition, normalize, cross, dot, abs, sin, cos, fract, floor, max, texture, min, mix, pow, smoothstep, length, select, step } from 'three/tsl';
import { loadPicture } from '../shell/picture.js';
import { meadow } from '../shared/morning.js';

const NEAR = { blades: 7, joints: 4, to: 9 }, FAR = { blades: 4, joints: 2 };
const FULL = 7, LEAST = 0.5;        // (all tufts out to FULL m; how many at least, far off: chosen by the frame time)
const OPEN = [5.5, 9.5], SAME = [0.80, 0.95];   // (m: where the photographs' grass comes in; cosine between one's look and the photograph's: from 37 to 18 degrees)
const share = d => Math.max(LEAST, Math.min(1, (FULL / Math.max(d, 1e-3)) ** 1.05));

const hash = p => fract(sin(p).mul(43758.5453));
// value noise on the ground, 0..1
// (over whatever is there, sea and sky too; the picture's alpha says what a point belongs to (shell/app.js) and stays as it was)
const OVER = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const clampTo = (u, [, , w, h]) => u.clamp(vec2(0.5, 0.5), vec2(w - 0.5, h - 0.5));
const lumps = p => { const i = floor(p).toVar(), f = fract(p).toVar(), u = f.mul(f).mul(f.mul(-2).add(3)).toVar(), h = q => fract(sin(dot(q, vec2(127.1, 311.7))).mul(43758.5453)); return mix(mix(h(i), h(i.add(vec2(1, 0))), u.x), mix(h(i.add(vec2(0, 1))), h(i.add(vec2(1, 1))), u.x), u.y); };

export async function createGrass(ctx) {
  const dir = `${ctx.data}/grass/`, M = await fetch(dir + 'grass.json').then(r => (r.ok && /json/.test(r.headers.get('content-type') ?? '') ? r.json() : null)); if (!M) return null;
  const raw = await fetch(dir + M.file + `?${encodeURIComponent(M.made)}`).then(r => new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  const { app, light: L } = ctx, lean = ctx.lean ?? 0, [e0, , , n1] = M.box, u8 = (o, n) => new Uint8Array(raw, o, n), steps = (o, n) => { const d = new Int16Array(raw, o, n), a = new Uint16Array(n); for (let i = 0, s = 0; i < n; i++) a[i] = s = (s + d[i]) & 65535; return a; };
  const U = { time: uniform(0), point: uniform(0.001), wind: uniform(new THREE.Vector2(0.86, -0.5)), strength: uniform(1), foot: uniform(new THREE.Vector3(1.3, 1.55, 1.6)), tip: uniform(new THREE.Vector3(1.6, 1.95, 1.95)) };   // (foot, tip: the low turf against its six tones, near by, after the tuft at the pool in 3208: 101/83/64 there, 90/68/49 with the tones alone. wind: where it blows to, x east, z south: off the sea, over the left shoulder of who looks at the light; chosen)
  const group = new THREE.Group(), S = new THREE.Vector3(...ctx.place.sun.dir).normalize(), sun = vec3(S.x, S.y, S.z), lit = (s, k, b) => (L.on ? L.on(vec3(s, k, b), vec3(0, 1, 0)) : L.sun.mul(s).add(L.sky.mul(k)).add(L.bounce.mul(b))); group.name = 'grass';

  // the photographs' grass
  const F = M.far, seenAt = new Float32Array(F ? M.mat.across * M.mat.down : 0); let agree = null, own = null;
  if (F) {
    const [bin, picture] = await Promise.all([fetch(dir + F.file + `?${encodeURIComponent(M.made)}`).then(r => new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), loadPicture(dir + F.picture + `?${encodeURIComponent(M.made)}`)]);
    picture.colorSpace = THREE.SRGBColorSpace; picture.flipY = false; picture.generateMipmaps = true; picture.minFilter = THREE.LinearMipmapLinearFilter; picture.magFilter = THREE.LinearFilter; picture.anisotropy = 4;
    const { across: w, down: h, cell } = M.mat, bits = new Uint8Array(bin, F.at.mask, Math.ceil(w * h / 8)), d = new Int16Array(bin, F.at.y, F.points), sure = F.at.seen.map(o => new Uint8Array(bin, o, F.points)), at = new Int32Array(w * h).fill(-1), P = new Float32Array(F.points * 3), G = new Uint8Array(F.points * 4), I = [];
    for (let q = 0, i = 0, y = 0; q < at.length; q++) if (bits[q >> 3] & (128 >> (q & 7))) { at[q] = i; y += d[i]; P.set([e0 + (q % w + 0.5) * cell, F.base + y * F.step, -(n1 - (Math.floor(q / w) + 0.5) * cell)], i * 3); G.set([sure[0][i], sure[1][i], 0, 0], i * 4); seenAt[q] = Math.max(sure[0][i], sure[1][i]); i++; }
    for (let q = 0; q < at.length - w; q++) { if (q % w === w - 1) continue; const [a, b, c, e] = [at[q], at[q + 1], at[q + w], at[q + w + 1]]; if (a >= 0 && b >= 0 && c >= 0 && e >= 0) I.push(a, c, b, b, c, e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('sure', new THREE.BufferAttribute(G, 4, true)); g.setIndex(I);
    own = new Uint8Array(M.mat.points * 4); F.at.own.forEach((o, c) => { const a = new Uint8Array(bin, o, M.mat.points); for (let i = 0; i < a.length; i++) own[i * 4 + c] = a[i]; });
    const S2 = F.photographs, eye = S2.map(p => vec3(p.eye[0], p.eye[2], -p.eye[1])), dir3 = v => vec3(v[0], v[2], -v[1]); agree = P => { const v = normalize(cameraPosition.sub(P)); return eye.map(e => smoothstep(SAME[0], SAME[1], dot(v, normalize(e.sub(P))))); };
    const mat = new THREE.MeshBasicNodeMaterial({ ...OVER, side: THREE.DoubleSide }), tex = texture(picture); mat.alphaTest = 0.02; U.photograph = uniform(1);
    mat.colorNode = Fn(() => {
      const p = positionWorld, near = agree(p), sure = attribute('sure', 'vec4'), d = length(p.sub(cameraPosition));
      const one = S2.map((q, i) => { const v = p.sub(eye[i]), z = max(dot(v, dir3(q.ahead)), 0.1), u = vec2(dot(v, dir3(q.right)), dot(v, dir3(q.down))).div(z).sub(vec2(...q.low)).div(q.step), k = clampTo(u, q.at); return { c: tex.sample(k.add(vec2(q.at[0], q.at[1])).div(vec2(...F.size))), w: (i ? sure.y : sure.x).mul(near[i]).toVar() }; });
      // (the photograph one looks along counts; between the two it goes over quickly, or every hair would be there twice)
      const k = one.map(o => pow(o.w, 6).toVar()), all = max(k[0].add(k[1]), 1e-6), c = one[0].c.mul(k[0]).add(one[1].c.mul(k[1])).div(all).toVar();
      const seen = c.rgb.mul(F.scale).mul(U.photograph).mul(L.day).toVar(); return vec4(seen.mul(meadow(L, seen, 0.65, 0.26, 0.9)), c.a.mul(max(one[0].w, one[1].w)).mul(smoothstep(OPEN[0], OPEN[1], d)));
    })();
    const mesh = new THREE.Mesh(g, mat); mesh.name = 'photographs'; mesh.renderOrder = 32; group.add(mesh);
  }
  const photo = P => (agree ? max(...agree(P)) : float(0)), underPhoto = (x, z) => { if (!F) return 0; const i = Math.floor((x - e0) / M.mat.cell), j = Math.floor((z + n1) / M.mat.cell); return seenAt[Math.min(M.mat.down - 1, Math.max(0, j)) * M.mat.across + Math.min(M.mat.across - 1, Math.max(0, i))]; };

  // the mat; far off it has the photographs' own light, some 10 cm of it to a point, and the stalks that stand on it have that of their root
  let ownAt = () => [0, 0, 0]; const light8 = v => { const c = pow(v, 2.2).mul(F?.scale ?? 1).mul(L.day).toVar(); return c.mul(meadow(L, c, 0.5, 0.26, 0.9)); };   // (that morning's light is in them: shared/skylight.js, day)
  {
    const m = M.mat, bits = u8(m.at.mask, Math.ceil(m.across * m.down / 8)), n = m.points, y = steps(m.at.y, n), at = new Int32Array(m.across * m.down).fill(-1), P = new Float32Array(n * 3), G = new Uint8Array(n * 4), [ms, mt, mc] = [m.at.sun, m.at.tone, m.at.cover].map(o => u8(o, n)), I = [];
    for (let q = 0, i = 0; q < at.length; q++) if (bits[q >> 3] & (128 >> (q & 7))) { at[q] = i; P.set([e0 + (q % m.across + 0.5) * m.cell, M.base + y[i] / 1000, -(n1 - (Math.floor(q / m.across) + 0.5) * m.cell)], i * 3); G.set([ms[i], mt[i], mc[i], 0], i * 4); i++; }
    for (let q = 0; q < at.length - m.across; q++) { if (q % m.across === m.across - 1) continue; const a = at[q], b = at[q + 1], c = at[q + m.across], d = at[q + m.across + 1]; if (a >= 0 && b >= 0 && c >= 0 && d >= 0 && Math.max(mc[a], mc[b], mc[c], mc[d]) > 2) I.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('given', new THREE.BufferAttribute(G, 4, true)); if (own) g.setAttribute('own', new THREE.BufferAttribute(own, 4, true)); ownAt = (x, z) => { const i = own ? at[Math.min(m.down - 1, Math.max(0, Math.floor((z + n1) / m.cell))) * m.across + Math.min(m.across - 1, Math.max(0, Math.floor((x - e0) / m.cell)))] : -1; return i < 0 ? [0, 0, 0] : [own[i * 4], own[i * 4 + 1], own[i * 4 + 2]]; }; g.setIndex(I); g.computeVertexNormals();
    const mat = new THREE.MeshBasicNodeMaterial(); mat.colorNode = Fn(() => {
      const p = positionWorld, q = p.xz, d = length(p.sub(cameraPosition)).toVar(), given = attribute('given', 'vec4'), N = normalize(attribute('normal', 'vec3'));
      // (dead leaves lying every way: lumps of three sizes, the smallest gone where a point covers them)
      const a = lumps(q.mul(9)).toVar(), b = lumps(q.mul(vec2(61, 37)).add(a.mul(5))), c = lumps(q.mul(vec2(97, 211)).add(a.mul(9))), fine = smoothstep(6, 26, d).oneMinus(), g = mix(a.mul(0.5).add(0.25), a.mul(0.3).add(b.mul(0.35)).add(c.mul(0.35)), fine).toVar(), clump = lumps(q.mul(2.1)).mul(0.6).add(lumps(q.mul(4.7).add(7)).mul(0.4)).toVar();
      const turf = mix(vec3(...M.tones[0]).mul(0.45), vec3(...M.tones[2]), smoothstep(0.25, 0.8, g)), all = mix(vec3(...M.tones[1]), vec3(...M.tones[4]), given.y.mul(0.8).add(a.mul(0.2))).toVar(), far = smoothstep(own ? 5 : 6, own ? 12 : 26, d);
      const s = given.x.mul(max(dot(N, sun), 0).mul(0.8).add(0.12));   // (among the blades little sun reaches it; far off it stands for the blades, which are lit whichever way the ground leans)
      all.mulAssign(meadow(L, all));
      If(given.z.lessThan(a.mul(0.3).add(b.mul(0.3)).add(c.mul(0.3)).add(0.02)), () => Discard());   // (the edge frays: tufts of turf on bare rock, not a cut-out)
      return mix(turf.mul(U.foot).mul(1.3).mul(lit(s.mul(0.75), 0.45, 0.22)), own ? light8(attribute('own', 'vec4').rgb).mul(mix(g.mul(2).sub(1).mul(0.9).add(1), g.mul(2.6).sub(0.3), fine)).mul(clump.mul(0.8).add(0.6)) : all.mul(lit(given.x.mul(0.46), 0.6, 0.3)).mul(g.mul(1.3).add(0.3)).mul(smoothstep(0.2, 0.75, clump).mul(0.75).add(0.6)), far);
    })();
    const mesh = new THREE.Mesh(g, mat); mesh.name = 'turf'; mesh.renderOrder = -9.4; group.add(mesh);
  }

  if (lean > 1) return { group, meta: M, U, drawn: () => ({ blades: 0, triangles: 0 }) };

  // the tufts, tile by tile, in each tile in a chance order: whoever takes the first few of a tile has them evenly spread
  const T = M.tufts, A = M.at, tx = u8(A.x, T), tz = u8(A.z, T), ty = steps(A.y, T), [th, tt, tk, tf, tp] = [A.height, A.tone, A.kind, A.foot, A.tip].map(o => u8(o, T)), place = new Float32Array(T * 4), look = new Uint8Array(T * 4), kinds = new Uint8Array(T * 4), roots = new Uint8Array(T * 4), tiles = [];
  for (const [i, j, from, count] of M.tiles) {
    let lo = Infinity, hi = -Infinity; const x0 = e0 + i * M.tile, z0 = -n1 + j * M.tile;
    for (let t = from; t < from + count; t++) { const y = M.base + ty[t] / 1000; lo = Math.min(lo, y); hi = Math.max(hi, y); place.set([x0 + tx[t] / 255 * M.tile, y, z0 + tz[t] / 255 * M.tile, th[t] / 255 * M.tall], t * 4); look.set([tt[t], tf[t], tp[t], Math.floor((t - from) / count * 255)], t * 4); kinds.set([tk[t] * 100, (t * 97) & 255, (t * 57 + (t >> 8) * 31) & 255, underPhoto(place[t * 4], place[t * 4 + 2])], t * 4); roots.set(ownAt(place[t * 4], place[t * 4 + 2]), t * 4); }
    tiles.push({ from, count, c: new THREE.Vector3(x0 + M.tile / 2, (lo + hi) / 2 + 0.2, z0 + M.tile / 2), r: Math.hypot(M.tile, M.tile) / 2 + (hi - lo) / 2 + 0.4 });
  }
  const tones = M.tones.map(c => vec3(...c)), toneOf = v => tones.slice(1).reduce((c, t, i) => mix(c, t, v.sub(i).clamp(0, 1)), tones[0]);
  const ring = ({ blades, joints, to }, last) => {
    const B = [], I = []; for (let b = 0; b < blades; b++) { const o = B.length / 3; for (let k = 0; k <= joints; k++) { if (k === joints) B.push(b, 1, 0); else B.push(b, k / joints, -1, b, k / joints, 1); } for (let k = 0; k < joints - 1; k++) I.push(o + k * 2, o + k * 2 + 1, o + k * 2 + 3, o + k * 2, o + k * 2 + 3, o + k * 2 + 2); I.push(o + joints * 2 - 2, o + joints * 2 - 1, o + joints * 2); }
    const g = new THREE.InstancedBufferGeometry(), dyn = (K, name, norm) => { const a = new THREE.InstancedBufferAttribute(new K(T * 4), 4, norm); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; }; g.setAttribute('position', new THREE.Float32BufferAttribute(B, 3)); g.setIndex(I);
    const at = dyn(Float32Array, 'tuft', false), lk = dyn(Uint8Array, 'look', true), kd = dyn(Uint8Array, 'kindOf', true), rt = last && own ? dyn(Uint8Array, 'root', true) : null; g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, ...(last ? { ...OVER, depthWrite: false } : {}) }), seen = varyingProperty('vec3', 'vGrass'), thin = varyingProperty('float', 'vThin');
    mat.positionNode = Fn(() => {
      const V = attribute('position', 'vec3'), F = attribute('tuft', 'vec4'), K = attribute('look', 'vec4'), Q = attribute('kindOf', 'vec4'), b = V.x, t = V.y.toVar(), stalk = step(0.2, Q.x).mul(step(Q.x, 0.6)).toVar(), twig = step(0.6, Q.x).toVar();
      const s = Q.y.mul(255).add(Q.z.mul(7919)).add(b.mul(17.3)).toVar(), r = [1.7, 3.1, 5.3, 7.9, 11.3].map(k => hash(s.mul(0.137).add(k)).toVar()), foot = F.xyz, eye = cameraPosition.sub(foot).toVar(), d = length(eye).toVar();
      // (a tuft beyond the share that is drawn at this distance grows thin before it goes; so do the blades that only the near ring has)
      const all = max(float(FULL).div(max(d, 1e-3)).pow(1.05).min(1), LEAST).mul(lean ? 0.5 : 1), stay = smoothstep(0, 0.12, all.mul(1.12).sub(K.w)).toVar(), off = smoothstep(8, 30, d).toVar(), low = stalk.oneMinus().mul(twig.oneMinus()).toVar(), under = photo(foot).mul(Q.w).toVar(), gone = fract(K.w.mul(37.7).add(Q.y.mul(5.3))).mul(5).add(5.5).toVar(), up = smoothstep(gone.sub(0.8), gone.add(0.8), d).mul(under).oneMinus().toVar(), more = last ? smoothstep(14, 26, d).mul(low).oneMinus() : select(b.greaterThan(FAR.blades - 0.5), smoothstep(to - 3, to - 0.5, d).oneMinus(), 1);
      const turn = r[0].mul(6.2832).toVar(), go = vec2(cos(turn), sin(turn)).toVar(), out = go.mul(r[1].sqrt()).mul(mix(0.055, 0.075, stalk)), h = F.w.mul(mix(r[2].mul(0.5).add(0.5), mix(r[2].mul(0.35).add(0.7), r[2].mul(0.8).add(0.42), off), stalk)).mul(up).toVar();
      // bent: the turf's leaves far over, the stalks a little, all of them more the way the wind mostly goes
      const lay = go.mul(mix(r[3].mul(0.75).add(0.35), r[3].mul(0.28).add(0.05), stalk)).add(U.wind.mul(mix(0.18, 0.22, stalk))).mul(twig.mul(0.4).oneMinus()).toVar();
      // (far off, where a leaf is a point wide, its dark foot stood there as a black speck: there every leaf has its own mean light, and the low turf is the mat's alone)
      // the wind: gusts that run over the grass, some 4 m/s, and every blade's own trembling; at the tip a few centimetres
      const along = dot(foot.xz, U.wind).toVar(), gust = sin(along.mul(0.9).sub(U.time.mul(2.3))).mul(0.5).add(0.5).mul(sin(along.mul(0.23).sub(U.time.mul(0.61)).add(foot.x.mul(0.31))).mul(0.5).add(0.5)).toVar(), tremble = sin(U.time.mul(r[4].mul(4).add(5)).add(r[0].mul(40))).mul(0.10).add(sin(U.time.mul(1.9).add(r[1].mul(30))).mul(0.12)).toVar(), sway = U.wind.mul(gust.mul(0.16).add(tremble.mul(gust.mul(0.7).add(0.3)))).mul(U.strength).mul(twig.mul(0.8).oneMinus());
      const bend = lay.add(sway).toVar(), side2 = length(bend).toVar(), t2 = t.mul(t), P = foot.add(vec3(out.x, 0, out.y)).add(vec3(bend.x.mul(t2), t.sub(side2.mul(side2).mul(0.42).min(0.6).mul(t2)), bend.y.mul(t2)).mul(h)).toVar();
      const run = normalize(vec3(bend.x.mul(t).mul(2), float(1).sub(side2.mul(side2).mul(0.84).min(1.1).mul(t)), bend.y.mul(t).mul(2))).toVar(), look2 = normalize(cameraPosition.sub(P)).toVar(), wide = normalize(cross(run, look2)).toVar();
      // (as wide as leaves are, 3 to 5 mm at the foot, or else one point of the screen; the stalks carry what is left of their ears)
      const ear = stalk.mul(step(0.45, r[4])).mul(smoothstep(0.55, 0.75, t)).mul(smoothstep(0.8, 1.0, t).oneMinus()), w = max(mix(float(0.0048), float(0.0034), stalk).mul(t.mul(t).mul(0.75).oneMinus()).mul(ear.mul(1.6).add(1)), d.mul(U.point).mul(mix(1.05, 0.5, t))).mul(0.5).mul(stay).mul(more).mul(step(0.02, up));
      // light: the sun's share runs from the foot's to the tip's, and is swallowed among the leaves below; the sky from above. Against the sun a dry leaf glows
      const dense = mix(smoothstep(-0.05, 0.75, t), smoothstep(-0.05, 0.45, t.mul(h).div(0.32)), stalk).mul(off.oneMinus()).add(off.mul(0.72)).toVar(), S1 = mix(K.y, K.z, t).mul(dense).toVar(), leaf = abs(dot(normalize(cross(run, vec3(go.y.negate(), 0.35, go.x))), sun)), through = pow(max(dot(look2.negate(), sun), 0), 3).mul(L.photos).toVar();
      const c = mix(toneOf(K.x.mul(5).add(r[4].sub(0.5).mul(1.8)).clamp(0, 5)), vec3(...M.twig), twig).toVar(); c.mulAssign(mix(mix(0.62, 1.18, t), mix(0.86, 1.04, t), off)); c.mulAssign(mix(vec3(1), mix(U.foot, U.tip, t), low.mul(smoothstep(0.12, 0.42, c.g).oneMinus())));   // (the palest leaves stay as they are)
      c.mulAssign(mix(vec3(1), vec3(1.12, 1, 0.86), through)); c.mulAssign(meadow(L, c, 0.6, 0.3));
      // (under a closed sky the light comes from all of it, in among the leaves too: no black feet there)
      const made = c.mul(lit(S1.mul(leaf.mul(0.62).add(0.24).add(through.mul(0.75))), mix(L.grey.mul(0.35).add(0.10), 0.8, dense), mix(0.1, 0.5, dense))); seen.assign(rt ? mix(made, light8(attribute('root', 'vec4').rgb).mul(mix(float(0.75), float(1.35), t)).mul(r[3].mul(0.9).add(0.6)), off) : made);
      thin.assign(last ? mix(float(1), mix(float(0.0048), float(0.0038), stalk).mul(ear.mul(1.6).add(1)).div(max(d.mul(U.point), 0.0038)).clamp(0, 1), smoothstep(9, 16, d)) : float(1));
      return P.add(wide.mul(V.z.mul(w)));
    })();
    mat.colorNode = last ? vec4(seen, thin) : seen; const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = last ? 31.5 : -9.3; mesh.name = last ? 'blades far' : 'blades near'; group.add(mesh);
    return { g, sets: [[at, place], [lk, look], [kd, kinds], ...(rt ? [[rt, roots]] : [])], n: 0, tris: blades * (joints * 2 - 1), blades };
  };
  const near = ring(NEAR, false), far = ring(FAR, true), was = { p: new THREE.Vector3(1e9, 0, 0), q: new THREE.Quaternion(), fov: 0, w: 0 }, v = new THREE.Vector3(), front = new THREE.Vector3(), at = new THREE.Vector3(), turn = new THREE.Quaternion();
  const choose = () => {
    const cam = app.camera; cam.getWorldPosition(at); cam.getWorldQuaternion(turn); const h = app.renderer.domElement.height; if (at.distanceTo(was.p) < 0.25 && Math.abs(turn.dot(was.q)) > 0.99985 && was.fov === cam.fov && was.w === h + cam.aspect) return;
    was.p.copy(at); was.q.copy(turn); was.fov = cam.fov; was.w = h + cam.aspect; U.point.value = 2 * Math.tan(cam.fov * Math.PI / 360) / h; front.set(0, 0, -1).applyQuaternion(turn); const half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * Math.hypot(1, cam.aspect)) + 0.05;
    for (const r of [near, far]) r.n = 0;
    for (const t of tiles) {
      v.copy(t.c).sub(at); const d = v.length(); if (d > t.r && Math.acos(Math.max(-1, Math.min(1, v.dot(front) / d))) - Math.asin(t.r / d) > half) continue;
      const close = Math.max(0, d - t.r - 0.3), n = Math.min(t.count, Math.ceil(t.count * Math.min(1, share(close) * 1.12 * (lean ? 0.5 : 1)))), r = close < NEAR.to ? near : far; for (const [a, from] of r.sets) a.array.set(from.subarray(t.from * 4, (t.from + n) * 4), r.n * 4); r.n += n;
    }
    for (const r of [near, far]) { r.g.instanceCount = r.n; for (const [a] of r.sets) { a.clearUpdateRanges(); a.addUpdateRange(0, r.n * 4); a.needsUpdate = true; } }
  };
  choose(); app.onFrame(() => { U.time.value = ctx.stop ?? app.time; choose(); });
  return { group, meta: M, U, drawn: () => ({ tufts: near.n + far.n, blades: near.n * near.blades + far.n * far.blades, triangles: near.n * near.tris + far.n * far.tris }) };
}
