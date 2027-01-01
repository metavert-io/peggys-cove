// The heap of loose stones below the slab east of the spot, each one a body of its own (tools/granite/stones): its outline from photograph 3187, its place from the laser survey, its skin one photographed stone's surface grown
// into a tile, its colour its own, and how much sun and sky each corner gets worked out beforehand. Under them lies a piece of ground of its own, in a hole of the land's (tools/granite/cut.mjs); at its rim it is the land itself.
//   const heap = await createStones(ctx) -> { group, meta } or null where there is no such data; ctx.granite must be there. Not in the scene yet.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, float, uniform, uniformArray, texture, attribute, abs, cos, sin, fract, int, mix, normalize, normalWorld, positionWorld, cameraPosition, cross, dFdx, dFdy, length, select, min } from 'three/tsl';
import { loadPicture } from '../shell/picture.js';

export async function createStones(ctx) {
  const dir = `${ctx.data}/stones/`, M = await fetch(dir + 'stones.json').then(r => (r.ok && /json/.test(r.headers.get('content-type') ?? '') ? r.json() : null)); if (!M || !ctx.granite) return null;
  const stamp = `?${encodeURIComponent(M.made)}`, land = ctx.granite, L = ctx.light, [raw, t] = await Promise.all([
    fetch(dir + M.file + stamp).then(r => new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), loadPicture(dir + M.skin.file + stamp)]);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const mesh = (m, material) => {
    const g = new THREE.BufferGeometry(), n = m.vertices, whole = M.step * 65535; g.setAttribute('position', new THREE.BufferAttribute(new Uint16Array(raw, m.at[0], n * 4), 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(raw, m.at[1], n * 4), 4, true)); g.setAttribute('given', new THREE.BufferAttribute(new Uint8Array(raw, m.at[2], n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(raw, m.at[3], m.indices), 1)); const o = new THREE.Mesh(g, material); o.position.set(...m.base.map(x => x * M.step)); o.scale.setScalar(whole); o.updateMatrix(); o.matrixAutoUpdate = false; o.renderOrder = -9;
    g.boundingBox = new THREE.Box3(new THREE.Vector3(...m.min), new THREE.Vector3(...m.max)).translate(o.position.clone().negate()); g.boundingBox.min.divideScalar(whole); g.boundingBox.max.divideScalar(whole); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); return o;
  };
  const given = attribute('given', 'vec4'), bounce = (N, sky) => N.y.mul(-0.5).add(0.5).clamp(0, 1).mul(0.5).add(sky.oneMinus().mul(0.25));

  // a stone: its skin laid on from the three sides, turned and shifted for each stone, the side it faces most counting nearly alone
  const colours = uniformArray(M.colours.map(c => new THREE.Vector4(...c)), 'vec4'), side = M.skin.size * M.skin.step, stone = new THREE.MeshBasicNodeMaterial(); stone.colorNode = Fn(() => {
    const N = normalize(normalWorld).toVar(), P = positionWorld, i = given.z.mul(255).round().toVar(), own = colours.element(int(i)).toVar(), a = i.mul(2.4).toVar(), c = cos(a).toVar(), s = sin(a).toVar(), w = abs(N).toVar(), got = vec3(0).toVar();
    w.assign(w.mul(w).mul(w)); w.mulAssign(w); w.divAssign(w.x.add(w.y).add(w.z)); const skin = texture(t), lay = (p, k) => skin.sample(vec2(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c))).div(side).add(fract(vec2(i.mul(0.37), i.mul(0.71)).add(k * 0.31)))).rgb;
    got.assign(lay(P.zy, 0).mul(w.x).add(lay(P.xz, 1).mul(w.y)).add(lay(P.xy, 2).mul(w.z)));
    const warm = got.b.sub(M.skin.warm[0]).div(M.skin.warm[1]).mul(own.w.oneMinus()).toVar(), colour = own.rgb.mul(mix(got.r, got.g, own.w).mul(M.skin.scale)).mul(vec3(warm.mul(0.5).add(1), 1, warm.mul(-0.5).add(1)));
    return colour.mul(L.on(vec3(given.x, given.y, bounce(N, given.y)), N)).add(land.shine(P, N, given.x, mix(got.r, got.g, own.w).mul(M.skin.scale))).mul(land.crystals(P, N, 2.5, mix(1.8, 1.2, own.w)));
  })();

  // the ground between them: bare soil with a little grit, the land's own at the rim
  const soil = uniform(new THREE.Vector3(...M.soil)), ground = new THREE.MeshBasicNodeMaterial(); ground.colorNode = Fn(() => {
    const N = normalize(normalWorld).toVar(), P = positionWorld, across = P.sub(cameraPosition).length().mul(land.U.pixel).toVar(), f = cross(dFdx(P), dFdy(P)).toVar(), face = select(length(f).greaterThan(1e-10), f.div(length(f).max(1e-10)), N).toVar(), up = min(N.y, abs(face.y).add(0.06)).toVar(), k = given.w.toVar();
    const r = land.surface(P, N, across, { colour: vec3(soil), light: vec3(given.x, given.y, bounce(N, given.y)), cracks: k.oneMinus(), share: k, unseen: k.oneMinus() }, up, face); return r.colour.mul(L.on(r.light, N)).add(r.shine).mul(land.crystals(P, N)).mul(r.mirror.a.oneMinus()).add(r.mirror.rgb);
  })();
  const group = new THREE.Group(); group.name = 'stones'; group.add(mesh(M.stones, stone), mesh(M.ground, ground)); return { group, meta: M };
}
