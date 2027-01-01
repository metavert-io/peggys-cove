// The land beyond the made granite (tools/beyond): the same surveys, coarser and coarser with the distance, so that the ground goes on where that ends: rock, heath, the car park and the roads without cars, the village's ground.
// It lies a hand's breadth under the granite where both are. Its colour and the sun on it come from two pictures (a fine one round the granite, a wide one), grain and steep rock are the granite's own.
// With it come the buildings' foundations (feet): where a wall ended over the ground it is carried down into it.
//   await createBeyond(ctx) -> { group } (null without its data or the granite); the group is the caller's to put into the scene
import * as THREE from 'three/webgpu';
import { Fn, If, vec2, vec3, vec4, float, attribute, texture, mix, min, max, abs, cross, dFdx, dFdy, dot, log, step, smoothstep, exp, length, normalize, normalWorld, positionWorld, cameraPosition } from 'three/tsl';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const LUM = vec3(0.2126, 0.7152, 0.0722), ROCK = vec3(1.14, 1, 1.14 / 1.27).div(1.0223), BROAD = 3, WET = 1.85 / 3;   // (WET: up to 1.85 m the sea keeps the rock wet, the middle of the granite's own map, which ends at its rim, in its unit of 3 m. ROCK: its hue, of lightness 1. BROAD: how wide the survey's lightness is read there, m, chosen)
const HAZE = 9000, FINE = 7;   // (chosen: after how many metres the air has taken 63 % of what one sees; how many metres wide the two pictures' border is)

export async function createBeyond(ctx) {
  const land = ctx.granite, dir = `${ctx.data}/beyond/`, meta = land && await fetch(dir + 'beyond.json').then(r => (r.ok ? r.json() : null)).catch(() => null); if (!meta) return null;
  const stamp = `?${encodeURIComponent(meta.made)}`, picture = m => ctx.ktx.loadAsync(dir + m.file + stamp).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; });
  const [bin, near, wide, view] = await Promise.all([fetch(dir + meta.file + stamp).then(r => r.arrayBuffer()).then(async b => { await MeshoptDecoder.ready; return new Uint8Array(b); }), picture(meta.maps.near), picture(meta.maps.wide), meta.view ? picture(meta.view) : null]);
  const get = (Kind, k, n, bytes, mode) => { const a = new Kind(n); MeshoptDecoder.decodeGltfBuffer(new Uint8Array(a.buffer), n * a.BYTES_PER_ELEMENT / bytes, bytes, bin.subarray(meta.at[k][0], meta.at[k][0] + meta.at[k][1]), mode); return a; };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(get(Int16Array, 0, meta.vertices * 4, 8, 'ATTRIBUTES'), 4, true)); const bearing = get(Int8Array, 1, meta.vertices * 4, 4, 'ATTRIBUTES'); g.setAttribute('normal', new THREE.BufferAttribute(bearing, 4, true)); g.setAttribute('form', new THREE.BufferAttribute(bearing, 4, true)); g.setIndex(new THREE.BufferAttribute(get(Uint32Array, 2, meta.indices, 4, 'TRIANGLES'), 1));
  const L = ctx.light, at = (m, t, P, a, b) => { const n = vec2(m.size[0] * m.step, m.size[1] * m.step), flat = v => vec2(v.x, v.z), uv = vec2(P.x.sub(m.from[0]), P.z.add(m.from[1] + m.size[1] * m.step)).div(n).toVar(); return { uv, read: () => texture(t).sample(uv).grad(flat(a).div(n), flat(b).div(n)) }; };
  // The view (tools/beyond/view.py): photograph 3187 looks from the lighthouse over this ground. What it shows takes its light straight from there; what lay behind something else is told by the distance kept beside the colours (a). Ground that one sees much more steeply
  // than the photograph did, or so near that one of its points is drawn out over several of the screen's (drawn), is left to the maps. -> rgb: light, a: how much it counts
  const Q = meta.view, seen = (P, N, a, b, across) => {
    const flat = v => vec2(v.x, v.z), q = P.sub(vec3(...Q.eye)).toVar(), right = vec2(...Q.right), ahead = vec2(...Q.ahead), t = dot(flat(q), ahead).toVar(), at = vec2(dot(flat(q), right), q.y.negate()).div(max(t, 1)).toVar(), size = vec2(...Q.size), uv = at.mul(Q.focal).add(vec2(...Q.mid)).div(size).toVar(), off = abs(uv.sub(0.5)).toVar(), v = vec4(0).toVar();
    If(max(off.x, off.y).lessThan(0.498).and(t.greaterThan(Q.range[0])), () => {
      const g = w => vec2(dot(flat(w), right), w.y.negate()).sub(at.mul(dot(flat(w), ahead))).mul(float(Q.focal).div(t)).div(size).mul(0.75), eye = cameraPosition.sub(P).toVar(), slant = max(abs(dot(N, q)).div(length(q)), 0.02).toVar(), steep = abs(dot(N, eye)).div(length(eye)).toVar(), glance = steep.div(slant), drawn = t.div(slant.mul(Q.focal)).mul(max(steep, slant)).div(across), long = Math.log(Q.range[1] / Q.range[0]), s = texture(view).sample(uv).grad(g(a), g(b)).toVar();
      const apart = abs(log(t.div(Q.range[0])).sub(s.a.sub(1 / 255).mul(255 / 254 * long)));
      v.assign(vec4(s.rgb.mul(Q.scale), smoothstep(0.045, 0.09, apart).oneMinus().mul(step(0.004, s.a)).mul(smoothstep(1.8, 3.5, glance).oneMinus()).mul(smoothstep(0.9, 1.8, drawn).oneMinus())));
      If(v.a.greaterThan(0).and(across.lessThan(0.02)), () => { v.rgb.mulAssign(mix(vec3(1), land.grain(P, N, across), smoothstep(0.008, 0.02, across).oneMinus().mul(0.85))); });
    });
    return v;
  };
  const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = Fn(() => {
    const P = positionWorld, off = length(P.sub(cameraPosition)).toVar(), across = off.mul(land.U.pixel).toVar(), a = dFdx(P).toVar(), b = dFdy(P).toVar(), N = normalize(normalWorld).toVar(), f = cross(a, b).toVar(), face = mix(N, f.div(max(length(f), 1e-10)), smoothstep(1e-10, 2e-10, length(f))).toVar();
    const one = at(meta.maps.near, near, P, a, b), all = at(meta.maps.wide, wide, P, a, b), e = abs(one.uv.sub(0.5)).toVar(), k = smoothstep(0, FINE / (meta.maps.near.size[0] * meta.maps.near.step), float(0.5).sub(max(e.x, e.y))).toVar(), c = mix(all.read(), one.read(), k).toVar();
    // (kind: the granite's own map ends at its rim. Here soil and dry grass are what is that much browner than rock, by the colours build.py has for the two)
    const e2 = max(abs(P.x.sub(20)).sub(80), abs(P.z.add(33)).sub(85)), cracks = smoothstep(-6, -1, e2).oneMinus().toVar();   // (the granite's cracks as far as their map goes)
    // Rock that the waves and their spray reach, up to some 5 m, is bare: the survey has it brown there like soil. And of rock within walking distance only the lightness is the survey's, some metres wide; its patches of pink, olive and green are not there: the hue is the
    // photographs' (granite.js, hued: the middle of 1127 places of sunlit rock), and what is finer the photographed examples of bare rock have
    const soil = smoothstep(0.56, 0.72, c.b.div(max(c.r, 1e-3))).oneMinus().mul(mix(1, smoothstep(4.5, 6.5, P.y), cracks)).toVar(), rocky = soil.oneMinus().mul(cracks).toVar(), same = attribute('form', 'vec4').w.oneMinus().toVar();   // (same: 0 where tools/beyond/round.py made the form anew: the photographs from afar saw another one)
    If(rocky.greaterThan(0.01), () => { const n = meta.maps.near.size[0] * meta.maps.near.step, broad = texture(near).sample(one.uv).grad(vec2(BROAD / n, 0), vec2(0, BROAD / n)).rgb; c.rgb.assign(mix(c.rgb, ROCK.mul(dot(mix(c.rgb, broad, 0.75), LUM)), rocky)); });
    const light = vec3(c.a, N.y.mul(0.5).add(0.5).mul(0.95), N.y.mul(-0.25).add(0.29)).toVar(), r = land.surface(P, N, across, { colour: c.rgb, light, cracks, share: 1, bare: rocky, crystals: false, unseen: same, kind: vec4(0.3, 0, soil, rocky.mul(WET)) }, min(N.y, abs(face.y).add(0.06)), face);
    const lit = r.colour.mul(L.on(r.light, N)).add(r.shine).mul(r.mirror.a.oneMinus()).add(r.mirror.rgb).toVar();
    // the air between: towards the sky's colour at the horizon
    const way = P.sub(cameraPosition).div(max(off, 1e-3)).toVar(), air = min(ctx.sky.blurred(normalize(vec3(way.x, 0.02, way.z)), float(3)), vec3(1)); const out = mix(lit, air, exp(off.div(-HAZE)).oneMinus()).toVar();
    if (Q) { const v = seen(P, N, a, b, across).toVar(); out.assign(mix(out, v.rgb, v.a.mul(same).mul(L.photos))); } return out;   // (the photograph holds its own air)
  })();
  const mesh = new THREE.Mesh(g, m), s = meta.unit * 32767; mesh.scale.setScalar(s); mesh.updateMatrix(); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.renderOrder = -7; const group = new THREE.Group(); group.name = 'beyond'; group.add(mesh);
  if (meta.feet) {
    const { file, vertices: n, indices, at } = meta.feet, buf = await fetch(dir + file + stamp).then(r => r.arrayBuffer()), g = new THREE.BufferGeometry(), set = (name, Kind, k, norm) => g.setAttribute(name, new THREE.BufferAttribute(new Kind(buf, at[name === 'tone' ? 'colour' : name], n * k), k, norm));
    set('position', Float32Array, 3, false); set('normal', Int8Array, 4, true); set('tone', Uint8Array, 4, true); set('light', Uint8Array, 4, true); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, at.index, indices), 1));
    // (rough concrete: a grain of its own; alpha .9 marks buildings, as in place/building.js)
    const p = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: true, blending: THREE.NoBlending, side: THREE.DoubleSide }), l = attribute('light', 'vec4'), P = positionWorld; p.opacityNode = float(0.9);
    p.colorNode = Fn(() => attribute('tone', 'vec4').rgb.pow(2.2).mul(land.grain(P, normalize(normalWorld), length(P.sub(cameraPosition)).mul(land.U.pixel)).sub(1).mul(0.45).add(1)).mul(L.on(l, normalize(normalWorld))))();
    const feet = new THREE.Mesh(g, p); feet.renderOrder = -6; group.add(feet);
  }
  return { group, meta };
}
