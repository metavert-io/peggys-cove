// Foam by example: what lies on the water is taken from photographs of this very gully, laid flat onto the water, their light divided out, sorted by age and sewn into four closing tiles (boiling, a thick
// sheet, a net, the last lace; tools/water). The solver says where foam is and how old (water.js); this lays the stage that belongs there.
//   const foam = await createFoam(ctx, water) -> { cover(en, stage, toSun, gx, gy, film) -> vec3(how much of the water it hides, its thickness 0 to 1, how steeply that rises towards the sun), rise(en, film) (for a mesh's corners), update(dt), warm(n), again() }
// Between rocks the tiles do not lie still and are not drawn out with the water: patches travel on it, each at its own size and turned as the water ran when it came up, so lace stays lace where the water stretches;
// where a gap opens a new one comes up, where two crowd each other the younger goes. (They keep their distance like the points of a Poisson disc; lists by squares of CELL metres find them again.)
// Where patches meet, the one with more foam wins, point by point: a thread ends as a thread and never along a line.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, Break, int, uint, vec2, vec3, vec4, float, uniform, instancedArray, instanceIndex, texture, max, min, clamp, mix, select, length, floor, exp, smoothstep, sqrt, pow, log2, texture3D, hash, atomicAdd, atomicStore, dot } from 'three/tsl';
import { ask } from '../shared/ask.js';

const R = 1.7, REACH = 1.15, CELL = 2, SLOTS = 3, MOST = 6, RIM = 5, STEP = 0.07;   // the distance the patches keep, m; how far each is seen from its middle, in that; the lists' squares, m; how many patches a square may bring up, how many it may hold; how fast a patch gives way towards its rim (in shares of foam); how soft the step between two is

const EVEN = [0xfc, 0xfd, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0, 0x80, 0, 0x80, 0, 0x80, 0, 0x80];   // (a block of one grey, a half, as ASTC writes it)
/** foam.webp (boiling and sheet over net and lace) as one picture of four channels, closing on itself. */
async function tiles(ctx, M) {
  // (phones have it ready in blocks, both layers: 4.4 MB on the card instead of 17.5; tools/lean.py)
  const few = await ctx.blocks?.(`${ctx.data}/sea/${M.foam.file}`), dress = t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t; };
  if (few) return dress(new THREE.CompressedArrayTexture(few.mipmaps.map(({ data, width, height }) => { const both = new Uint8Array(data.length * 2); both.set(data); for (let i = data.length; i < both.length; i += 16) both.set(EVEN, i); return { data: both, width, height }; }), ...few.m.size, 2, THREE.RGBA_ASTC_4x4_Format, THREE.UnsignedByteType));
  const r = await ask(`${ctx.data}/sea/${M.foam.file}`); if (!r.ok) throw new Error('the foam is missing');
  const n = M.foam.size, bmp = await createImageBitmap(new Blob([await r.arrayBuffer()]), { colorSpaceConversion: 'none' }), g = new OffscreenCanvas(2 * n, 2 * n).getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0); bmp.close();
  const p = g.getImageData(0, 0, 2 * n, 2 * n).data, a = new Uint8Array(n * n * 4), w = 2 * n * 4;
  for (let y = 0, k = 0; y < n; y++) for (let x = 0; x < n; x++, k += 4) { const i = y * w + x * 4, j = (y + n) * w + x * 4; a[k] = p[i]; a[k + 1] = p[i + n * 4]; a[k + 2] = p[j]; a[k + 3] = p[j + n * 4]; }
  // (a second layer for the last metres before the eye, empty until near() fills it: in the same picture, for the sea's shader has no place for one more)
  const both = new Uint8Array(a.length * 2); both.set(a); both.fill(128, a.length); const t = new THREE.DataArrayTexture(both, n, n, 2); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.generateMipmaps = true; return dress(t);
}

/** Foam as one sees it at one's feet, the tile's second layer, NEAR_M metres a side: x the net on the slab, y a dimpled sheet, z a thin flecked film, all three from photographs 3120 and 3130 laid flat on the rock (tools/nearfoam.py; 2.5 mm a point,
 *  finer than that no photograph shows foam), and w, made here, single bubbles 3 to 16 mm wide lying in one another's gaps (chosen: many small ones, few large): how high they bulge. Fetched once the page is alive. */
const NEAR_M = 1.6;
async function near(ctx, t) {
  if (t.isCompressedArrayTexture) { const l = await ctx.blocks(`${ctx.data}/sea/near.webp`); if (!l) return false; l.mipmaps.forEach(({ data }, i) => t.mipmaps[i].data.set(data, data.length)); t.addLayerUpdate(1); t.needsUpdate = true; return true; }
  const r = await fetch(`${ctx.data}/sea/near.webp`); if (!r.ok) return false;   // (without it the foam at one's feet is smooth)
  const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), n = t.image.width, w = bmp.width, g = new OffscreenCanvas(n, 3 * n).getContext('2d', { willReadFrequently: true }), rest = () => new Promise(f => setTimeout(f)); g.imageSmoothingQuality = 'high';
  for (let k = 0; k < 3; k++) g.drawImage(bmp, 0, k * w, w, w, 0, k * n, n, n); bmp.close(); await rest(); const p = g.getImageData(0, 0, n, 3 * n).data, a = t.image.data, from = n * n * 4, h = new Float32Array(n * n); await rest();
  let seed = 11, done = 0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, mm = n / NEAR_M / 1000;
  for (const [count, least, most] of [[900, 5, 8], [6000, 3, 5], [40000, 1.4, 3]]) for (let i = 0; i < count; i++) {   // (radii, mm)
    const R = (least + (most - least) * rnd() ** 2) * mm, x = rnd() * n, y = rnd() * n, q = Math.ceil(R), high = Math.min(1, 0.45 + R / mm / 10); if (h[(y | 0) * n + (x | 0)] > 0.5) continue;
    for (let j = -q; j <= q; j++) for (let k = -q; k <= q; k++) { const u = Math.floor(x) + k, v = Math.floor(y) + j, d = ((u + 0.5 - x) ** 2 + (v + 0.5 - y) ** 2) / (R * R); if (d < 1) { const o = ((v + n) % n) * n + (u + n) % n, z = high * Math.sqrt(1 - d); if (z > h[o]) h[o] = z; } }
    if (++done % 4000 === 0) await rest();
  }
  for (let i = 0, m = n * n; i < m; i++) { const o = from + 4 * i; a[o] = p[4 * i]; a[o + 1] = p[4 * (i + m)]; a[o + 2] = p[4 * (i + 2 * m)]; a[o + 3] = 255 * h[i]; }
  await rest(); t.addLayerUpdate(1); t.needsUpdate = true; return true;
}

/** What a stage (0 to 4) shows of the four tiles: how much of white. A net wastes away from its thin places: what is thinner than `gone`, more and more with its age, is no longer there, and what is left stands up to `top`; from a sheet
 *  to a net and from boiling foam to a sheet the thin places go first. Old foam is a film of single bubbles, half see-through, white only where it is thick or young: how white, was fitted to how much of each place
 *  is how bright in 34 photographs of that morning, between rocks and on open water apart (chosen: the shapes of these curves).
 *  wear(stage, film, U): what depends on the stage alone, made once for a picture point (film: 0 between rocks, 1 on open water); staged(t, w, blur, even): the tiles t seen so. blur, even: how much of the tiles' detail a picture point averages away, 0 to 1. */
const wear = (s, film, U) => {
  const whole = mix(U.whole.x, U.whole.y, film), g = mix(U.gone[0], U.gone[1], film).toVar(), p = mix(U.top[0], U.top[1], film).toVar(), b = mix(U.body[0], U.body[1], film).toVar(), young = clamp(s.sub(2.3).div(0.9), 0, 1).toVar(), c = clamp(s.sub(1), 0, 1).toVar();
  return { gone: g.x.add(g.y.sub(g.x).mul(clamp(s, 0, 1))).add(g.z.sub(g.y).mul(c)).add(g.w.sub(g.z).mul(clamp(s.sub(2).div(whole.sub(2)), 0, 1))).toVar(), top: p.x.add(p.y.sub(p.x).mul(clamp(s.sub(0.3).div(0.7), 0, 1))).add(p.z.sub(p.y).mul(c)).toVar(), low: p.w, shown: smoothstep(0, 0.6, s).toVar(), body: mix(b.x, 1, young).toVar(), peak: mix(b.y, 1, young).toVar(), lace: smoothstep(0.1, 0.8, s).mul(smoothstep(2.2, 1.2, s)).mul(mix(b.z, 0, film)).toVar(), sheet: s.sub(whole.sub(0.05)).toVar(), boil: s.sub(3.5).toVar() };
};
const staged = (t, w, blur, even) => {
  const span = float(1.02).sub(w.gone).max(0.02), net = mix(clamp(t.z.sub(w.gone).div(span), 0, 1), span.mul(0.92).mul(t.z), even).mul(w.top).add(smoothstep(-0.5, 0.2, t.z.sub(w.gone)).mul(w.low)).mul(w.shown);   // (a net that a picture point averages is as white as the mean of its threads, not as a net of mean thickness)
  const soft = blur.mul(0.2).add(0.25), sheet = t.y.mul(mix(w.body, w.peak, smoothstep(0.7, 1.05, t.y))), c = mix(max(net, t.w.mul(w.lace)), sheet, smoothstep(soft.negate(), soft, w.sheet.add(t.y.sub(0.77).mul(1.6))));
  return mix(c, t.x, smoothstep(soft.negate(), soft, w.boil.add(t.x.sub(0.8).mul(1.5))));
};

/** Lumps like a cauliflower's: round heads that meet in creases, as a closing block of numbers (LUMP metres a side when laid at its own size): 4, 8 and 16 heads to a side, and a smooth unevenness. */
export const LUMP = 1.35;
function lumps() {
  const n = 64, a = new Uint8Array(n ** 3 * 4); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  [4, 8, 16].forEach((m, ch) => {
    const q = Float32Array.from({ length: m ** 3 * 3 }, rnd), size = n / m, wrap = i => (i + m) % m;
    for (let z = 0, k = ch; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, k += 4) {
      const px = (x + 0.5) / size, py = (y + 0.5) / size, pz = (z + 0.5) / size, cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz); let best = 9;
      for (let dz = -1; dz < 2; dz++) for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const i = (wrap(cz + dz) * m * m + wrap(cy + dy) * m + wrap(cx + dx)) * 3, ex = cx + dx + q[i] - px, ey = cy + dy + q[i + 1] - py, ez = cz + dz + q[i + 2] - pz, d = ex * ex + ey * ey + ez * ez; if (d < best) best = d; }
      a[k] = 255 * Math.sqrt(Math.max(0, 1 - best / 0.85));
    }
  });
  const m = 4, v = Float32Array.from({ length: m ** 3 }, rnd), s = t => t * t * (3 - 2 * t), at = (x, y, z) => v[(z % m) * m * m + (y % m) * m + x % m];
  for (let z = 0, k = 3; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, k += 4) { const f = [x, y, z].map(i => (i + 0.5) * m / n), i = f.map(Math.floor), t = f.map((q, j) => s(q - i[j])); let sum = 0; for (let c = 0; c < 8; c++) sum += at(i[0] + (c & 1), i[1] + (c >> 1 & 1), i[2] + (c >> 2)) * (c & 1 ? t[0] : 1 - t[0]) * (c & 2 ? t[1] : 1 - t[1]) * (c & 4 ? t[2] : 1 - t[2]); a[k] = 255 * sum; }
  const t = new THREE.Data3DTexture(a, n, n, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t;
}

export async function createFoam(ctx, water) {
  let asked = null;
  const { renderer } = ctx.app, M = water.M, I = M.inner, tile = await tiles(ctx, M), heads = lumps(), size = M.foam.metres, full = M.foam.full, NX = Math.ceil(I.nx * I.dx / CELL), NZ = Math.ceil(I.nz * I.dx / CELL), NC = NX * NZ, NS = NC * SLOTS;
  // a patch: its place (east, north) and where on the tile its middle lies (east of the tile's side: mirrored) | the way it is laid (a unit vector), how far it has come up (0 to 1), its state (0 free, 1 there, 2 going)
  const P = instancedArray(NS, 'vec4'), Q = instancedArray(NS, 'vec4'), P2 = instancedArray(NS, 'vec4'), Q2 = instancedArray(NS, 'vec4'), count = instancedArray(NC, 'uint').toAtomic(), list = instancedArray(NC * MOST, 'uint');
  const U = {
    // how high foam stands, m: old foam's thickest threads at the stages 1 and 3; a thick sheet; boiling: on no water, and for every metre of depth more (up to 1.2 m). Boiling, from photographs 3120 and 3150 (relief.js); the others chosen
    thread: uniform(new THREE.Vector2(0.01, 0.026)), sheet: uniform(0.035), boils: uniform(new THREE.Vector2(0.01, 0.06)), heads: uniform(0.08), rough: uniform(0.11), rolls: uniform(0.42),   // (heads: how high the round heads of 34 cm stand, m: a third of their width, as in 3150; rough: how deep the lumps and hollows of 17 cm down to 1.6 cm are that relief.js cuts into boiling foam, m. rolls: how fast lumps turn into others, m of their block a second: chosen)
    press: uniform(new THREE.Vector4(0.3, 0.7, 0, 0.5)), side: uniform(0), dt: uniform(1 / 60), turn: uniform(0, 'uint'), fade: uniform(0.35), axis: uniform(new THREE.Vector2(0.857, -0.514)), crest: uniform(new THREE.Vector2(0.52, -0.854)), open: uniform(new THREE.Vector2(2.3, 3.2)), relief: uniform(new THREE.Vector2(1.8, 1.4)), gone: [uniform(new THREE.Vector4(1.02, 0.8, 0.55, 0.12)), uniform(new THREE.Vector4(1.02, 0.62, 0.29, 0.02))], top: [uniform(new THREE.Vector4(0.37, 0.56, 0.76, 0.05)), uniform(new THREE.Vector4(0.34, 0.4, 0.53, 0.06))], body: [uniform(new THREE.Vector3(0.5, 0.75, 0.6)), uniform(new THREE.Vector3(0.38, 0.5, 0))], whole: uniform(new THREE.Vector2(3.05, 2.5)), close: uniform(new THREE.Vector4(0.0055, 0.0028, 0.6, 0.45)), froths: uniform(new THREE.Vector4(0.2, 0.009, 0.0004, 1)), halo: uniform(new THREE.Vector2(0.45, 0.55)), round: uniform(new THREE.Vector2(0.018, 0.14)), wide: uniform(1.3), broad: uniform(new THREE.Vector3(2.2, 5, 1.5)), lumps: uniform(new THREE.Vector4(0.02, 0.025, 0.05, 0.1)) }, org = vec2(I.origin[0], I.origin[1]);   // (close: at what size of a picture point, m, the pattern of the last metres begins and is whole; how much of the net's and of the sheet's thickness it changes; froths: how much of a thin place is single bubbles; how high thick foam stands there and a large bubble, m; how dark its hollows are; halo: how much thinner than a net's threads that film still lies, how much it hides; round: over what way its slopes are taken, m, and how soft the rims of its holes are, in the tile's thickness: chosen beside 3120 and 3130)   // (lumps: how high the foam stands at its thickest, m: lace, net, sheet, boiling. relief: boiling foam and sheets have lost some of their contrast when the light was divided out; so much of it they get back. gone: under what thickness a net is gone at the stages 0, 1, 2 and `whole`, where a net has closed to a sheet (between rocks later: in the gully of photograph 3120 foam half that old still has round holes); top: how white its thickest threads are at .3, 1 and 2, and what film lies between them; body: how white the thin and the thick parts of an old sheet are, and the last lace; each between rocks and on open water. wide: how many times larger the tiles are laid between rocks; broad: on open water, how many times larger again the net is that steers them there, and how many stages it does)
  const cellAt = (x, z) => z.mul(NX).add(x), inside = (x, z) => x.greaterThanEqual(0).and(x.lessThan(NX)).and(z.greaterThanEqual(0)).and(z.lessThan(NZ)), flowAt = en => water.A.plain(water.A.T.flow, en), squareOf = en => floor(en.sub(org).div(CELL));
  const clear = Fn(() => { const c = int(instanceIndex); atomicStore(count.element(c), uint(0)); for (let k = 0; k < MOST; k++) list.element(c.mul(MOST).add(k)).assign(uint(0)); })().compute(NC);
  const bin = Fn(() => {
    const g = squareOf(P.element(instanceIndex).xy), x = int(g.x), z = int(g.y);
    If(Q.element(instanceIndex).w.greaterThan(0.5).and(inside(x, z)), () => { const c = cellAt(x, z).toVar(), n = int(atomicAdd(count.element(c), uint(1))).toVar(); If(n.lessThan(MOST), () => { list.element(c.mul(MOST).add(n)).assign(uint(instanceIndex).add(1)); }); });
  })().compute(NS);
  // every patch within CELL metres of a place: fn(its number)
  const about = (en, fn) => {
    const g = squareOf(en).toVar();
    Loop({ start: int(-1), end: int(1), type: 'int', condition: '<=', name: 'dz' }, ({ dz }) => { Loop({ start: int(-1), end: int(1), type: 'int', condition: '<=', name: 'dx' }, ({ dx }) => {
      const x = int(g.x).add(dx).toVar(), z = int(g.y).add(dz).toVar();
      If(inside(x, z), () => { Loop({ start: int(0), end: int(MOST), type: 'int', condition: '<', name: 'nr' }, ({ nr }) => { const id = list.element(cellAt(x, z).mul(MOST).add(nr)).toVar(); If(id.equal(uint(0)), () => { Break(); }); fn(int(id).sub(1)); }); });
    }); });
  };
  // the water under a patch, from five looks: its mean flow (where there is water) and the youngest foam there
  const under = en => { const v = vec2(0).toVar(), k = float(1e-3).toVar(), most = float(0).toVar(); for (const [a, b] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) { const f = flowAt(en.add(vec2(a * R, b * R))).toVar(), w = smoothstep(0, 0.3, f.z).add(0.02); v.addAssign(f.xy.mul(w)); k.addAssign(w); most.assign(max(most, f.z)); } return { flow: v.div(k), most }; };
  const live = Fn(() => {
    const me = int(instanceIndex), p = P.element(me).toVar(), q = Q.element(me).toVar();
    If(q.w.greaterThan(0.5), () => {
      const { flow, most } = under(p.xy), crowd = float(0).toVar(); p.xy.addAssign(flow.mul(U.dt));
      about(p.xy, j => { const o = P.element(j), w = Q.element(j); If(j.notEqual(me).and(w.w.greaterThan(0.5)).and(w.w.lessThan(1.5)).and(length(o.xy.sub(p.xy)).lessThan(R * 0.58)).and(w.z.greaterThan(q.z).or(w.z.equal(q.z).and(j.lessThan(me)))), () => { crowd.assign(1); }); });
      const g = p.xy.sub(org); If(crowd.greaterThan(0).or(most.lessThan(0.02)), () => { q.w.assign(2); });
      q.z.assign(clamp(q.z.add(select(q.w.greaterThan(1.5), U.dt.negate(), U.dt).div(U.fade)), 0, 1));
      If(q.w.greaterThan(1.5).and(q.z.lessThanEqual(0)).or(g.x.lessThan(0)).or(g.y.lessThan(0)).or(g.x.greaterThanEqual(NX * CELL)).or(g.y.greaterThanEqual(NZ * CELL)), () => { q.zw.assign(vec2(0)); });   // (the lists of this picture still name it: with no direction either it was laid as one point of its tile, a pale plate for one picture)
    });
    P2.element(me).assign(p); Q2.element(me).assign(q);
  })().compute(NS);
  const settle = Fn(() => { P.element(instanceIndex).assign(P2.element(instanceIndex)); Q.element(instanceIndex).assign(Q2.element(instanceIndex)); })().compute(NS);
  // one square in four has its turn: a place in it by chance; where foam lies and no patch stands within R, a new one comes up in a slot of its own that is free
  const spawn = Fn(() => {
    const c = int(instanceIndex), x = c.mod(NX), z = c.div(NX), t = U.turn;
    If(uint(x.mod(2)).add(uint(z.mod(2)).mul(2)).equal(t.mod(4)), () => {
      const chance = k => hash(uint(c).mul(7919).add(t.mul(104729)).add(uint(k * 7907 + 13))), en = org.add(vec2(float(x).add(chance(1)), float(z).add(chance(2))).mul(CELL)).toVar(), f = flowAt(en).toVar();
      If(f.z.greaterThan(0.08), () => {
        const near = float(0).toVar(); about(en, j => { const w = Q.element(j); If(w.w.greaterThan(0.5).and(w.w.lessThan(1.5)).and(length(P.element(j).xy.sub(en)).lessThan(R * 0.96)), () => { near.assign(1); }); });
        If(near.equal(0), () => {
          const slot = c.mul(SLOTS).toVar(); for (let k = 1; k < SLOTS; k++) If(Q.element(slot).w.greaterThan(0.5), () => { slot.addAssign(1); });
          If(Q.element(slot).w.lessThan(0.5), () => {
            const sp = length(f.xy), run = select(sp.greaterThan(0.35), f.xy.div(max(sp, 1e-3)), vec2(U.axis)).toVar();
            // (in the gully and over the slab foam is drawn out along the stream; in deeper water it gathers along the crests, across the way the water goes to and fro. The vector's length is one over how much larger the tile is laid)
            const way = select(water.A.plain(water.A.T.shape, en).w.greaterThan(mix(U.open.x, U.open.y, chance(7))), vec2(run.y.negate(), run.x), run).div(U.wide).toVar();
            P.element(slot).assign(vec4(en, chance(3).add(select(chance(6).greaterThan(0.5), 1, 0)).mul(size), chance(4).mul(size))); Q.element(slot).assign(vec4(way.mul(select(chance(5).greaterThan(0.5), 1, -1)), 0.001, 1));
          });
        });
      });
    });
  })().compute(NC);
  const update = dt => { U.dt.value = dt; U.turn.value = (U.turn.value + 1) >>> 0; renderer.compute([clear, bin, live, settle, spawn]); };

  // how far a patch has given way at m of its reach: 0 in its middle
  const rank = (m, up) => m.mul(m).mul(-RIM).sub(up.oneMinus().mul(1.4));
  const laid = (p, way) => { const flip = select(p.z.greaterThanEqual(size), -1, 1).toVar(); return { turned: d => vec2(dot(d, way), d.x.mul(way.y).sub(d.y.mul(way.x)).mul(flip)).div(size), at: p.zw.div(size) }; };   // (a mirrored patch's place on the tile is a whole tile farther on: the same)
  // on open water the tiles lie as one piece on the place itself and go to and fro with the water; a net some thirty metres wide, the same picture larger, says where there is more and where less, for foam there has nets within nets
  const broad = d => { const w = vec2(U.crest).div(U.broad.x).toVar(); return vec2(dot(d, w), d.x.mul(w.y).sub(d.y.mul(w.x))).div(size); }, steer = d => { const w = vec2(0.62, 0.785).div(U.broad.x.mul(U.broad.y)).toVar(); return vec2(dot(d, w), d.x.mul(w.y).sub(d.y.mul(w.x))).div(size); };
  // Laid flat a tile is drawn out on whatever stands upright, into the teeth of a comb. So in a storm (U.side: 0 up to that morning's sea, 1 from .55 on) it is laid on steep water from the side as well, along the east and the height or along the
  // north and the height; which of the three counts follows from the slope S (east, north), and where they meet the one with more foam wins, as between patches. fn(the place from the patch's middle, its turning, its place on the tile, its rank, 1 laid flat or 0, how a small step on the water goes over)
  const ways = ({ en, lies, film, S, high, q0, q1, q2, i0, i1, i2 }, best, fn) => {
    const steep = smoothstep(0.4, 0.95, length(S)).mul(U.side).toVar(), east = smoothstep(0.3, 0.7, S.x.mul(S.x).div(max(dot(S, S), 1e-4))).toVar();
    // (the two foremost patches laid flat each by themselves, as everywhere before the storm: in the loop with the others they cost the whole picture 3 ms)
    for (const [i, q] of [[i0, q0], [i1, q1]]) { const r = q.sub(steep.mul(1.6)); If(i.greaterThanEqual(0).and(r.add(1).greaterThan(best.sub(3 * STEP))), () => { const p = P.element(i).toVar(), l = laid(p, Q.element(i).xy.toVar()); fn(en.sub(p.xy).toVar(), l.turned, l.at, r, float(1), d => d); }); }
    If(steep.greaterThan(0.02).or(film.greaterThan(0)).or(i0.lessThan(0)).or(i2.greaterThanEqual(0).and(q2.add(1).greaterThan(best.sub(3 * STEP)))), () => {
    Loop({ start: int(2), end: select(steep.greaterThan(0.02), int(12), int(4)), type: 'int', condition: '<', name: 'nway' }, ({ nway }) => {
      const k = nway.mod(4).toVar(), j = nway.div(4).toVar(), open = k.equal(3), i = select(k.equal(0), i0, select(k.equal(1), i1, i2)).toVar(), q = select(open, film.sub(0.5).mul(12), select(k.equal(0), q0, select(k.equal(1), q1, q2))).sub(select(j.equal(0), steep, select(j.equal(1), steep.mul(east), steep.mul(east.oneMinus())).oneMinus()).mul(1.6)).toVar();
      If(select(open, film.greaterThan(0).or(i0.lessThan(0)), i.greaterThanEqual(0)).and(open.and(j.equal(0)).or(q.add(1).greaterThan(best.sub(3 * STEP)))), () => {
        const p = select(open, vec4(0), P.element(i.max(0))).toVar(), way = select(open, vec2(U.crest).div(U.broad.x), Q.element(i.max(0)).xy).toVar(), flip = select(p.z.greaterThanEqual(size), -1, 1), over = (d, h) => select(j.equal(0), d, select(j.equal(1), vec2(h, d.y), vec2(d.x, h)));
        fn(over(select(open, lies, en.sub(p.xy)), high).toVar(), d => vec2(dot(d, way), d.x.mul(way.y).sub(d.y.mul(way.x)).mul(flip)).div(size), p.zw.div(size), q, select(j.equal(0), float(1), float(0)), d => over(d, dot(S, d)));
      });
    }); });
  };
  const cover = Fn(([en, age, toSun, gx, gy, film, S, high]) => {   // (gx, gy: the two sides of what a picture point covers there; film: 0 between rocks, 1 on open water)
    const out = vec3(0).toVar();
    If(age.greaterThan(0.01), () => {
      const q0 = float(-99).toVar(), q1 = float(-99).toVar(), q2 = float(-99).toVar(), i0 = int(-1).toVar(), i1 = int(-1).toVar(), i2 = int(-1).toVar(), lies = en.sub(water.drift(en)).toVar(), stage = float(age).toVar();
      If(film.greaterThan(0), () => { stage.addAssign(texture(tile, steer(lies)).depth(0).grad(steer(gx), steer(gy)).z.mul(full).sub(0.52).mul(U.broad.z).mul(film).mul(smoothstep(0.2, 0.8, age)).mul(smoothstep(3.6, 2.8, age))); stage.assign(clamp(stage, 0.001, 4.2)); });
      If(film.lessThan(0.999), () => { about(en, j => {
        const m = length(P.element(j).xy.sub(en)).div(R * REACH).toVar();
        If(m.lessThan(1), () => {
          const q = rank(m, Q.element(j).z).toVar();
          If(q.greaterThan(q0), () => { q2.assign(q1); i2.assign(i1); q1.assign(q0); i1.assign(i0); q0.assign(q); i0.assign(j); }).ElseIf(q.greaterThan(q1), () => { q2.assign(q1); i2.assign(i1); q1.assign(q); i1.assign(j); }).ElseIf(q.greaterThan(q2), () => { q2.assign(q); i2.assign(j); });
        });
      }); });
      const far = max(length(gx), length(gy)).toVar(), blur = smoothstep(0.012, 0.09, far).toVar(), even = smoothstep(0.05, 0.3, sqrt(length(gx).mul(length(gy)))).toVar(), ahead = max(far, 0.02).toVar(), worn = wear(stage, film, U);   // (ahead: how far towards the sun the second look is, m)
      const look = (uv, dx, dy) => { const t = texture(tile, uv).depth(0).grad(dx, dy).mul(full).toVar(); t.x.assign(clamp(t.x.sub(0.8).mul(U.relief.x).add(0.8), 0.2, full)); t.y.assign(clamp(t.y.sub(0.77).mul(U.relief.y).add(0.77), 0, full)); return t; };
      const lumps = mix(mix(U.lumps.x, U.lumps.y, clamp(stage.sub(1), 0, 1)), mix(U.lumps.z, U.lumps.w, clamp(stage.sub(3), 0, 1)), clamp(stage.sub(2), 0, 1)).mul(mix(float(1), ahead.mul(30).add(0.6), smoothstep(2.3, 3.3, stage))).toVar();   // (froth has lumps within lumps: as steep at 20 cm as at 2)
      const fine = smoothstep(U.close.x, U.close.y, far).toVar(), step_ = mix(ahead, max(far.mul(2.5), U.round.x), fine).toVar(), K = Math.round(size / NEAR_M);
      // (close by: the photographed net and dimples part the coarse tile's threads and lumps further, and where it is thin it ends in single bubbles. -> how much, how high it stands, m)
      const closely = (uv, dx, dy) => { const t = look(uv, dx, dy).toVar(), high = float(0).toVar(), a = float(0).toVar(), thick = float(0).toVar(); If(fine.greaterThan(0), () => {
          const p = texture(tile, uv.mul(K)).depth(1).grad(dx.mul(K), dy.mul(K)).toVar(); t.z.addAssign(p.x.sub(0.5).mul(U.close.z).mul(fine)); t.y.addAssign(p.y.mul(0.6).add(p.x.mul(0.4)).sub(0.5).mul(U.close.w).mul(fine)); t.x.addAssign(p.y.sub(0.5).mul(0.3).mul(fine)); t.w.mulAssign(mix(1, p.z.mul(1.7), fine));
          const by = vec4(0, U.round.y, U.round.y, 0); a.assign(staged(t, worn, blur, even).mul(0.4).add(staged(t.add(by), worn, blur, even).mul(0.3)).add(staged(t.sub(by), worn, blur, even).mul(0.3))); const b = smoothstep(0.12, 0.62, a.add(p.w.sub(0.5).mul(U.froths.x))); a.assign(mix(a, mix(b, a, smoothstep(0.75, 1, a)), fine));
          // (round its threads lies a thinner film, flecked, half see-through: as over the brown rock before the eye of 3120)
          a.assign(max(a, smoothstep(worn.gone.sub(U.halo.x), worn.gone.add(0.1), t.z).mul(smoothstep(0.25, 0.85, p.z.mul(0.7).add(p.w.mul(0.3)))).mul(worn.shown).mul(U.halo.y).mul(fine))); high.assign(a.add(p.y.mul(0.5).mul(a)).mul(U.froths.y).add(p.w.mul(U.froths.z).mul(a)));
          thick.assign(mix(a, mix(0.4, 1.1, clamp(p.y.sub(0.5).mul(0.25).add(0.05).add( p.y.mul(0.5).add(p.x.mul(0.3)).add(p.w.mul(0.2)).add(a.sub(0.8).mul(0.5))), 0, 1)), fine.mul(U.froths.w)));
        }).Else(() => { a.assign(staged(t, worn, blur, even)); thick.assign(a); }); return vec3(a, high, thick); };
      const one = (en, turned, at, gx, gy) => { const dx = turned(gx).toVar(), dy = turned(gy).toVar(), uv = turned(en).add(at).toVar(), a = closely(uv, dx, dy).toVar(), b = a.toVar(); If(a.x.greaterThan(0.02), () => { b.assign(closely(uv.add(turned(toSun.mul(step_))), dx, dy)); }); return vec3(a.x, mix(b.x.sub(a.x).mul(lumps), b.y.sub(a.y), fine).div(step_), a.z).toVar(); };
      const best = float(-99).toVar(), sum = vec4(0).toVar();
      // (a patch that could not win even with the thickest foam is not looked up; the slope only where there is foam)
      // (kept as a sum in shares of the best so far: with a better one all before it shrink)
      const joins = (v, q) => { const s = v.x.add(q).toVar(); If(s.greaterThan(best), () => { sum.mulAssign(exp(best.sub(s).div(STEP))); best.assign(s); }); sum.addAssign(vec4(v, 1).mul(exp(s.sub(best).div(STEP)))); };
      ways({ en, lies, film, S, high, q0, q1, q2, i0, i1, i2 }, best, (d, turned, at, q, plan, to) => joins(one(d, turned, at, to(gx), to(gy)), q));
      const v = sum.xyz.div(max(sum.w, 1e-9)); out.assign(vec3(v.x, v.z, v.y));
    });
    return out;
  });
  /** How high the highest lump of a stage can stand on water so deep, m. */
  const froth = s => smoothstep(2.9, 3.7, s), rough = deep => smoothstep(0, 0.35, deep).mul(0.65).add(0.35);
  const tallest = (s, deep) => U.thread.x.mul(smoothstep(0, 1, s)).add(U.thread.y.sub(U.thread.x).mul(clamp(s.sub(1).div(2), 0, 1))).add(U.sheet.sub(U.thread.y).mul(smoothstep(2.6, 3.3, s))).add(froth(s).mul(U.boils.x.add(U.boils.y.mul(min(deep, 1.2))).add(U.heads.mul(rough(deep)).add(U.rough))));
  /** How high a front's mass stands with its heads evened out, m: for its steep face, where the lumps are cut in by relief.js and a pattern seen from above would be drawn out into icicles. */
  const even = (s, deep) => froth(s).mul(U.boils.x.add(U.boils.y.mul(min(deep, 1.2))).add(U.heads.mul(rough(deep)).mul(0.45)));
  const coarse = (a, b) => log2(max(sqrt(length(a).mul(length(b))).mul(M.foam.size), 1));   // (which of a tile's smaller copies fits a point with these sides)
  /** The foam as a body (relief.js): vec3(how much of the water it hides, how high it stands, m, its stage). Threads stand by how thick they are, holes lie open; younger foam is lumps upon lumps, which go with their patch and turn into others as they go. */
  const body = Fn(([en, age, deep, gx0, gy0, film, high, S]) => {
    const q0 = float(-99).toVar(), q1 = float(-99).toVar(), q2 = float(-99).toVar(), i0 = int(-1).toVar(), i1 = int(-1).toVar(), i2 = int(-1).toVar(), lies = en.sub(water.drift(en)).toVar(), stage = float(age).toVar();
    If(film.greaterThan(0), () => { stage.addAssign(texture(tile, steer(lies)).depth(0).level(coarse(steer(gx0), steer(gy0))).z.mul(full).sub(0.52).mul(U.broad.z).mul(film).mul(smoothstep(0.2, 0.8, age)).mul(smoothstep(3.6, 2.8, age))); stage.assign(clamp(stage, 0.001, 4.2)); });
    If(film.lessThan(0.999), () => { about(en, j => {
      const m = length(P.element(j).xy.sub(en)).div(R * REACH).toVar();
      If(m.lessThan(1), () => {
        const q = rank(m, Q.element(j).z).toVar();
        If(q.greaterThan(q0), () => { q2.assign(q1); i2.assign(i1); q1.assign(q0); i1.assign(i0); q0.assign(q); i0.assign(j); }).ElseIf(q.greaterThan(q1), () => { q2.assign(q1); i2.assign(i1); q1.assign(q); i1.assign(j); }).ElseIf(q.greaterThan(q2), () => { q2.assign(q); i2.assign(j); });
      });
    }); });
    // (the map's points lie 2 to 5 cm apart twenty metres off. Where the water has carried the pattern unevenly it is pressed together, and threads thinner than that came out as strings of dots. There the picture is read as coarsely as such a point is wide on the pattern: threads too thin for it become an even veil. U.press: from which unevenness on, m a metre, and fully from which; how much, 0 up to that morning's sea (storm.js); so many copies of the picture coarser still: chosen)
    const D = vec4(0).toVar(), more = float(0).toVar(), gx = vec2(gx0).toVar(), gy = vec2(gy0).toVar(); const loose = select(i0.lessThan(0), float(1), film).mul(U.press.z).toVar(); If(loose.greaterThan(0), () => {
      const came = (x, z) => water.drift(en.add(vec2(x, z).mul(0.5))), E = came(1, 0).sub(came(-1, 0)).toVar(), N = came(0, 1).sub(came(0, -1)).toVar(); D.assign(vec4(E.x, N.x, E.y, N.y)); more.assign(smoothstep(U.press.x, U.press.y, length(D)).mul(loose));
      for (const g of [gx, gy]) g.subAssign(vec2(dot(D.xy, g), dot(D.zw, g)).mul(more)); more.mulAssign(log2(max(length(gx), length(gy)).div(sqrt(length(gx).mul(length(gy))).max(1e-5))).add(U.press.w)); });
    const far = max(length(gx), length(gy)).toVar(), blur = smoothstep(0.012, 0.09, far).toVar(), even = smoothstep(0.05, 0.3, sqrt(length(gx).mul(length(gy)))).toVar(), worn = wear(stage, film, U), fresh = smoothstep(2.6, 3.5, stage).toVar(), most = min(tallest(stage, deep), U.sheet).toVar(), boil = froth(stage).toVar(), mass = U.boils.x.add(U.boils.y.mul(min(deep, 1.2))).toVar(), lumpy = rough(deep).toVar(), white = mix(worn.top, 1, smoothstep(2.4, 3.1, stage)).toVar();
    const up = high.mul(smoothstep(2, 2.9, stage)).add(mass.mul(boil)).mul(U.side.oneMinus()).toVar();
    const one = (en, turned, at0, gx, gy, plan) => { const tall = up.mul(plan);
      // (a front's face is steep: seen from above its foam would be a hand wide and drawn out over its whole height. So the picture goes on up the face, as far as the water there is high)
      const at = at0.add(vec2(0.77, 0.64).mul(tall.div(size))).toVar(), t = texture(tile, turned(en).add(at)).depth(0).level(coarse(turned(gx), turned(gy)).add(more)).mul(full).toVar(), a = staged(t, worn, blur, even).toVar(), m = turned(en).mul(size).add(at0.mul(17)).add(vec2(0.77, 0.64).mul(tall)).add(t.xz.sub(0.7).mul(0.07)).toVar();   // (the heads are pulled out of round by the photographed froth)
      const l = texture3D(heads, vec3(m.div(LUMP), water.time.mul(U.rolls).add(tall).div(LUMP).add(at0.x)), 0).toVar(), f = texture3D(heads, vec3(m.div(LUMP / 3.7), water.time.mul(U.rolls).mul(1.6).add(tall).div(LUMP / 3.7).add(at0.y)), 0).toVar();
      const heap = l.x.mul(0.7).add(l.w.mul(0.3)).mul(U.heads).mul(lumpy).add(mass).mul(boil).toVar(), thread = smoothstep(0.05, 0.95, a.div(white)).mul(f.x.mul(0.3).add(f.y.mul(0.2)).add(0.6));
      return vec2(mix(a, 1, fresh.mul(0.2)), most.mul(thread).add(heap)).toVar();
    };
    const best = float(-99).toVar(), sum = vec3(0).toVar(), joins = (v, q) => { const s = v.x.add(q).toVar(); If(s.greaterThan(best), () => { sum.mulAssign(exp(best.sub(s).div(STEP))); best.assign(s); }); sum.addAssign(vec3(v, 1).mul(exp(s.sub(best).div(STEP)))); };
    ways({ en, lies, film, S, high, q0, q1, q2, i0, i1, i2 }, best, (d, turned, at, q, plan, to) => joins(one(d, turned, at, to(gx), to(gy), plan), q));
    return vec3(sum.xy.div(max(sum.z, 1e-9)), stage);
  });
  /** How high boiling foam stands at a mesh's corner, 0 to 1 (the lumps of 10 cm and more). */
  const rise = Fn(([en, film]) => {
    const q0 = float(-99).toVar(), i0 = int(-1).toVar(), v = float(0.5).toVar();
    about(en, j => { const m = length(P.element(j).xy.sub(en)).div(R * REACH).toVar(); If(m.lessThan(1), () => { const q = rank(m, Q.element(j).z).toVar(); If(q.greaterThan(q0), () => { q0.assign(q); i0.assign(j); }); }); });
    If(i0.greaterThanEqual(0), () => { const p = P.element(i0).toVar(), l = laid(p, Q.element(i0).xy.toVar()); v.assign(texture(tile, l.turned(en.sub(p.xy)).add(l.at)).depth(0).level(4).x.mul(full)); });
    v.assign(mix(v, texture(tile, broad(en.sub(water.drift(en)))).depth(0).level(4).x.mul(full), film)); return v;
  });
  return { near: () => (asked ??= near(ctx, tile).catch(() => false)), tile, heads, froth,  size, U, P, Q, list, cover, body, even, tallest, rise, update, warm(n = 60) { for (let i = 0; i < n; i++) update(1 / 60); }, again() { for (const b of [P, Q]) { b.value.array.fill(0); b.value.needsUpdate = true; } U.turn.value = 0; } };
}
