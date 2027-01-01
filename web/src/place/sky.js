// The sky of that morning, measured: one map all round and up to the zenith, made from the photographs (tools/sky/), in the page's own linear units, so that the tone curve gives the photographs back.
// A smooth part (half-degree cells, a cubic B-spline of its logarithm) and the thin cirrus over it (8 bits a channel), put together once on the card: as fine as the photographs for whoever looks at the sky itself (10 bits a channel,
// spaced as a logarithm: steps of .7 % of the light at the most where the sky is, a third of a screen's own), and half as fine with smaller copies, half floats, for everything that mirrors it. (Together 14 MB on the card; one half-float picture with copies took 22.)
//   const sky = await createSky(ctx)  -> { mesh, radiance(dir) -> vec3 node, blurred(dir, level) -> vec3 node, mirrored(dir) -> vec3 node, uvOf(dir) }
//   mirrored: the sky above the horizon, a point about a tenth of a degree wide, for water that looks at it many times in every picture point (a stereographic map: one division, no angles)
// What is seen as sky and what lights and is mirrored are two things: round the sun the map is pressed together towards white, for the water's sake. sky.show(at once) fetches the seen sky's ratio to it (meta.shown, tools/sky/shown.py: 60 KB,
// one degree a cell, a cubic B-spline of the logarithm) and makes the finest picture anew with it, within SHOW seconds, so that nothing jumps; the pictures for mirrors stay. over(dir): that ratio's logarithm, as far as it is in, for the
// eyes' meter (exposure.js), which goes on with the sky as it was; app.U.sky moves with it. ?shown=0 without it.
// The rows' height goes as the square of the picture's v, finer near the horizon: height = low + span v^2 (degrees).
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, texture, uv, exp, floor, fract, asin, atan, sqrt, clamp, max, min, mix, uniform, normalize, smoothstep, positionWorld, cameraPosition } from 'three/tsl';
import { loadPicture } from '../shell/picture.js';

const SHOW = 2;
export async function createSky(ctx) {
  const { renderer, scene, onFrame, camera } = ctx.app, dir = `${ctx.data}/sky/`, meta = await fetch(dir + 'sky.json').then(r => { if (!r.ok) throw new Error('the sky is missing'); return r.json(); });
  const [base, detail] = await Promise.all([fetch(dir + meta.base.file).then(r => r.arrayBuffer()), loadPicture(dir + (meta.detail.light ?? meta.detail.file))]);
  const [bw, bh] = meta.base.size, B = new THREE.DataTexture(new Uint16Array(base), bw, bh, THREE.RGBAFormat, THREE.HalfFloatType); B.wrapS = THREE.RepeatWrapping; B.minFilter = B.magFilter = THREE.NearestFilter; B.needsUpdate = true;
  detail.colorSpace = THREE.NoColorSpace; detail.generateMipmaps = false; detail.minFilter = detail.magFilter = THREE.LinearFilter; detail.wrapS = THREE.RepeatWrapping;
  const { low, span, range } = meta.detail, OF = 32, TOP = Math.log2(1 + OF * meta.sun.glow.most), coded = c => c.mul(OF).add(1).log2().div(TOP), read = c => c.mul(TOP).exp2().sub(1).div(OF);
  const target = (part, rest) => { const t = new THREE.RenderTarget(meta.detail.size[0] / part, meta.detail.size[1] / part, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, ...rest }); return t; };
  const fine = target(ctx.lean > 1 ? 2 : 1, { generateMipmaps: false, minFilter: THREE.LinearFilter }), map = target(ctx.lean > 1 ? 4 : 2, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), code = uniform(1); fine.texture.internalFormat = 'rgb10a2unorm';
  const quad = new THREE.QuadMesh(new THREE.NodeMaterial()), Q = ctx.app.params.get('shown') === '0' ? null : meta.shown, much = ctx.app.U.sky, cells = Q && new THREE.DataTexture(new Uint8Array(Q.size[0] * Q.size[1] * 4), ...Q.size, THREE.RGBAFormat); if (Q) { cells.minFilter = cells.magFilter = THREE.LinearFilter; cells.needsUpdate = true; }
  const w = t => [t.oneMinus().pow(3).div(6), t.mul(t).mul(t.mul(3).sub(6)).add(4).div(6), t.mul(t.mul(t.mul(-3).add(3)).add(3)).add(1).div(6), t.pow(3).div(6)];
  quad.material.fragmentNode = Fn(() => {
    // (uv().y runs from the zenith down, as the detail picture's rows do)
    const p = uv(), v = p.y.oneMinus(), height = v.mul(v).mul(span).add(low), g = vec2(p.x.mul(360).sub(meta.base.bearing0), height.sub(meta.base.height0)).div(meta.base.step).toVar(), i = floor(g).toVar(), f = g.sub(i).toVar();
    const wx = w(f.x), wy = w(f.y), s = vec3(0).toVar();
    for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const c = vec2(fract(i.x.add(a - 1 + 0.5).div(bw)), clamp(i.y.add(b - 1 + 0.5).div(bh), 0.5 / bh, 1 - 0.5 / bh)); s.addAssign(texture(B, c).level(0).rgb.mul(wx[a].mul(wy[b]))); }
    const bearing = p.x.mul(360), clouds = Q ? smoothstep(70, 95, bearing).mul(smoothstep(225, 245, bearing).oneMinus()).mul(smoothstep(35, 50, height).oneMinus()).mul(much).mul(code).mul(Q.streaks - 1).add(1) : 1;   // (the photographed clouds towards the sun: tools/sky/shown.py, STREAKS)
    const L = exp(s.add(texture(detail, vec2(p.x, detail.flipY ? v : p.y)).level(0).rgb.mul(2).sub(1).mul(range).mul(clouds))).toVar();
    // the sun and the glow round it: a power of the angle from it, fitted where the phone had not burnt it out (tools/sky/fine.py), carried on to the sun's own rim
    const el = height.mul(Math.PI / 180), az = p.x.mul(2 * Math.PI), { seen, glow } = meta.sun, sb = seen[0] * Math.PI / 180, se = seen[1] * Math.PI / 180, d = vec3(az.sin().mul(el.cos()), el.sin(), az.cos().mul(el.cos()).negate()), off = d.sub(vec3(Math.sin(sb) * Math.cos(se), Math.sin(se), -Math.cos(sb) * Math.cos(se))).length().mul(180 / Math.PI);
    const all = min(L.mul(vec3(...glow.a).mul(max(off, glow.disc).div(glow.at).pow(-glow.p)).add(1)), glow.most).toVar();
    if (Q) { const q = vec2(p.x.mul(360).sub(Q.bearing0), height.sub(Q.height0)).div(Q.step).toVar(), j = floor(q).toVar(), r = q.sub(j).toVar(), rx = w(r.x), ry = w(r.y), o = vec3(0).toVar();
      for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) o.addAssign(texture(cells, vec2(j.x.add(a - 1 + 0.5).div(Q.size[0]), j.y.add(b - 1 + 0.5).div(Q.size[1]))).level(0).rgb.mul(rx[a].mul(ry[b])));
      all.mulAssign(exp(o.mul(Q.most - Q.least).add(Q.least).mul(much).mul(code))); }
    return vec4(mix(all, coded(all), code), 1);
  })();
  const was = renderer.getRenderTarget(), made = quad.material; renderer.setRenderTarget(fine); quad.render(renderer); code.value = 0; renderer.setRenderTarget(map); quad.render(renderer); renderer.setRenderTarget(was); const done = () => { B.dispose(); detail.dispose(); made.dispose(); }; if (!Q) done();
  const uvOf = d => { const h = asin(clamp(d.y, -1, 1)).mul(180 / Math.PI), a = atan(d.x, d.z.negate()).div(2 * Math.PI); return vec2(fract(a), sqrt(clamp(h.sub(low).div(span), 0, 1)).oneMinus()); };
  const radiance = d => read(texture(fine.texture, uvOf(d)).level(0).rgb), blurred = (d, level) => texture(map.texture, uvOf(d)).level(level.sub(1).max(0)).rgb;   // (level: which of the smaller copies, 1: half as fine as the sky itself)
  const DOME = ctx.lean ? 512 : 1024, dome = new THREE.RenderTarget(DOME, DOME, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); quad.material = new THREE.NodeMaterial();
  const domed = q => { const p = q.mul(2).sub(1).toVar(), r2 = p.dot(p).toVar(); return vec4(blurred(normalize(vec3(p.x.mul(2), max(r2.oneMinus(), 0.002), p.y.mul(2))), float(1)), 1); }; quad.material.fragmentNode = Fn(() => domed(uv()))();
  renderer.setRenderTarget(dome); quad.render(renderer); renderer.setRenderTarget(was); quad.material.dispose(); const mirrored = d => texture(dome.texture, d.xz.div(max(d.y, 0).add(1)).mul(0.5).add(0.5)).level(0).rgb;
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }); m.colorNode = Fn(() => radiance(normalize(positionWorld.sub(cameraPosition))))();
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(30000, 48, 32), m); mesh.frustumCulled = false; mesh.renderOrder = 20; scene.add(mesh); onFrame(() => mesh.position.copy(camera.position));
  const over = d => { if (!Q) return vec3(0); const h = asin(clamp(d.y, -1, 1)).mul(180 / Math.PI), a = fract(atan(d.x, d.z.negate()).div(2 * Math.PI)).mul(360); return texture(cells, vec2(a.sub(Q.bearing0), h.sub(Q.height0)).div(Q.step).add(0.5).div(vec2(...Q.size))).level(0).rgb.mul(Q.most - Q.least).add(Q.least).mul(much); };
  let in_ = much.value; const again = x => { in_ = x; const was = renderer.getRenderTarget(), mrt = renderer.getMRT(), last = quad.material; much.value = x; code.value = 1; quad.material = made; renderer.setMRT(null); renderer.setRenderTarget(fine); quad.render(renderer); renderer.setRenderTarget(was); renderer.setMRT(mrt); quad.material = last; };
  async function show(atOnce = false) {
    if (!Q) return; const raw = await fetch(dir + Q.file).then(r => { if (!r.ok) throw new Error('the sky as seen is missing'); return r.arrayBuffer(); }), from = new Uint8Array(raw), to = cells.image.data; for (let i = 0, j = 0; i < from.length; i += 3, j += 4) { to[j] = from[i]; to[j + 1] = from[i + 1]; to[j + 2] = from[i + 2]; to[j + 3] = 255; } cells.needsUpdate = true;
    if (atOnce) { again(1); done(); return; }
    let t = 0; await new Promise(ok => { onFrame(dt => { if (t >= 1) return; t = Math.min(1, t + Math.min(dt, 0.1) / SHOW); again(t * t * (3 - 2 * t)); if (t === 1) ok(); }); }); done();
  }
  // (for the clouds, place/clouds.js: the two pictures that are mirrored, which way each point of them looks, what the dome holds, how far the seen sky is in)
  const dirOf = p => { const v = p.y.oneMinus(), el = v.mul(v).mul(span).add(low).mul(Math.PI / 180), az = p.x.mul(2 * Math.PI); return vec3(az.sin().mul(el.cos()), el.sin(), az.cos().mul(el.cos()).negate()); };
  return { mesh, meta, radiance, blurred, mirrored, uvOf, over, show, map, dome, dirOf, domed, shown: () => in_ };
}
