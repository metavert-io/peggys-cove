// The granite no photograph shows: the land between, behind and beyond the photographed patches. Its shape and the colour of its places come from the laser survey, its grain from close-up
// photographs of the same rock, its cracks are made after them; where one runs the survey's colours and its shape say, and where they are too coarse to show it the measured habits of this rock (tools/granite; data/granite/granite.json).
//   const land = await createGranite(ctx, { onProgress }) -> { group, meta, surface, grain, under, more, U, setQuality(0..1) }
//   land.surface(P, N, across, base)   the ground at a place in the world, for any mesh: { colour, light, normal, rough, mirror }, nodes. P, N: position and normal; across: a picture point's width there, m;
//                                      base: { colour, light, cracks, share } of the mesh's own, where it has them (a photographed patch's fill): then only what is made is laid over it, cracks and standing water by `cracks` (0 where a photograph shows the rock, 1, the default, where it doesn't), and by `share` (1, the default) its colour and light stand instead of the maps'; mirror: rgb the sky in standing
//                                      water, already times its share, a that share
//                                      base.spent, 0 to 1: how far the mesh's own picture is drawn out there: it gives way to what is laid close by the spot, and only where something is laid
//                                      base.unseen, 0 to 1: how much what the photographs from afar show there may count (0 where a mesh is not what they saw)
//                                      base.wet, 0 to 1: how wet it was in the photograph, what is made there is at least as wet; the result's wet: how wet, mirror: also the sky in the wet rock's film (picture = colour * light * (1 - mirror.a) + mirror.rgb)
//   land.grain(P, N, across)           the grain alone, a factor whose mean is 1
//   land.wet(P, N, g, open)            how wet the sea keeps a place, 0 to 1;   land.wetten(colour, light, N, P, wet, g, open)  dry rock wetted: what comes from it, the light multiplied in, and the sky in its film
//   land.more()                        small pictures come with the first sight, this brings the full ones and the crystals, one after another, decoded off the page's thread;   land.ahead()  before those: all cracks (at first only those one sees from the spot), the ground behind twice as fine;   land.off()  somebody has walked off: the ground behind and beyond next
// (Factors are stored like colours: that keeps the few very bright grains, and what is averaged for the distance is light.)
// All pictures are read with their gradients worked out from P, N and the eye, so both may stand inside an If.
import * as THREE from 'three/webgpu';
import { Fn, If, log2, textureSize, vec2, vec3, vec4, uvec2, ivec2, float, uint, int, uniform, texture, mix, min, max, abs, exp2, dot, cross, floor, fract, step, select, smoothstep, pow, sin, cos, length, normalize, normalWorld, positionWorld, cameraPosition, dFdx, dFdy, attribute, varying } from 'three/tsl';
import { inTurn } from '../shell/turn.js';
import { evened, meadow, straw, tidal } from '../shared/morning.js';
import { sharpen } from '../shell/sharpen.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// a number pair for every cell of the plane, 0 to 1 (pcg2d; tools/granite/lay.py has the same)
const scatter = Fn(([cell]) => {
  const m = 1664525, v = uvec2(cell.add(32768)).toVar(); v.assign(v.mul(uvec2(m)).add(uvec2(1013904223))); v.x.addAssign(v.y.mul(m)); v.y.addAssign(v.x.mul(m)); v.assign(v.bitXor(v.shiftRight(uvec2(16))));
  v.x.addAssign(v.y.mul(m)); v.y.addAssign(v.x.mul(m)); v.assign(v.bitXor(v.shiftRight(uvec2(16)))); return vec2(v.shiftRight(uvec2(8))).div(16777216);
}).setLayout({ name: 'scatter', type: 'vec2', inputs: [{ name: 'cell', type: 'vec2' }] });
// What stands behind standing water: a mirrored ray sees the sky only where it passes over the land round the pool. For the corners of a pool's sheet (`corners`: x, y, z in metres, one after another) the page works out from the pools' list and
// `over` (tools/over.py: in eight directions, how far off and how high the land stands) how steeply the land rises as seen from there, once, when it begins; the shader only looks between the two nearest directions.
//   const past = pastLand(ctx, geometry, corners, pools, over);   past(R) -> vec4: the rock on the far side as it is lit, and how much of the sky is free (0 to 1) along the mirrored ray R, a unit vector
// SOFT (chosen): the step between the two takes 6 degrees, as the land's own outline has teeth and the eight directions don't, and no line may run over a pool while one walks past. ROCK (chosen, after sunlit and shaded dry rock in photograph 3208): what a wall there gives back.
const SOFT = 0.052, STEEP = 1.5, EIGHT = [0, 1, 2, 3, 4, 5, 6, 7].map(k => [Math.sin(k * Math.PI / 4), -Math.cos(k * Math.PI / 4)]);
export function pastLand(ctx, geometry, corners, pools, over) {
  const n = corners.length / 3, A = new Uint8Array(n * 8), L = ctx.light;
  for (let i = 0; i < n; i++) {
    // (whose corner: the pool of this height whose middle is nearest, in its own widths)
    const x = corners[i * 3], y = corners[i * 3 + 1], z = corners[i * 3 + 2]; let own = 0, best = Infinity;
    pools.forEach(([e, no, m2, level], q) => { const d = Math.hypot(x - e, z + no) / Math.sqrt(m2) + Math.max(0, Math.abs(y - level) - 0.02) * 4; if (d < best) { best = d; own = q; } });
    const [e, no, , level] = pools[own]; for (let k = 0; k < 8; k++) { const [far, high] = over[own][k], off = far - (x - e) * EIGHT[k][0] - (z + no) * EIGHT[k][1]; A[i * 8 + k] = Math.round(Math.min(Math.max(high + level - y, 0) / Math.max(off, far * 0.3, 0.2) / STEEP, 1) * 255); }
  }
  const both = new THREE.InterleavedBuffer(A, 8); ['landA', 'landB'].forEach((name, k) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(both, 4, k * 4, true)));
  const a = varying(attribute('landA', 'vec4')), b = varying(attribute('landB', 'vec4')), way = [0, 1].map(j => [0, 4].map(o => vec4(...EIGHT.slice(o, o + 4).map(d => d[j]))));
  return R => {
    const flat = max(length(R.xz), 1e-4).toVar(), d = R.xz.div(flat).toVar(), near = o => max(way[0][o].mul(d.x).add(way[1][o].mul(d.y)).sub(Math.SQRT1_2), 0).toVar(), wa = near(0), wb = near(1), one = vec4(1);
    const rise = dot(a, wa).add(dot(b, wb)).div(max(dot(wa, one).add(dot(wb, one)), 1e-4)).mul(STEEP).toVar(), free = smoothstep(rise.sub(SOFT), rise.add(SOFT), R.y.div(flat)).max(smoothstep(0.02, 0.004, rise));
    const N = normalize(vec3(d.x.negate(), 0.8, d.y.negate())), rock = vec3(0.38, 0.34, 0.299).mul(L.on(vec3(max(dot(N, L.dir), 0).mul(0.8), 0.6, 0.5), N));
    return vec4(rock, free);
  };
}

const WEED = vec3(0.036, 0.031, 0.019);   // (weed: what grows on rock that the sea never leaves for long; tools/granite/colour.py has the same)

// The map of the cracks (tools/granite/crackmap.py, pack): planes of bytes, each number less the one before it in its row. Unpacked in a worker; two numbers of 32 bits a cell.
// Three cells in four have no crack. So the card holds only the squares of SQUARE x SQUARE cells that have one (13 MB for 34, the very same numbers), WIDE cells to a row: first, row after row, which square stands for each place (0: none), from row `under` on the squares.
const SQUARE = 4, WIDE = 2048, STRIP = 240;   // (cells of the crack map to a square, squares to a row; how many points high a strip of the crack picture is: tools/granite/clefts.py)
// A map with `coded` (tools/start/make.py) comes as: which cells hold a crack, a bit each, row after row; then only those cells' four numbers, first all low bytes, then all high ones, each less what its neighbours let one expect. What the other cells held nobody reads.
export async function unpack(url, w, h, coded = false) {
  const raw = await fetch(url).then(r => r.arrayBuffer());
  const work = async ({ raw, w, h, Q, W, coded }) => {
    const b = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), n = w * h, A = new Uint32Array(n * 2);
    if (coded) {
      const wide = (w + 7) >> 3, on = new Uint8Array(n), V = new Uint16Array(n); let many = 0; for (let i = 0, p = 0; i < h; i++) for (let j = 0; j < w; j++, p++) many += on[p] = b[i * wide + (j >> 3)] >> (j & 7) & 1;
      for (let k = 0, q = wide * h; k < 4; k++) for (let i = 0, p = 0; i < h; i++) for (let j = 0, left = 0; j < w; j++, p++) if (on[p]) {
        const e = b[q] | b[q++ + 4 * many] << 8, up = i && on[p - w], v = (up ? (k < 2 && j && on[p - 1] && on[p - w - 1] ? left + V[p - w] - V[p - w - 1] : V[p - w]) : left) + (e >> 1 ^ -(e & 1)) & 65535; V[p] = left = v; A[2 * p + (k >> 1)] |= k & 1 ? v << 16 : v;
      }
    } else for (let k = 0; k < 4; k++) for (let i = 0, p = 2 * k * n; i < h; i++) for (let j = 0, s = 0; j < w; j++, p++) { s = (s + b[p] + (b[p + n] << 8)) & 65535; A[(i * w + j) * 2 + (k >> 1)] |= k & 1 ? s << 16 : s; }
    const c = Math.ceil(w / Q), r = Math.ceil(h / Q), has = new Uint32Array(c * r); let many = 0;
    for (let i = 0; i < n; i++) if (A[2 * i + 1] >>> 16 & 255) { const k = Math.floor(Math.floor(i / w) / Q) * c + Math.floor((i % w) / Q); has[k] ||= ++many; }
    const under = Math.ceil(c * r / W), H = under + Math.ceil(many * Q / W) * Q, B = new Uint32Array(2 * W * H);
    for (let k = 0; k < has.length; k++) if (has[k]) { const q = has[k] - 1, x = q * Q % W, y = under + Math.floor(q * Q / W) * Q, i0 = Math.floor(k / c) * Q, j0 = k % c * Q; B[2 * k] = has[k]; for (let i = i0; i < Math.min(h, i0 + Q); i++) { const a = 2 * (i * w + j0); B.set(A.subarray(a, a + 2 * Math.min(Q, w - j0)), 2 * ((y + i - i0) * W + x)); } }
    B[1] = under; return B;
  };
  if (typeof Worker === 'undefined') return work({ raw, w, h, Q: SQUARE, W: WIDE, coded });   // (the tools, without a browser)
  return new Promise((ok, no) => {
    const at = URL.createObjectURL(new Blob([`onmessage=e=>(${work})(e.data).then(A=>postMessage(A,[A.buffer]),e=>postMessage(String(e)))`], { type: 'text/javascript' })), W = new Worker(at), end = f => e => { W.terminate(); URL.revokeObjectURL(at); f(e.data ?? e); };
    W.onmessage = e => end(typeof e.data === 'string' ? no : ok)(e); W.onerror = end(no); W.postMessage({ raw, w, h, Q: SQUARE, W: WIDE, coded }, [raw]);
  });
}
const cells = (A, w, h) => { const t = new THREE.DataTexture(A, w, h, THREE.RGIntegerFormat, THREE.UnsignedIntType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; }; return t; };   // (once it is on the card the page needs it no more)

export async function createGranite(ctx, { onProgress = () => {} } = {}) {
  const { renderer, scene, camera } = ctx.app, dir = `${ctx.data}/granite/`, meta = await fetch(dir + 'granite.json').then(r => (r.ok ? r.json() : null)); if (!meta) return null;
  const stamp = `?${encodeURIComponent(meta.made)}`, { ktx } = ctx, parts = 5; let done = 0;
  const lean = ctx.lean ?? 0, M = Object.fromEntries(Object.entries(meta.maps).map(([k, m]) => [k, lean && m.half ? { ...m, ...m.half } : m])), KIND = { colour: [true], light: [false], kind: [false], grain: [true, THREE.RepeatWrapping], pieces: [false], near: [true], rear: [true], view: [true], crystals: [true, THREE.RepeatWrapping] }, tell = x => { onProgress(++done / parts); return x; };
  const picture = (k, small) => ktx.loadAsync(dir + ((small && (M[k].first ?? M[k].small)) || M[k].file) + stamp).then(t => { t.colorSpace = KIND[k][0] ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = KIND[k][1] ?? THREE.ClampToEdgeWrapping; return t; });
  // (one point of nothing, read as the full pictures are: another filter would build the programs anew)
  const empty = colour => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  // (every map that lays a pattern on the rock is there from the first moment, at a quarter or an eighth of its size (tools/granite/small.py): later only its sharpness changes. The leanest page has no cracks and no crystals at all.)
  const little = k => (M[k]?.small && !(lean > 1 && (k === 'pieces' || k === 'crystals')) ? picture(k, true) : Promise.resolve(empty(KIND[k][0]))), C0 = lean > 1 ? null : M.cracks.small, early = Promise.all(['pieces', 'near', 'rear', 'view', 'crystals'].map(little)), map = C => unpack(dir + (C.coded ?? C).file + stamp, ...C.size, !!C.coded), seen = C0 && map(C0); early.catch(() => {}); seen?.catch(() => {});
  const [tc, tl, tk, tg, bin] = await Promise.all([picture('colour', true).then(tell), picture('light', true).then(tell), (M.kind ? picture('kind', true) : Promise.resolve(empty(false))).then(tell), picture('grain', true).then(tell), Promise.all([fetch(dir + meta.mesh.file + stamp).then(r => r.arrayBuffer()), MeshoptDecoder.ready]).then(([b]) => tell(new Uint8Array(b)))]);
  const [tp, tn, tr, tv, tx] = await early;
  const T = { colour: texture(tc), light: texture(tl), kind: texture(tk), grain: texture(tg), pieces: texture(tp), near: texture(tn), rear: texture(tr), view: texture(tv), crystals: texture(tx), cracks: texture(cells(new Uint32Array(2), 1, 1)) };
  // How coarse each picture is still read, in points of the full one: as coarse as the small one is, until the full one has come; then ever finer, within a second (shell/sharpen.js). coarse(k, gradient): the gradient, never shorter than that.
  const soft = ctx.soft ??= sharpen(ctx.app), S = Object.fromEntries(Object.keys(T).filter(k => M[k]?.small && k !== 'cracks').map(k => [k, soft.of(M[k].small ? M[k].size[0] / (M[k].smallSize?.[0] ?? M[k].size[0] / 4) : 0)])), coarse = (k, g) => { if (!S[k]) return g; const v = vec2(g).toVar(); return v.mul(max(1, S[k].div(max(length(v.mul(vec2(...M[k].size))), 1e-6)))); };
  const s = ctx.place.sun.dir, across0 = Math.hypot(s[0], s[2]), U = { close: uniform(new THREE.Vector4(0.15, 2, 1.8, 0.7)), pixel: uniform(0.0008), hue: uniform(0.45), fine: uniform(0.05), shine: uniform(new THREE.Vector4(ctx.app.params.get('shine') === '0' ? 0 : 1, 0.36, 8, 0)), crystals: uniform(new THREE.Vector4(S.crystals && lean < 2 && ctx.app.params.get('crystals') !== '0' ? 1 : 0, 0.6, 0.0009, 0.0017)), dir: uniform(new THREE.Vector3(...s).normalize()), cracks: uniform(0), lip: uniform(1.35), floor: uniform(0.3), salt: uniform(0.5), even: uniform(0.5), fleck: uniform(1.75), calm: uniform(+(ctx.app.params.get('calm') ?? 0.35)), glance: uniform(0), gold: uniform(new THREE.Vector3(0.75, 0.65, 2.8)), bare: uniform(ctx.app.params.get('bare') !== '0' ? 1 : 0), squares: uniform(new THREE.Vector2(1, 1)), crack: uniform(new THREE.Vector4(0, 0, 1, 1)), shade: uniform(0.6), film: uniform(0.33), blue: uniform(1.8), above: uniform(4), slope: uniform(new THREE.Vector4(0.05, 1, 0.8, 1.25)) }, axis = vec2(s[0] / across0, -s[2] / across0);   // (axis: where the sun stands, on the map. close: how much of the made grain's damping holds on the coarser picture behind the spot, where the picture's own points are 1.25 cm wide; how many times farther, and how many times stronger, the crystals are drawn on the land than on the photographed patches, which bring their own; how much of the sheet of steep rock lies on made ground. shade: what is left of the grain's contrast in the sky's light, as an exponent. film: how strongly the water on wet rock mirrors the sky, against a closed sheet of it. blue: the most blue that rock in the shade may have, against its red. above: how many times sooner the pictures from the eyes are left at one's feet, slopes up to some 45 degrees included, where the maps from above hold a picture of their own. slope: pieces on a slope: how wide the map from above is read there, m, how much so, how much of the sheet of steep rock comes in, the grain's contrast as an exponent. crystals: the finest grain: there or not, its strength, and how wide a picture point on the rock is, m, where it is whole and where it has ended)
  // (the map of the cracks: first that of all one sees from the spot, then the whole. crack: from where, how many cells)
  const mapped = async (A, { from: [x, y], size: [w, h] }) => { const under = A[1], t = cells(A, WIDE, A.length / 2 / WIDE), was = T.cracks.value; await soft.place(t); T.cracks.value = t; U.crack.value.set(x, y, w, h); U.squares.value.set(Math.ceil(w / SQUARE), under); U.cracks.value = 1; was.dispose(); }, first = seen?.then(A => mapped(A, C0)).catch(e => console.error(e)); if (first) { if (ctx.before) ctx.before.push(first); else await first; }
  const flat = v => vec2(v.x, v.z.negate()), size = vec2(M.colour.size[0] * M.colour.step, M.colour.size[1] * M.colour.step), from = vec2(...M.colour.from);

  // Three examples of grain (calm rock, rough rock, soil with dry grass; kinds: the share of each) laid without a repeat (after Heitz and Neyret 2018, with Burley's weights): a net of triangles, each corner with a place of its own in the examples, the three of a triangle laid over
  // each other with weights so steep that in most places only one shows, and the contrast given back that is lost where two mix. Nothing is turned, since the light in the examples has its direction;
  // half of the cells are mirrored across the sun's own upright plane, which leaves the light as it is.
  const layer = (k, tex, pick, none) => { const m = M[k]; const side = m.cell, exemplar = m.size[0] * m.step; return Fn(([p, gx, gy, kinds]) => {
    const q = p.div(side).toVar(), dx = coarse(k, gx.div(exemplar)).toVar(), dy = coarse(k, gy.div(exemplar)).toVar(), v = q.y.mul(2 / Math.sqrt(3)).toVar(), u = q.x.sub(v.mul(0.5)).toVar(), i = floor(vec2(u, v)).toVar(), f = vec2(u, v).sub(i).toVar(), up = step(1, f.x.add(f.y)).toVar();
    const w = select(up.greaterThan(0.5), vec3(f.x.add(f.y).sub(1), f.y.oneMinus(), f.x.oneMinus()), vec3(f.x.add(f.y).oneMinus(), f.x, f.y)).toVar(), sum = none(0).toVar(), all = float(0).toVar(), sq = float(0).toVar();
    w.assign(w.mul(w).mul(w)); w.assign(w.mul(w).mul(w)); w.divAssign(w.x.add(w.y).add(w.z));
    [[w.x, vec2(up, up)], [w.y, vec2(1, 0)], [w.z, vec2(0, 1)]].forEach(([k, corner]) => If(k.greaterThan(0.004), () => {
      const cell = i.add(corner).toVar(), r = scatter(cell).toVar(), flip = r.x.mul(64).fract().greaterThan(0.5), turn = a => { const b = dot(a, axis).mul(2); return select(flip, axis.mul(b).sub(a), a); };
      sum.addAssign(pick(tex.sample(turn(p).div(exemplar).add(r)).grad(turn(dx), turn(dy)).rgb, kinds).mul(k)); all.addAssign(k); sq.addAssign(k.mul(k));
    }));
    return max(sum.div(all).mul(m.scale).sub(1).mul(all).mul(sq.inverseSqrt()).add(1), none(0.04));
  }); };   // (no layout of its own: three.js would make it a function apart, and such a one cannot read a picture)
  const lay = layer('grain', T.grain, (c, kinds) => dot(c, kinds), float), fine = M.crystals && layer('crystals', T.crystals, c => c, vec3);
  // the picture point's own outline on the surface: across the line of sight, and along it, where it is drawn out
  const outline = (P, N, across) => { const E = cameraPosition.sub(P).toVar(), V = normalize(E).toVar(), a = normalize(cross(N, V).add(vec3(1e-4, 0, 0))).toVar(); return [a.mul(across).toVar(), cross(a, N).mul(across.div(max(abs(dot(N, V)), 0.12))).toVar()]; };
  const CALM = vec3(1, 0, 0), grainOver = (P, N, across, [a, b], kinds = CALM, up = N.y) => {
    const g = float(1).toVar(), near = smoothstep(U.fine.mul(0.4), U.fine, across).oneMinus().toVar();
    If(near.greaterThan(0), () => {
      const top = smoothstep(0.62, 0.78, abs(up)).toVar(), got = float(0).toVar();
      If(top.greaterThan(0), () => { got.addAssign(lay(flat(P), flat(a), flat(b), kinds).mul(top)); });
      If(top.lessThan(1), () => { const x = abs(N.x).greaterThan(abs(N.z)), on = v => select(x, v.zy, v.xy); got.addAssign(lay(on(P).add(vec2(5.3, 71.9)), on(a), on(b), kinds).sub(1).mul(0.75).add(1).mul(top.oneMinus())); });
      g.assign(mix(float(1), got, near));
    });
    return g;
  };

  // (Grain, crystals and the sheet of steep rock choose the plane they lie in by the triangle's own bearing: the corners' may say steep where the triangle is level, and then all three were drawn out into hairs.)
  // The crystals themselves (tools/granite/crystals.py): granite from the closest photograph, 0.4 mm a point, only what lies between 1 and some 9 mm, as a factor for each colour with the mean 1. A photograph on a patch holds 3 mm
  // and more, the maps 5: nearer than some 1.5 m that is soft, and this is laid over it, on the rock itself, so it stands still when one walks. Past 2 m nothing of it is read.
  // Round the pool behind the dome 3208 and 3209 show the crystals from a man's height: beige, a few dark ones among them, with .5 to .6 of contrast (the logarithm's spread, 1.3 mm a point), where grain and crystals made .9 of it, black and white.
  // In that place (its middle and half its size, m; it runs out over `soft`) both are weaker. -> 0 to 1
  const still = M.rear?.calm, stilled = P => { const d = abs(flat(P).sub(vec2(...still.at))).sub(vec2(...still.half)).toVar(); return smoothstep(0, still.soft, max(d.x, d.y)).oneMinus(); };
  const crystals = (P, N, reach = 1, much = 1) => {
    if (still) much = stilled(P).mul(still.crystals - 1).add(1).mul(much);
    much = L.grey.mul(-0.4).add(1).mul(much);   // (what the low sun picks out of them, under clouds gone: shared/morning.js, KNOBS)
    const out = vec3(1).toVar(), across = P.sub(cameraPosition).length().mul(U.pixel).toVar(), near = smoothstep(U.crystals.z.mul(reach), U.crystals.w.mul(reach), across).oneMinus().mul(U.crystals.x).toVar();
    if (fine) If(near.greaterThan(0.004), () => {
      const [a, b] = outline(P, N, across), top = smoothstep(0.62, 0.78, abs(N.y)).toVar(), got = vec3(0).toVar();
      If(top.greaterThan(0), () => { got.addAssign(fine(flat(P), flat(a), flat(b), CALM).mul(top)); });
      const x = smoothstep(0.42, 0.58, abs(N.x).div(max(abs(N.x).add(abs(N.z)), 1e-3))).toVar(), add = (on, k) => If(k.greaterThan(0), () => { got.addAssign(fine(on(P).add(vec2(5.3, 71.9)), on(a), on(b), CALM).mul(k)); });
      If(top.lessThan(1), () => { add(v => v.zy, x.mul(top.oneMinus())); add(v => v.xy, x.oneMinus().mul(top.oneMinus())); });
      out.assign(got.sub(1).mul(near.mul(U.crystals.y).mul(much)).add(1).max(0.05));
    });
    return out;
  };

  // Two numbers for a place on the rock, about -2 to 2, that change from one crystal to the next: the crystals' own picture read some 2.4 mm wide, at two places. They stand still on the rock; what a photograph shows softly gets edges like crystals by them (rock.js)
  const flecks = (P, N, across) => { const n = abs(N), p = select(n.y.greaterThan(max(n.x, n.z)), flat(P), select(n.x.greaterThan(n.z), P.zy, P.xy)).div(M.crystals.size[0] * M.crystals.step).toVar(), e = max(across, 0.0024).div(M.crystals.size[0] * M.crystals.step).toVar(), read = o => T.crystals.sample(p.add(o)).grad(vec2(e, 0), vec2(0, e)).g.mul(M.crystals.scale).sub(1); return vec2(read(vec2(0)), read(vec2(0.413, 0.219))).mul(U.fleck).clamp(-2, 2); };

  // The cracks: strips of them (tools/granite/clefts.py) laid along lines, on any mesh. A map of the ground says for every cell of 4 cm where in the picture of the strips its middle lies, which way the strip runs there, how
  // wide it is drawn and how much it counts; a crack is as good as straight across a cell, so every point finds its place from there. A strip holds the ground's slope across it and along it and how much of the sky each
  // side leaves open, no light: that is worked out here, for any sun. Under water weed and sand fill the cracks. Where a picture point has grown wider than a crack, what all cracks leave of the brightness stands
  // instead (far). lip: how much steeper than carved the cracks' sides take the sun, floor: what of the sky still comes to a crack's bottom, so that it is dark rock and no black line (both chosen). -> how much the ground leans to the sun (to be added to the cosine), how much of the sun comes, how much of the sky, and that brightness
  const C = M.cracks, K = M.pieces, texel = 1 / K.step, high = s[1] / across0, long = across0 / Math.hypot(...s), cracked = (P, N, [a, b], far) => {
    const dry = smoothstep(0.3, 0.5, N.y).mul(smoothstep(0.35, 0.9, P.y)).toVar(), top = dry.mul(U.cracks).toVar(), dark = mix(1, far, dry).toVar(), f = vec4(0, 1, 1, dark).toVar(), fa = flat(a).toVar(), fb = flat(b).toVar();
    If(top.greaterThan(0).and(max(length(fa), length(fb)).lessThan(0.16)), () => {
      const p = flat(P).sub(U.crack.xy).div(C.step).toVar(), cell = floor(p).toVar(), held = cell.clamp(vec2(0), U.crack.zw.sub(1)).toVar(), square = floor(held.div(SQUARE)).toVar(), k = int(square.y.mul(U.squares.x).add(square.x)).toVar(), q = int(T.cracks.load(ivec2(k.mod(WIDE), k.div(WIDE))).x).sub(1).mul(SQUARE).toVar(), c = uvec2(0).toVar(), within = step(0, min(min(cell.x, cell.y), min(U.crack.z.sub(cell.x), U.crack.w.sub(cell.y)).sub(1))), bits = (x, n, w) => x.shiftRight(uint(n)).bitAnd(uint((1 << w) - 1)), near = smoothstep(0.06, 0.16, max(length(fa), length(fb))).oneMinus().mul(U.cracks).toVar();
      f.w.assign(mix(dark, 1, near)); If(q.greaterThanEqual(0), () => { c.assign(T.cracks.load(ivec2(q.mod(WIDE), q.div(WIDE).mul(SQUARE).add(int(U.squares.y))).add(ivec2(held.sub(square.mul(SQUARE))))).xy); });
      const share = float(bits(c.y, 16, 8)).div(255).mul(top).mul(within).toVar();
      If(share.greaterThan(0), () => {
        const angle = float(bits(c.y, 0, 10)).mul(Math.PI / 512).toVar(), e1 = vec2(cos(angle), sin(angle)).toVar(), e2 = vec2(e1.y.negate(), e1.x).mul(select(bits(c.y, 24, 1).equal(uint(1)), 1, -1)).toVar(), thin = float(texel).div(float(bits(c.y, 10, 6)).mul(C.width[1]).add(C.width[0])).toVar();
        const d = p.sub(cell).sub(0.5).mul(C.step).toVar(), way = v => dot(v, e1).clamp(-0.08, 0.08).mul(texel), n = vec2(1 / K.size[0], 1 / K.size[1]), g = flat(P), run = float(bits(c.x, 0, 16)).div(16).add(dot(d, e1).mul(texel)), beside = float(bits(c.x, 16, 16)).div(C.across ?? 64).add(dot(d, e2).mul(thin)).toVar();
        // No crack is as wide all along: every place has its own share of the strip's width, .5 to 1.5 of it, changing over some 20 to 60 cm, and where a crack counts less, towards its ends, it narrows to a hair. The strip is drawn in or out about its own middle, never past its border.
        const mid = floor(beside.div(STRIP)).add(0.5).mul(STRIP).toVar(), wave = sin(g.x.mul(11.3).add(sin(g.y.mul(7.1)).mul(1.7))).add(sin(g.y.mul(14.9).add(sin(g.x.mul(5.3)).mul(2.1)))).mul(0.5).toVar(), narrow = exp2(wave.mul(-0.75).add(0.1)).mul(mix(2.6, 1, smoothstep(0.05, 0.8, share))).toVar(), wide = v => dot(v, e2).mul(thin).mul(narrow), at = vec2(run, beside.sub(mid).mul(narrow).clamp(-STRIP / 2 + 2, STRIP / 2 - 2).add(mid)).add(0.5).mul(n);
        const t = T.pieces.sample(at).grad(coarse('pieces', vec2(way(fa), wide(fa)).mul(n)), coarse('pieces', vec2(way(fb), wide(fb)).mul(n))).toVar(), slope = t.xy.sub(K.zero).mul(K.slope).mul(U.lip).toVar(), to = vec2(dot(axis, e2), dot(axis, e1)).toVar();   // (slope: across, along; to: where the sun stands, seen from the strip)
        const over = abs(to.x).div(vec2(to.x, high).length()), lit = smoothstep(over.sub(0.08), over.add(0.04), select(to.x.greaterThan(0), t.w, t.z));   // (the sun comes where it stands higher than the rock on its side, seen square to the crack)
        f.xyz.assign(mix(vec3(0, 1, 1), vec3(dot(slope, to).mul(-long), lit.mul(dot(slope, slope).add(1).inverseSqrt()), mix(U.floor, 1, t.z.add(t.w).mul(0.5))), share.mul(near)));
      });
    });
    return f;
  };

  // What the sea wets: up to a height that kind.a holds for every place (tools/granite/wet.py: some 1.3 m over calm water near the sea, broken into patches and tongues), a little higher in a crack, its edge broken by the grain. 0 to 1
  const L = ctx.light, HIGH = M.kind?.high ?? 0, LUM = vec3(0.2126, 0.7152, 0.0722);
  const wetAt = (line, P, g, open) => (HIGH ? smoothstep(-0.12, 0.08, line.mul(HIGH).sub(P.y).add(float(g).sub(1).mul(0.06)).add(float(open).oneMinus().mul(0.25))) : float(0));
  // Wet rock: darker and deeper in colour (by how much dry rock darkens), and a film on it that mirrors the sky. It is thin: it shines on the crystals that stand up to the light, here and there, and hardly between them (the photographs beside the foam: dark brown, no blue in it); none in a crack, none under water (calm water stands at .48 m). No glint of the sun.
  const soak = (colour, wet, much = 1) => mix(colour, pow(max(colour, vec3(1e-4)), vec3(1.15)).mul(0.66), float(wet).mul(much));
  const film = (N, P, wet, g, open) => {
    const out = vec4(0).toVar();
    if (ctx.sky) If(float(wet).greaterThan(0.01), () => {
      const V = normalize(cameraPosition.sub(P)).toVar(), nv = max(dot(N, V), 0).toVar(), share = nv.add(0.15).clamp(0, 1).oneMinus().pow(5).mul(0.98).add(0.02).mul(wet).mul(smoothstep(0.7, 0.97, open)).mul(smoothstep(0.85, 1.5, g).mul(1.2).add(0.3)).mul(U.film).mul(smoothstep(0.42, 0.6, P.y)).toVar(), R = N.mul(nv.mul(2)).sub(V).toVar();
      R.y.assign(max(R.y, 0.03)); out.assign(vec4(min(ctx.sky.blurred(normalize(R), float(2)), vec3(1.2)).mul(share), share));
    });
    return out;
  };
  // Photographs of the ground laid on it, fine shade included: `near` round the spot (5 mm), `rear` the ground behind it (1.25 cm). a: up to 1 how much it counts, above 1 how much of it is the photograph of the very place and not a piece from elsewhere
  // On a slope a map from above is drawn out downhill: where that shows (over two of the picture's points) it is read as wide along the slope as it is long down it, a soft spot instead of a streak; what is finer the grain has.
  const slope = (N, up, across, [a, b]) => { const h = flat(N).toVar(), down = h.div(max(length(h), 1e-4)).toVar(), side = vec2(down.y.negate(), down.x).toVar(); return { side, down, up: max(up, 0.15), bare: float(0).toVar(), across, a: vec2(dot(a, side), dot(a, down)).toVar(), b: vec2(dot(b, side), dot(b, down)).toVar() }; };
  const spread = ({ side, down, up, even = up, across, a, b }, d, step) => { const long = float(step).div(up).toVar(), t = smoothstep(1.5, 3, long.div(across)).mul(smoothstep(0.62, 0.85, even).oneMinus()).toVar(), x = vec2(a.x, b.x).length(), y = vec2(a.y, b.y).length(); return [mix(d[0], side.mul(vec2(x, long).length().mul(select(a.x.lessThan(0), -1, 1))), t), mix(d[1], down.mul(y.mul(select(b.y.lessThan(0), -1, 1))), t)]; };
  // Pieces (not the photograph of the very place) laid on a slope would still show their own grain drawn out into hairs: there the map gives the tones alone, read some 5 cm wide along the surface every way, and what is finer comes from the grain and the sheet of steep rock, which lie on the slope itself at their true size. -> lean.bare: how much so
  // The map behind ends in the midst of photographed ground, at N 48 and E 52: over the last OUT metres (chosen) it runs out there, its darker places first, so that no straight border shows
  const OUT = 3, runsOut = (left, bright) => smoothstep(0.1, 0.9, min(left.x, left.y).div(OUT).add(bright.sub(0.2).mul(0.6)).clamp(0, 1).mul(smoothstep(0, 0.4, min(left.x, left.y)))).toVar();
  const laidOut = (k, P, d, lean) => { const m = M[k], n = vec2(m.size[0] * m.step, m.size[1] * m.step), at = flat(P).sub(vec2(...m.from)).div(n).toVar(), off = abs(at.sub(0.5)).toVar(), [g0, g1] = spread(lean, d, m.step), t = T[k].sample(at).grad(coarse(k, g0.div(n)), coarse(k, g1.div(n))).toVar(), out = vec4(t.rgb.mul(m.scale), select(max(off.x, off.y).lessThan(0.5), k === 'rear' ? t.a.mul(2).mul(runsOut(off.oneMinus().sub(0.5).mul(n), t.g)) : t.a.mul(2), 0)).toVar(), bare = smoothstep(0.6, 0.88, lean.even).oneMinus().mul(smoothstep(0.1, 0.5, t.a.mul(2).sub(1)).oneMinus()).mul(U.slope.y).toVar();
    If(bare.greaterThan(0.01), () => { const w = max(U.slope.x, lean.across.mul(1.5)).toVar(); out.assign(vec4(mix(out.rgb, T[k].sample(at).grad(lean.side.mul(w).div(n), lean.down.mul(w.mul(lean.up)).div(n)).rgb.mul(m.scale), bare), out.a)); lean.bare.assign(max(lean.bare, bare.mul(min(out.a, 1)))); }); return out; }, level = up => smoothstep(0.18, 0.36, up);
  // (one laid over the other: the colours count by how much there is of each)
  const over = (a, b) => { const x = min(a.a, 1).toVar(), y = min(b.a, 1).mul(x.oneMinus()).toVar(); return vec4(a.rgb.mul(x).add(b.rgb.mul(y)).div(max(x.add(y), 1e-3)), x.add(y).add(max(a.a.sub(1), 0)).add(max(b.a.sub(1), 0).mul(x.oneMinus()))); };
  // Steep rock that no photograph shows (tools/granite/wall.py): a sheet of photographed steep rock, 12 m along and 16 m up, its large tones taken out, laid by height and by east or north, whichever the face runs along; to and fro along its length, so that it meets itself. It lies in a
  // corner of the map behind where there is only sea. -> its brightness and hue against their mean, less of it where no sun comes: it was sunlit rock
  const W = M.rear?.wall, wall = (P, N, [a, b], lit) => {
    const n = vec2(M.rear.size[0] * M.rear.step, M.rear.size[1] * M.rear.step), [x0, y0] = W.at, [long, high] = W.size, share = smoothstep(0.35, 0.65, abs(N.x).div(max(abs(N.x).add(abs(N.z)), 1e-3))).toVar(), sum = vec3(0).toVar();
    const read = (along, off) => T.rear.sample(vec2(along(P).add(off).div(2 * long).fract().mul(2).sub(1).abs().mul(long).clamp(0.04, long - 0.04).add(x0), P.y.sub(W.low).clamp(0.04, high - 0.04).add(y0)).div(n)).grad(coarse('rear', vec2(along(a), a.y).div(n)), coarse('rear', vec2(along(b), b.y).div(n))).rgb.mul(M.rear.scale);
    If(share.greaterThan(0), () => { sum.addAssign(read(v => v.z, 503.7).mul(share)); }); If(share.lessThan(1), () => { sum.addAssign(read(v => v.x, 500).mul(share.oneMinus())); });
    return pow(max(sum, vec3(0.05)), vec3(mix(0.55, 1, lit)));
  };
  // The view from the south (tools/granite/view.py): photographs that look over the spot from beside the lighthouse, brought to one place and one picture. A surface it shows takes its light straight from there, steep faces
  // included, with the shade the sun drew on the day; what lies behind something else is told by the distance kept beside the colours (a: 1/255 to 1 over view.range), which is also set off where the picture fades out.
  // Ground that one looks down on, but which the photograph saw at a glancing angle, is drawn out in it, and so is ground at one's feet (drawn: over how many points of .8 mrad one of the picture's points is spread): both are left to the maps from above, level ground (which these show well) twice as soon. -> rgb: light, a: how much it counts
  // `more` pictures taken from other places may lie in the same file: the one from the spot itself holds the rocks to the left and behind (tools/granite/front.py), photographs from the paths laid on what one sees there, and whole pieces of photographed rock where they show nothing.
  const Q = M.view, SEEN = Q ? [{ ...Q, at: Q.more ? [0, 0, Q.size[0], Q.more[0].at[1]] : [0, 0, ...Q.size] }, ...(Q.more ?? [])] : [], viewed = (Q, P, N, [a, b], up, round = N, laid = float(0)) => {   // (round: the bearing between the corners. A single triangle that lies a little aslant would say the photograph saw it at a glance, and stand there bare, a blue sliver: it is left out only where both bearings say so)
   
    const { size: all } = M.view, [x0, y0, wide_, high_] = Q.at, [no, nil] = Q.near ?? [0.7, 1.4], mid = vec2((x0 + wide_ / 2) / all[0], (y0 + high_ / 2) / all[1]), half = vec2((wide_ / 2 - 3) / all[0], (high_ / 2 - 3) / all[1]);
    // (and at once where one looks at that ground half as steeply again as the photograph did, slopes included: on the way up from the spot it stood there as smears metres long)
    const [right, down, ahead] = Q.axes.map(v => vec3(...v)), q = P.sub(vec3(...Q.eye)).toVar(), z = dot(q, ahead).toVar(), at = vec2(dot(q, right), dot(q, down)).div(max(z, 0.1)).toVar(), size = vec2(Q.focal / all[0], Q.focal / all[1]), uv = at.mul(size).add(mid).toVar(), off = abs(uv.sub(mid)).sub(half).toVar(), v = vec4(0).toVar();
    If(max(off.x, off.y).lessThan(0).and(z.greaterThan(1)), () => {
      const g = w => vec2(dot(w, right), dot(w, down)).sub(at.mul(dot(w, ahead))).div(z).mul(size), far = length(q).toVar(), eye = cameraPosition.sub(P).toVar(), off_ = length(eye).toVar(), slant = max(abs(dot(N, q)).div(far), 0.02).toVar(), facing = max(max(slant, dot(round, q).negate().div(far)), 0.02).toVar(), glance = abs(dot(N, eye)).div(off_).div(facing).toVar(), one = far.div(Q.focal).toVar(), drawn = glance.mul(one).div(off_.mul(0.0008));   // (drawn: how many of the screen's points one of the picture's is long, for one who looks the way it did. Who looks across its line of sight sees the streak at its full length: that is asked below, or the slope up from the spot is covered in smears metres long)
      // (there one of its points is a streak on the ground, `long` along its line of sight and `one` across it. Where that shows, over two of this picture's points, it is read as wide across as it is long: a soft round spot; what is finer the grain has)
      const side = normalize(cross(N, q).add(vec3(1e-5, 0, 0))).toVar(), away = cross(side, N).toVar(), long = one.div(slant).toVar(), ax = vec2(dot(a, side), dot(a, away)).toVar(), bx = vec2(dot(b, side), dot(b, away)).toVar(), streak = smoothstep(1.5, 3, vec2(ax.y.div(dot(ax, ax)), bx.y.div(dot(bx, bx))).length().mul(long)).toVar();
      const flat_ = smoothstep(0.55, 0.8, up).add(1).toVar(), wide = vec2(ax.x, bx.x).length().toVar(), deep = vec2(ax.y, bx.y).length().toVar(), first = mix(a, side.mul(vec2(wide, long).length().mul(ax.x.sign())), streak), second = mix(b, away.mul(max(deep, long).mul(bx.y.sign())), streak), t = T.view.sample(uv).grad(coarse('view', g(first).mul(0.75)), coarse('view', g(second).mul(0.75))).toVar();
      const loose = Q.near ? long.mul(1.5).min(1.5) : float(0);   // (level ground at a glance: from one of the picture's points to the next its distance grows by `long`)
      v.assign(vec4(t.rgb.mul(Q.scale), smoothstep(no, nil, abs(far.sub(mix(Q.range[0], Q.range[1], t.a))).sub(loose)).oneMinus().mul(step(0.01, t.a)).mul(smoothstep(4, 8, glance.mul(flat_)).oneMinus()).mul(smoothstep(4, 8, long.mul(length(cross(away, eye))).div(off_.mul(off_)).div(0.0008).mul(flat_)).oneMinus()).mul(smoothstep(10, 20, drawn.mul(flat_).mul(mix(mix(1, 4, smoothstep(1.4, 2.4, glance)), mix(U.above, 100, smoothstep(1.4, 2.4, glance)), laid.mul(smoothstep(0.5, 0.75, up))))).oneMinus())));
    });
    return v;
  };
  // Ground that no photograph shows from above (tools/granite/bare.py): two examples of photographed ground, rock and dry grass, colour against its own broad tone, in two corners of the map behind where there is only sea. They are laid like the grain, without a repeat, but in patches some
  // 2 m wide and each patch from inside its example, over the survey's colours, which keep the tone of every place. On slopes the sheet of steep rock takes over. In the shade less of it shows: it was sunlit ground. -> a factor for each colour, mean 1
  const E2 = M.rear?.bare, SIDE = 1.9, bared = (P, [a, b], up, soil, lit) => {
    const n = vec2(M.rear.size[0] * M.rear.step, M.rear.size[1] * M.rear.step), side = vec2(SIDE, SIDE * Math.sqrt(3) / 2), p = flat(P).add(vec2(0.31, 0.74)).toVar(), v = p.y.div(side.y).toVar(), u = p.x.div(side.x).sub(v.mul(0.5)).toVar(), i = floor(vec2(u, v)).toVar(), f = vec2(u, v).sub(i).toVar(), high = step(1, f.x.add(f.y)).toVar(), da = coarse('rear', flat(a).div(n)).mul(n).toVar(), db = coarse('rear', flat(b).div(n)).mul(n).toVar();
    const w = select(high.greaterThan(0.5), vec3(f.x.add(f.y).sub(1), f.y.oneMinus(), f.x.oneMinus()), vec3(f.x.add(f.y).oneMinus(), f.x, f.y)).toVar(), sum = vec3(0).toVar(), all = float(0).toVar(), sq = float(0).toVar(); w.assign(w.mul(w).mul(w)); w.assign(w.mul(w).mul(w)); w.divAssign(w.x.add(w.y).add(w.z));
    const read = (E, at, turn) => T.rear.sample(at.mul(vec2(...E.size).sub(2 * SIDE)).add(SIDE).add(turn[2]).add(vec2(...E.at)).div(n)).grad(turn[0].div(n), turn[1].div(n)).rgb.mul(M.rear.scale);
    [[w.x, vec2(high, high)], [w.y, vec2(1, 0)], [w.z, vec2(0, 1)]].forEach(([k, corner]) => If(k.greaterThan(0.01), () => {
      const cell = i.add(corner).toVar(), own = p.sub(vec2(cell.x.add(cell.y.mul(0.5)), cell.y).mul(side)).toVar(), r = scatter(cell.add(vec2(17, 5))).toVar(), flip = r.y.mul(64).fract().greaterThan(0.5), turn = [da, db, own].map(a => { const b = dot(a, axis).mul(2); return select(flip, axis.mul(b).sub(a), a).toVar(); }), got = vec3(0).toVar();
      If(soil.lessThan(1), () => { got.addAssign(read(E2.rock, r, turn).mul(soil.oneMinus())); }); If(soil.greaterThan(0), () => { got.addAssign(read(E2.soil, r, turn).mul(soil)); });
      sum.addAssign(got.mul(k)); all.addAssign(k); sq.addAssign(k.mul(k));
    }));
    return pow(max(sum.div(all).sub(1).mul(all).mul(sq.inverseSqrt()).mul(U.bare).add(1), vec3(0.15)), vec3(mix(0.6, 1, lit))).mul(smoothstep(0.35, 0.6, up)).add(smoothstep(0.35, 0.6, up).oneMinus());
  };
  // The top of the golden boulder by the channel: no photograph shows it but at a glance. The example of bare rock lies there as long soft folds, beside a face full of crystals 1 to 3 cm wide. Inside a circle (its middle and radius) the example counts less, and the crystals' own picture is laid some three times as large.
  // (U.gold: how much of the example goes, how strong the large crystals are, how many times as large. A power, not a factor: the dark ones stay brown, as on the face. base.crystals false: that program has no room for one more picture)
  const golden = (P, up) => (E2?.golden && fine ? smoothstep(0.88, 1.06, length(flat(P).sub(vec2(...E2.golden.at))).div(E2.golden.wide)).oneMinus().mul(smoothstep(0.36, 0.56, up)) : float(0));
  // Ground made by hand (tools/granite/cleft.py: the cleft at the slope's left end) is not what the photographs saw there, and the sheet of steep rock would lay its own cracks and shadows over it: inside an ellipse (its middle, the way it runs, half its length and width) neither the view nor the photographs from above count, the sheet hardly, and no crack is drawn on it.
  // (view.blind: small circles, x, z and radius, where the picture from the landing shows something that does not lie there)
  const handmade = M.view?.not ? P => { const [x, z, ex, ez, l, w] = M.view.not, d = flat(P).sub(vec2(x, -z)).toVar(); return smoothstep(0.92, 1.04, vec2(dot(d, vec2(ex, -ez)).div(l), dot(d, vec2(ez, ex)).div(w)).length()).toVar(); } : () => float(1);
  // The maps from above turn the rock's hue about three times too far: 1127 places of dry sunlit rock in twelve photographs, their light taken out, have red to green 1.08 to 1.24 where the maps have .9 to 1.6 and more, lilac at one end and pink at the other.
  // So on rock, not on grass, the logarithm of red to green and of red to blue keeps U.hue of its way from the photographs' middle, 1.14 and 1.27; the brightness stays (measured: the middle, and a share of .35; .45 chosen, for the reds of 3118 are real)
  const hued = (c, soil) => { const q = max(c, vec3(1e-4)).toVar(), red = q.g.mul(pow(1.14, U.hue.oneMinus())).mul(pow(q.r.div(q.g), U.hue)).toVar(), v = vec3(red, q.g, red.div(pow(1.27, U.hue.oneMinus()).mul(pow(q.r.div(q.b), U.hue)))).toVar(); return mix(c, v.mul(dot(q, LUM).div(dot(v, LUM))), smoothstep(0.35, 0.65, soil).oneMinus()); };
  // Dry granite's broad shine towards the low sun: its small faces mirror the sun one by one, all of them together over some 30 degrees. What a rough surface throws back (Trowbridge and Reitz's spread of small faces, Fresnel's share at 4 % looking straight on), as light to be added
  // after the colour: it is white. sun: the sun's share of the light at the place, its slope counted in, so there is none in shade. g: the grain there (mean 1): the bright crystals shine more, the pits less, and as that part's mean stays 1 the distance changes nothing. U.shine: strength, the spread squared (measured: 1767 patches of dry rock in twelve photographs, 4 to 60 degrees off; the strength came out as Fresnel's own, 1), how much the grain counts (chosen)
  const shine = (P, N, sun, g = 1, eye = cameraPosition) => {
    if (!U.shine.value.x) return vec3(0);   // (?shine=0)
    const V = normalize(vec3(eye).sub(P)).toVar(), H = normalize(V.add(U.dir)).toVar(), nh = dot(N, H).max(0).toVar(), a = U.shine.y, k = 0.3, d = nh.mul(nh).mul(a.sub(1)).add(1).toVar();
    return L.sun.mul(max(sun, 0).mul(U.shine.x).mul(a).mul(dot(V, H).oneMinus().max(0).pow(5).mul(0.96).add(0.04)).div(d.mul(d).mul(abs(dot(N, V)).mul(1 - k).add(k)).mul(max(dot(N, U.dir), 0).mul(1 - k).add(k)).mul(4)).mul(float(g).sub(1).mul(U.shine.z).add(1).max(0)));
  };
  // In a painted picture a joint is dark paint, no shape: below .2 of white the shine goes back, at .06 there is none (of the sunlit rock's paint nine tenths are lighter than .15 to .3, MEASURED). paint: the picture's colour before the grain.
  const bright = paint => smoothstep(0.06, 0.2, dot(paint, vec3(0.2126, 0.7152, 0.0722)));
  const surface = (P, N, across, base0 = null, up = N.y, face = N) => {   // (up: how level the ground is, face: the triangle's own bearing, where the caller knows them: at a rim the corners' bearing is another, and a picture point's outline taken from that one would smear the grain into upright hairs)
    // (on a steep face the maps from above are only a hint: read wide, or every texel would run down it as a stripe)
    const wide = smoothstep(0.35, 0.7, up).oneMinus().mul(0.4).toVar(), o = outline(P, face, across), at = flat(P).sub(from).div(size).toVar(), d = o.map((v, i) => flat(v).add(i ? vec2(0, wide) : vec2(wide, 0)).div(size).toVar()), read = k => T[k].sample(at).grad(coarse(k, d[0]), coarse(k, d[1])), l = read('light').toVar(), kind = (base0?.kind ?? read('kind')).toVar();
    // (close by the spot whole pieces of the photographed rock are laid where no photograph shows the ground: they bring their own grain, the finest excepted; cracks they have none, those are made on them as elsewhere. There: how much a photograph or made forms count at the place, steep faces included: no crack is made on those)
    const theirs = handmade(P);
    // (which picture counts at a place, and which way a steep face runs, is asked of a bearing two thirds the corners', one third the triangle's own: with the triangle's alone every flat side of a boulder chose for itself, and the pictures met along straight edges)
    const calm = normalize(mix(N, face.mul(dot(N, face).sign()), U.calm)).toVar(), glancing = normalize(mix(N, face.mul(dot(N, face).sign()), U.glance)).toVar(), even = min(N.y, abs(calm.y).add(0.06)).toVar();
    const plan = o.map(v => flat(v).toVar()), lean = { ...slope(face, up, across, plan), even }, own = M.near ? laidOut('near', P, plan, lean) : vec4(0).toVar(), there = own.a.toVar(), sharp = min(own.a, 1).toVar(); own.a.mulAssign(level(max(even, N.y.mul(0.8)))); const spent = float(base0?.spent ?? 0).mul(min(own.a, 1)).oneMinus().toVar(), base = base0 && { ...base0, share: float(base0.share ?? 1).mul(spent).toVar(), wet: float(base0.wet ?? 0).mul(spent) }; if (M.rear) { const r = laidOut('rear', P, plan, lean); there.assign(max(there, r.a)); r.a.mulAssign(level(even)); r.rgb.assign(hued(r.rgb, kind.b)); own.assign(over(own, r)); } own.a.mulAssign(theirs);
    const laid = min(own.a, 1).toVar(), soft = own.a.sub(1).clamp(0, 1).toVar(), seen = smoothstep(0.8, 1, soft).toVar(), bare = kind.b.oneMinus(), open = (E2 ? laid.oneMinus().mul(base ? max(float(base.share ?? 1).oneMinus(), base.bare ?? 0) : 1) : float(0)).toVar(), rich = vec3(1).toVar(), wild = kind.r.mul(open.mul(0.75).oneMinus()).toVar(), g = grainOver(P, face, across, o, vec3(wild.oneMinus().mul(bare), wild.mul(bare), kind.b).toVar(), abs(face.y));
    // (where the photographed examples lie on bare rock, they bring the coarser forms: the made grain is mostly that of calm rock there, crystals of some millimetres, at U.salt of its strength; grass keeps its own. Both chosen, after what the photographed rock shows beside it)
    g.assign(mix(g, g.sub(1).mul(U.salt).add(1), open.mul(bare))); g.assign(g.sub(1).mul(smoothstep(0.06, 0.55, abs(dot(normalize(cameraPosition.sub(P)), face))).mul(0.65).add(0.35)).add(1)); If(L.grey.greaterThan(0), () => { g.assign(g.sub(1).mul(L.grey.mul(-0.4).add(1)).add(1)); }); const raw = g.toVar(); if (M.near) g.assign(mix(g, 1, laid.mul(lean.bare.oneMinus()).mul(mix(0.5, 0.2, smoothstep(0.0015, 0.004, across))).mul(mix(U.close.x, 1, sharp)))); g.assign(pow(g, mix(1, U.slope.w, lean.bare))); if (still) g.assign(pow(g, stilled(P).mul(still.grain - 1).add(1)));   // (what is laid holds nothing finer than two of its cells, 1 to 2.5 cm: below that the grain is nearly as strong as elsewhere; at one's feet, where one sees into the grain of the pieces, half)
    // (seen flat from the side the pits of the grain hide behind the crystals before them: a third of the contrast is left.) What the water sees of a laid piece's own grain: how bright a point is against the land's colour there
    const tone = hued(read('colour').rgb.mul(M.colour.scale), kind.b).toVar(), pits = mix(g, dot(own.rgb, LUM).div(max(dot(tone, LUM), 0.01)).clamp(0.35, 1.8), laid).toVar();
    // (r: where the ground is steep the map from above says too little, there the sun's part is worked out from the slope; a photograph laid on it had the map's light divided out)
    const mine = (a, b) => (base ? mix(a, b, base.share ?? 1) : a), light = mine(vec3(mix(max(dot(N, U.dir), 0).mul(l.a), l.r, max(smoothstep(0.55, 0.8, N.y), laid)), l.g, N.y.mul(-0.5).add(0.5).clamp(0, 1).mul(0.5).add(l.g.oneMinus().mul(0.25))), base?.light).toVar();
    // Grain and cracks do to the sun's light what slopes do: they add up, so that the grain breaks up the edge of a crack's shade. The sky's light the grain changes less, the cracks shut it out.
    const made = smoothstep(0.8, 1, there.sub(1)).oneMinus().mul(base?.cracks ?? 1).mul(theirs).toVar(), k = mix(vec4(0, 1, 1, 1), cracked(P, N, o, l.b), made).toVar(), rest = L.from(N).mul(light.g).add(L.bounce.mul(light.b)).toVar(), whole = L.sun.mul(light.r).add(rest).toVar(), sun = max(light.r.mul(g).add(k.x.mul(l.a).mul(smoothstep(0, 0.12, light.r))), 0).mul(k.y);
    // (the survey's patches some metre wide, olive beside blue, are halved: half of the tone is the mean of 2 m round it)
    if (E2) { If(open.greaterThan(0.01).and(up.greaterThan(0.35)), () => { const soil = smoothstep(0.35, 0.65, kind.b).toVar(), wide = vec2(2).div(size); tone.assign(mix(tone, hued(T.colour.sample(at).grad(vec2(wide.x, 0), vec2(0, wide.y)).rgb.mul(M.colour.scale), kind.b), open.mul(soil.oneMinus()).mul(U.even))); const gold = base?.crystals === false ? float(0) : golden(P, up).mul(soil.oneMinus()).toVar(); rich.assign(mix(vec3(1), bared(P, o, up, soil, smoothstep(0.02, 0.2, light.r)), open.mul(gold.mul(U.gold.x).oneMinus()))); tone.mulAssign(rich); if (base?.crystals !== false && E2.golden && fine) If(gold.greaterThan(0.004), () => { const big = fine(flat(P).div(U.gold.z), flat(o[0]).div(U.gold.z), flat(o[1]).div(U.gold.z), CALM).max(0.06), much = gold.mul(open).toVar(); tone.mulAssign(pow(big, vec3(0.8, 0.9, 1.15).mul(much.mul(U.gold.y))).mul(mix(vec3(1), vec3(1.08, 1.01, 0.86), much))); }); }); }   // (base.bare: how much of the examples lies on a colour that the caller brings)
    const f = L.sun.mul(sun).add(rest.mul(k.z).mul(pow(g, U.shade))).div(max(whole, vec3(1e-4))).mul(k.w).toVar(), colour = mine(mix(tone, own.rgb, laid), base ? mix(WEED, base.bare ? base.colour.mul(rich) : base.colour, smoothstep(0.25, 0.75, P.y)) : null).toVar(), mirror = vec4(0).toVar();
    // (steep faces get their life from the sheet of steep rock)
    if (W) { const steep = smoothstep(mix(0.52, 0.3, laid), mix(0.76, 0.6, laid), even).oneMinus().max(lean.bare.mul(U.slope.z)).mul(base?.share ?? 1).mul(mix(U.close.w, 1, theirs)).mul(smoothstep(0.86, 0.97, abs(face.y).add(abs(calm.y)).mul(0.5)).oneMinus()).toVar(); If(steep.greaterThan(0.01), () => { colour.mulAssign(mix(vec3(1), wall(P, calm, o, smoothstep(0.02, 0.2, light.r)), steep)); }); }
    // (the survey's colours hold the dark band by the sea already, a photographed fill's may not: the first are soaked by half; laid pieces are as dark as the wet rock beside them: they get the film alone)
    const wet = max(wetAt(kind.a, P, pits, k.z), base?.wet ?? 0).mul(seen.oneMinus()).toVar(); colour.assign(soak(colour, wet, (base ? mix(0.5, 1, base.share ?? 1) : float(0.5)).mul(laid.mul(0.8).oneMinus()))); mirror.assign(film(N, P, wet.mul(soft.oneMinus()), pits, k.z).mul(light.g));   // (soft: around photographed ground, and around the photographed rocks, the film runs out over 30 cm)
    // the ground under water that stands in a hollow: a little browner, its cracks half filled (the water itself and its bottom: place/pools.js)
    If(kind.g.greaterThan(0.4), () => { const w = smoothstep(0.44, 0.56, kind.g).mul(smoothstep(0.6, 0.85, N.y)).mul(made).toVar(); f.assign(mix(f, vec3(1), w.mul(0.5))); colour.mulAssign(mix(vec3(1), vec3(0.94, 0.9, 0.84), w)); mirror.mulAssign(w.oneMinus()); });
    // Rock in the shade is blue from the sky, but in the photographs never by more than some 1.8 of blue to one of red (linear). The darkest photographed ground and the survey's colours go far beyond that: such a point is
    // drawn towards the grey of its own brightness until it keeps to that, green and (where no sun comes) red likewise. Sunlit rock is never touched.
    const out = colour.mul(f).toVar(), c = out.mul(whole).toVar(), grey = dot(c, LUM).toVar(), pull = (much, little, most) => much.sub(little.mul(most)).div(max(much.sub(grey).add(grey.sub(little).mul(most)), 1e-5));
    const t = max(pull(c.b, c.r, U.blue), max(pull(c.g, c.r, float(1.4)), pull(c.r, c.g, float(1.5)).mul(smoothstep(0.02, 0.2, light.r).oneMinus()))).clamp(0, 1).toVar(); out.assign(mix(out, grey.div(max(whole, vec3(1e-4))), t));
    // (under clouds: the made rock's colours are the survey's and the photographs' of that morning too. What rock or a form brings along, base, has been through this already)
    // (the laid pieces are .4 to 1.9 times as bright as the ground's own map there, MEASURED: they are read broad themselves, a hand's breadth; and a finger's against an arm's, for the ridges along the joints that the low sun had caught)
    const broadly = (k, w) => { const m = M[k], n = vec2(m.size[0] * m.step, m.size[1] * m.step); return T[k].sample(flat(P).sub(vec2(...m.from)).div(n)).grad(vec2(w, 0).div(n), vec2(0, w).div(n)).rgb.mul(m.scale); };
    // (dry grass, golden in that sun, the same: shared/morning.js. Its rim is the photograph's own, straw against stone; the map of kinds alone, drawn by hand's breadths, laid it over the stone beside it like paint)
    // (dark for the tide's sake is only what lies in its band, as with rock and forms: the photographs' line of wet rock climbs to 1.6 m above the sea in the gully's left wall, and what lay under it there kept that morning's shade as a patch with clean edges)
    If(L.grey.greaterThan(0), () => {
      // (most places lie wholly in one of the two maps: only what counts is read)
      const laidAt = w => { const c = tone.toVar(); If(laid.greaterThan(0), () => { const own = vec3(0).toVar(), part = M.near ? (M.rear ? sharp : float(1)) : float(0); if (M.near) If(part.greaterThan(0), () => { own.addAssign(broadly('near', w).mul(part)); }); if (M.rear) If(part.lessThan(1), () => { own.addAssign(broadly('rear', w).mul(part.oneMinus())); }); c.assign(mix(tone, M.near || M.rear ? own : tone, laid)); }); return c; };
      const wide = laidAt(0.12), narrow = laidAt(0.025), round = laidAt(0.6), e = evened(L, n => (n < 24 ? narrow : n > 24 ? round : wide), out, min(wet, tidal(ctx.place.sea, P.y))), soil = smoothstep(0.35, 0.65, kind.b.add(raw.sub(1).clamp(-1, 1).mul(0.35))).mul(mix(float(1), straw(wide), laid));
      out.mulAssign(mix(mix(vec3(1), e.wide.mul(e.fine), base ? float(base.share ?? 1).oneMinus() : 1), meadow(L, wide), soil));
    });
    const dry = kind.b.oneMinus().mul(wet.oneMinus()).mul(k.y).toVar(), gleam = shine(P, N, light.r, raw).toVar();   // (the shine is the dry, bare rock's. A photograph that stands for the place as it was seen holds the shine towards its own eye: that is taken off, without the grain, for its points are coarser; and where it is so dark that this would be more than half of its light, in joints, all of the shine is held back in proportion)
    for (const q of SEEN) { const v = viewed(q, P, glancing, o, mix(N.y, even, U.glance), N, laid).toVar(); if (q === SEEN[0]) { v.a.mulAssign(theirs); for (const [x, z, r] of Q.blind ?? []) v.a.mulAssign(smoothstep(r * 0.7, r, length(P.xz.sub(vec2(x, z))))); } if (base?.unseen) v.a.mulAssign(base.unseen); v.a.mulAssign(L.photos); out.assign(mix(out, v.rgb.mul(raw.sub(1).mul(0.85).add(1)).div(max(whole, vec3(1e-4))), v.a)); mirror.mulAssign(v.a.oneMinus()); const own = shine(P, N, light.r, 1, vec3(...q.eye)).toVar(); gleam.assign(mix(gleam, gleam.sub(own).mul(min(v.rgb.mul(0.5).div(max(own, vec3(1e-5))), vec3(1))), v.a)); }   // (the photograph's points are 1 to 1.5 cm wide there: from some 3 cm up its contrast on the screen is that of the front photographs, what is finer comes from the grain, which ends by itself farther off)
    return { colour: out, light, normal: N, rough: float(0.85), mirror, wet, shine: gleam.mul(dry).mul(bright(out.div(max(raw, 0.25)))) };   // (out by now holds the joints, painted, photographed or made: with the grain taken out again it says how dark the place is)
  };

  // (beside a patch's edge and at a rim the ground may fall away more steeply than its corners' bearing says: there the triangle's own counts)
  const material = new THREE.MeshBasicNodeMaterial(); material.colorNode = Fn(() => {
    const N = normalize(normalWorld).toVar(), across = positionWorld.sub(cameraPosition).length().mul(U.pixel).toVar(), f = cross(dFdx(positionWorld), dFdy(positionWorld)).toVar(), face = select(length(f).greaterThan(1e-10), f.div(max(length(f), 1e-10)), N).toVar(), up = min(N.y, abs(face.y).add(0.06)).toVar(), r = surface(positionWorld, N, across, null, up, face); return r.colour.mul(L.on(r.light, r.normal)).add(r.shine).mul(crystals(positionWorld, face, U.close.y, U.close.z)).mul(r.mirror.a.oneMinus()).add(r.mirror.rgb);
  })();
  const group = new THREE.Group(), whole = meta.mesh.step * 65535; group.name = 'granite';
  // (where the land beyond brings better ground, place.laser, and later the rim, cut(rings), the triangles whose three corners lie in it are left out. A ring: corners, east and north)
  const within = (ring, e, n) => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > n !== d > n && e < (c - a) * (n - b) / (d - b) + a) odd = !odd; } return odd; };
  const left = (ring, t, p, I) => {
    const s = meta.mesh.step, n = t.vertices, hit = new Uint8Array(n); let any = 0; for (let i = 0; i < n; i++) any += hit[i] = within(ring, (t.base[0] + p[4 * i]) * s, -(t.base[2] + p[4 * i + 2]) * s) ? 1 : 0; if (!any) return I;
    let k = 0; for (let i = 0; i < I.length; i += 3) if (!(hit[I[i]] && hit[I[i + 1]] && hit[I[i + 2]])) { I[k++] = I[i]; I[k++] = I[i + 1]; I[k++] = I[i + 2]; } return I.slice(0, k);
  }, stands = [], cut = rings => {
    for (const { t, m } of stands) for (const ring of rings) {
      const { min: a, max: b } = t; if (ring.every(p => p[0] < a[0]) || ring.every(p => p[0] > b[0]) || ring.every(p => -p[1] < a[2]) || ring.every(p => -p[1] > b[2])) continue;
      const was = m.geometry.index, I = left(ring, t, m.geometry.attributes.position.array, was.array.slice()); if (I.length === was.count) continue; if (I.length) m.geometry.setIndex(new THREE.BufferAttribute(I, 1)); else m.removeFromParent();
    }
  };
  for (const t of meta.mesh.tiles) {
    const g = new THREE.BufferGeometry(), wide = t.vertices > 65535, get = (Kind, k, n, bytes, mode) => { const a = new Kind(n); MeshoptDecoder.decodeGltfBuffer(new Uint8Array(a.buffer), n * a.BYTES_PER_ELEMENT / bytes, bytes, bin.subarray(t.at[k][0], t.at[k][0] + t.at[k][1]), mode); return a; };
    g.setAttribute('position', new THREE.BufferAttribute(get(Uint16Array, 0, t.vertices * 4, 8, 'ATTRIBUTES'), 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(get(Int8Array, 1, t.vertices * 4, 4, 'ATTRIBUTES'), 4, true)); g.setIndex(new THREE.BufferAttribute([ctx.place.laser?.shape, ctx.place.laser?.also].reduce((I, ring) => (ring ? left(ring, t, g.attributes.position.array, I) : I), get(wide ? Uint32Array : Uint16Array, 2, t.indices, wide ? 4 : 2, 'TRIANGLES')), 1));
    if (!g.index.count) continue;
    const m = new THREE.Mesh(g, material); m.position.set(...t.base.map(x => x * meta.mesh.step)); m.scale.setScalar(whole); m.updateMatrix(); m.matrixAutoUpdate = false; m.renderOrder = -8;
    g.boundingBox = new THREE.Box3(new THREE.Vector3(...t.min), new THREE.Vector3(...t.max)).translate(m.position.clone().negate()); g.boundingBox.min.divideScalar(whole); g.boundingBox.max.divideScalar(whole); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); group.add(m); stands.push({ t, m });
  }
  scene.add(group);
  const view = new THREE.Vector2(); ctx.app.onFrame(() => { renderer.getDrawingBufferSize(view); U.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / view.y; });
  let coming = null, all = null, away = null; const asked = new Set(), there = new Set(), put = async (k, t, to) => { const was = T[k].value; if (!to) there.add(k); await soft.place(t); T[k].value = t; S[k] && soft.go(S[k], to); was.dispose(); await new Promise(r => setTimeout(r, 30)); };
  const full = (list, urgent) => { const l = list.filter(k => M[k] && !asked.has(k)); for (const k of l) asked.add(k); return inTurn(l, k => picture(k, false), (t, k) => put(k, t), { urgent }); };   // (each once, whoever asks first)
  return {
    group, meta, material, surface, U,
    /** Better ground stands inside these rings: the granite's own triangles there are left out from now on. */
    cut,
    /** How wet the sea keeps a place, 0 to 1. g: the grain there, open: what a crack leaves of the sky (1: no crack). */
    wet: (P, N, g = 1, open = 1) => { const across = P.sub(cameraPosition).length().mul(U.pixel), [a, b] = outline(P, N, across); return wetAt(T.kind.sample(flat(P).sub(from).div(size)).grad(flat(a).div(size), flat(b).div(size)).a, P, g, open); },
    /** How much of a place, seen from above, is soil and dry grass, 0 to 1 (a node; P: a place in the world; any stage of a program can ask). */
    grass: P => T.kind.sample(flat(P).sub(from).div(size)).level(0).b,
    /** For turf that stands on the land (vertices only): the colour of the ground there, evened out over some 20 cm (a photograph's where one is laid), and its light: how much of the sun is seen, how much of the sky. */
    turf: P => {
      const at = flat(P).sub(from).div(size).toVar(), R = M.rear, l = T.light.sample(at).level(0), read = (k, uv, step) => T[k].sample(uv).level(max(log2(float(0.2 / step).mul(float(textureSize(T[k], int(0)).x).div(M[k].size[0]))), 0)), uv = R ? flat(P).sub(vec2(...R.from)).div(vec2(...R.size).mul(R.step)).toVar() : null, own = R ? read('rear', uv, R.step).toVar() : vec4(0), on = R ? min(min(uv.x, uv.y), min(uv.x.oneMinus(), uv.y.oneMinus())).greaterThan(0.002).select(own.a, 0) : float(0);
      return { colour: mix(read('colour', at, M.colour.step).rgb.mul(M.colour.scale), own.rgb.mul(R?.scale ?? 1), smoothstep(0.5, 1, on)).toVar(), light: vec2(l.a, l.g).toVar() };
    },
    /** Dry rock of this colour in this light, wetted by `wet` (0 to 1): the light that comes from it, the sky in its film included. */
    wetten: (colour, light, N, P, wet, g = 1, open = 1) => { const m = film(N, P, wet, g, open).mul(light.g).toVar(); return soak(colour, wet).mul(L.on(light, N)).mul(m.a.oneMinus()).add(m.rgb); },
    grain: (P, N, across) => grainOver(P, N, across, outline(P, N, across)),
    /** The finest grain at a place, a factor for each colour; 1 beyond some 2 m. */
    crystals,
    /** Two numbers that change from crystal to crystal, about -2 to 2, only where the crystals' picture is. */
    flecks: M.crystals ? flecks : null,
    /** Dry granite's shine towards the sun, light to be added after the colour. sun: the sun's share of the light there, the slope counted in; g: the grain, mean 1. */
    shine, bright,
    /** For the rock's patches: what stands where no photograph shows it, over the patch's own fill. */
    under: (P, N, across, base = null) => surface(P, N, across, base),
    /** For whoever walks off at once, to be asked for first of all: the whole map of the cracks, and the ground behind and beyond twice as fine as at the first moment. */
    ahead: () => (lean > 1 ? Promise.resolve() : all ??= Promise.all([map(C).then(A => mapped(A, C)), M.rear?.mid && ktx.loadAsync(dir + M.rear.mid.file + stamp).then(t => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return there.has('rear') ? t.dispose() : put('rear', t, M.rear.size[0] / M.rear.mid.size[0]); })])),
    /** Somebody has walked off: the ground behind and beyond now, before everything else that is still to come. */
    off: () => (away ??= full(['rear'], true)),
    more() {
      return coming ??= (async () => {
        await full(['near', 'colour', 'light', 'view', ...(lean > 1 ? ['kind'] : ['grain', 'kind', 'pieces'])]); if (lean > 1) { await full(['rear']); return away; }   // (the leanest: no full grain, no cracks, no crystals)
        await this.ahead();
        if (M.crystals && ctx.app.params.get('crystals') !== '0') { await put('crystals', await picture('crystals', false)); U.crystals.value.x = 1; }   // (?crystals=0: without them)
        await full(['rear']); await away;   // (the ground behind and beyond, a seventh of all that is sent)
      })();
    },
    /** 1: all there is; less: the grain ends nearer by. */
    setQuality(q) { U.fine.value = 0.05 * Math.max(0.1, q); },
  };
}
