// The rim: the shores west, south and east, which only the laser survey has seen. Their rock is made as rich as the photographed one (tools/rim): one body with the survey's own bent surface, split by long joints, edges worn; south-east of the light the joints and the loose blocks are the real ones, from photographs.
// Each piece stands in the granite's place (land.cut): a rough shape with a small picture first; the fine shape and the full picture come when one comes near (shell/near.js). Its picture holds colour and sun down to 2 cm; what is finer is one sheet of 1 mm, the same as on the photographed rock beside it (grit). Crystals and the wet by the sea are the granite's own.
//   const rim = await createRim(ctx) -> { group, meta, tufts, fine(piece or stone), cut(), ahead() } or null where there is no such data; ctx.granite must be there. Not in the scene yet: whoever puts it there calls cut(), which takes the granite's own ground away there, and, once the page is live, ahead(), which minds the near
import * as THREE from 'three/webgpu';
import { Fn, If, float, vec2, vec3, vec4, attribute, dot, texture, normalize, normalWorld, positionWorld, cameraPosition, cross, dFdx, dFdy, length, abs, max, min, mix, select, smoothstep } from 'three/tsl';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { held } from '../shell/sharpen.js';
import { bunches, createTufts } from './tufts.js';

const FORM = 38, PICTURE = 30;   // (m: from how far the fine shape comes, where the two differ by a point of the picture, and the full picture)
export async function createRim(ctx, { grass = true } = {}) {
  const land = ctx.granite, dir = `${ctx.data}/rim/`, M = land && await fetch(dir + 'rim.json').then(r => (r.ok && /json/.test(r.headers.get('content-type') ?? '') ? r.json() : null)).catch(() => null); if (!M) return null;
  const stamp = `?${encodeURIComponent(M.made)}`, L = ctx.light, bytes = f => fetch(dir + f + stamp).then(r => r.arrayBuffer()).then(b => new Uint8Array(b)), picture = f => ctx.ktx.loadAsync(dir + f + stamp).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }), whole = M.step * 65535;
  const mesh = (P, S, bin, material) => {
    const get = (Kind, k, n, size, mode) => { const a = new Kind(n); MeshoptDecoder.decodeGltfBuffer(new Uint8Array(a.buffer), n * a.BYTES_PER_ELEMENT / size, size, bin.subarray(S.at[k][0], S.at[k][0] + S.at[k][1]), mode); return a; }, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(get(Uint16Array, 0, S.vertices * 4, 8, 'ATTRIBUTES'), 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(get(Int8Array, 1, S.vertices * 4, 4, 'ATTRIBUTES'), 4, true)); g.setAttribute('given', new THREE.BufferAttribute(get(Uint8Array, 3, S.vertices * 4, 4, 'ATTRIBUTES'), 4, true)); g.setIndex(new THREE.BufferAttribute(get(Uint32Array, 2, S.indices, 4, 'TRIANGLES'), 1));
    const m = new THREE.Mesh(g, material); m.position.set(...P.base); m.scale.setScalar(whole); m.updateMatrix(); m.matrixAutoUpdate = false; m.renderOrder = -8.5; m.name = P.name; g.boundingBox = new THREE.Box3(new THREE.Vector3(...P.min), new THREE.Vector3(...P.max)).translate(m.position.clone().negate()); g.boundingBox.min.divideScalar(whole); g.boundingBox.max.divideScalar(whole); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); return m;
  };
  // The grit: granite from straight above in the sun, the sun along the sheet's +x (tools/rim/skin.py). Laid on the three planes, each turned so that the page's sun lies there too; rgb the stone's colour, the fourth part what the small knobs make of the sun: more where it only grazes, nothing in shade.
  // -> vec4(colour, sun), factors, 1 where a point of the screen covers more than the sheet shows. Ground seen flatly keeps it as far as its points are wide on the whole, not at their longest. large: how many times larger it lies there
  const S = ctx.place.sun.dir, G = M.grit, turned = (a, b) => { const r = Math.hypot(a, b); return p => vec2(p.x.mul(a / r).add(p.y.mul(b / r)), p.y.mul(a / r).sub(p.x.mul(b / r))); }, xz = turned(S[0], S[2]), zy = turned(S[2], S[1]), xy = turned(S[0], S[1]);
  const sheet = await picture(G.file); sheet.wrapS = sheet.wrapT = THREE.RepeatWrapping; const map = texture(sheet);
  const grit = (P, N, face, a, b, large = 1) => {
    const step = G.step * large, cell = G.size * step, lx = length(a), ly = length(b), wide = max(lx.mul(ly).sqrt(), max(lx, ly).div(8)), seen = smoothstep(step * G.fade[0], step * G.fade[1], wide).oneMinus().toVar(), out = vec4(1).toVar();
    If(seen.greaterThan(0.01), () => {
      const w = max(abs(face).sub(0.35), 0).pow(3).toVar(); w.divAssign(w.x.add(w.y).add(w.z)); const lay = (to, p, a, b) => map.sample(to(p).div(cell)).grad(to(a).div(cell), to(b).div(cell)), g = lay(xz, P.xz, a.xz, b.xz).mul(w.y).add(lay(zy, P.zy, a.zy, b.zy).mul(w.x)).add(lay(xy, P.xy, a.xy, b.xy).mul(w.z)).toVar();
      const n = face.mul(select(dot(face, N).lessThan(0), float(-1), float(1))), h = dot(n, vec3(...S)).clamp(0.12, 1).toVar(), sun = g.a.mul(G.relief).sub(1).mul(h.mul(h).oneMinus().sqrt().div(h).div(2.68).clamp(0.35, 1.2)).add(1); out.assign(mix(vec4(1), vec4(g.rgb.mul(G.scale), sun), seen));
    });
    return out;
  };
  const bearings = P => { const a = dFdx(P).toVar(), b = dFdy(P).toVar(), N = normalize(normalWorld).toVar(), f = cross(a, b).toVar(); return { a, b, N, face: select(length(f).greaterThan(1e-10), f.div(max(length(f), 1e-10)), N).toVar() }; };
  const paint = (P, map) => { const T = P.map, wide = vec2(T.size[0] * T.step, T.size[1] * T.step), flat = v => vec2(v.x, v.z), sea = ctx.place.sea, m = new THREE.MeshBasicNodeMaterial(); m.colorNode = Fn(() => {
    const P = positionWorld, { a, b, N, face } = bearings(P), up = min(N.y, abs(face.y).add(0.06)).toVar();
    // (an upright face, given.x, has hardly a point of a picture seen from above: it takes the soft tone of the block it belongs to, a hand's breadth in from its edge; the grit is laid on from the side. How much sun and sky reach it was worked out there, given.y and .z)
    const h = flat(N).toVar(), side = vec2(h.y.negate(), h.x).div(max(length(h), 1e-3)).toVar(), t = smoothstep(0.55, 0.85, up).oneMinus().toVar(), soft = side.mul(max(length(flat(a)), max(up, 0.12).reciprocal().mul(T.step))), own = attribute('given', 'vec4').toVar(), face_ = own.x.toVar(), on = flat(P).sub(h.mul(face_.mul(0.1))), c = map.sample(vec2(on.x.sub(T.from[0]), on.y.add(T.from[1] + T.size[1] * T.step)).div(wide)).grad(mix(mix(flat(a), soft, t), vec2(0.25, 0), face_).div(wide), mix(flat(b), vec2(0, 0.25), face_).div(wide)).toVar();
    const g = grit(P, N, face, a, b).toVar(); If(face_.greaterThan(0.3), () => { const l = grit(P, N, face, a, b, 5); g.mulAssign(mix(vec4(1), vec4(l.rgb.pow(0.6), l.w.sub(1).mul(0.6).add(1)), face_)); });   // (and no picture's marks: the grit five times larger and weaker stands for them)
    const sun = mix(max(dot(N, land.U.dir), 0).mul(mix(smoothstep(0.01, 0.12, c.a), own.y, face_)), c.a, smoothstep(0.5, 0.75, up)).mul(g.w), light = vec3(sun, N.y.mul(0.5).add(0.5).mul(mix(1, own.z, face_)), N.y.mul(-0.25).add(0.29)).toVar(), colour = c.rgb.mul(M.scale).mul(g.rgb).toVar(), out = colour.mul(L.on(light, N)).toVar(), dry = float(1).toVar();
    If(P.y.lessThan(sea + 1.6), () => { const w = land.wet(P, N).mul(smoothstep(sea + 1.1, sea + 1.6, P.y).oneMinus()).toVar(); If(w.greaterThan(0.01), () => { out.assign(land.wetten(colour, light, N, P, w)); dry.assign(w.oneMinus()); }); });
    out.addAssign(land.shine(P, N, sun, dot(g.rgb, vec3(0.2126, 0.7152, 0.0722))).mul(dry).mul(land.bright(c.rgb.mul(M.scale))));
    return out.mul(land.crystals(P, face, land.U.close.y, land.U.close.z));
  })(); return m; };
  // the loose blocks: the grit at its own size, and five times larger and weaker for the marks of a finger's breadth; given: how much of the sun and of the sky reaches each corner, a pale vein, broken rock (browner)
  const wear = () => { const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = Fn(() => {
    const P = positionWorld, { a, b, N } = bearings(P), given = attribute('given', 'vec4').toVar(), g = grit(P, N, N, a, b).toVar(), l = grit(P.add(vec3(7.3, 0, 0)), N, N, a, b, 5).toVar(), colour = vec3(...M.stone).mul(g.rgb).mul(l.rgb.pow(0.6)).mul(given.z.mul(0.55).add(1)).mul(mix(vec3(1), vec3(1.10, 0.97, 0.80), given.w));
    return colour.mul(L.on(vec3(max(dot(N, land.U.dir), 0).mul(given.x).mul(g.w).mul(l.w.sub(1).mul(0.6).add(1)), given.y.mul(N.y.mul(0.5).add(0.5)), N.y.mul(-0.5).add(0.5).mul(0.5).add(given.y.oneMinus().mul(0.25))), N)).mul(land.crystals(P, N));
  })(); return m; };
  const stones = M.stones ?? [], [rough, small] = await Promise.all([bytes(M.file), Promise.all(M.pieces.map(P => picture(P.map.small))), MeshoptDecoder.ready]), group = new THREE.Group(), stone = stones.length && wear(); group.name = 'rim';
  const parts = [...M.pieces.map((P, i) => { const from = P.map.size[0] / small[i].image.width, u = ctx.soft.of(from), map = held(texture(small[i]), u, P.map.size); return { P, from, u, map, material: paint(P, map) }; }), ...stones.map(P => ({ P, material: stone }))]; for (const p of parts) group.add(p.coarse = mesh(p.P, p.P.rough, rough, p.material));
  const fine = async P => mesh(P, P.fine, await bytes(P.fine.file), parts.find(p => p.P === P).material);
  const tufts = grass && M.tufts ? createTufts(ctx, [...M.tufts, ...bunches(M.turf)]) : null; if (tufts) group.add(tufts.group);
  return { group, meta: M, tufts, fine, cut() { land.cut(M.pieces.map(P => P.shape)); }, ahead() { for (const { P, from, u, map, coarse } of parts) { const box = { min: P.min, max: P.max }; ctx.near.form({ box, coarse, within: FORM, load: () => fine(P) }); if (map) ctx.near.sharp({ box, map, u, coarse: from, within: PICTURE, load: () => picture(P.map.file) }); } } };
}
