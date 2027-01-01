// Dry grass: tufts of single blades, for wherever a photograph shows one (the joints of the ledge below the light first; any other place may hand in its own list).
//   const grass = createTufts(ctx, list, { within = 32 }) -> { group, blades }     group: put it into the scene; the blades themselves are made when one comes near (shell/near.js) and grow in within half a second
//   list: [{ kind: 'long'|'short'|'sprout'|'stalk'|'turf'|'clump', at: [x, y, z] the ground there, slope: [height per m along x, along z], r: how wide it stands, m, h: how high, m, n: how many blades, lean: [x, z] where the wind has laid it, 0 to 1, sun, sky: how much of either reaches it }]
//   sow(list) -> the blades as numbers, the same ones each time, without a card (for the tools)
// One program, one draw for each list, no picture. A blade is five triangles, turned to the viewer; where it would be thinner than a point of the picture it is drawn as wide as one, and so many fewer of them: the tuft keeps its cover and nothing glitters. Hidden with ?hide=tufts.
// Measured on 3208 and 3206 (27 December): heights, which way they lie, the colours of sunlit tips and of the foot, a sprout's blade 3 to 6 cm long and 2 to 4 mm wide. Chosen: how many blades, how far they sway.
import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraPosition, cos, cross, dot, float, max, min, mix, normalize, positionGeometry, select, sin, smoothstep, uniform, varying, vec3 } from 'three/tsl';
import { meadow } from '../shared/morning.js';

// width of a blade, mm; how far it leans outwards at the tuft's rim; how unlike its neighbours' its way is; how unlike in height; how far it sways, as a share of its height; tips' colours, in turn
const KINDS = {
  long: { wide: 3.2, out: 0.35, wild: 0.27, tall: 0.55, sway: 0.05, tips: [[0.49, 0.36, 0.23], [0.40, 0.28, 0.17], [0.57, 0.45, 0.31]] },
  short: { wide: 2.4, out: 0.75, wild: 0.35, tall: 0.4, sway: 0.03, tips: [[0.38, 0.25, 0.155], [0.30, 0.19, 0.115], [0.46, 0.34, 0.22]] },
  sprout: { wide: 3.4, out: 1.0, wild: 0.6, tall: 0.5, sway: 0.01, tips: [[0.42, 0.33, 0.16], [0.34, 0.27, 0.13], [0.48, 0.36, 0.2]] },
  turf: { wide: 2.8, out: 0.55, wild: 0.42, tall: 0.45, sway: 0.008, tips: [[0.52, 0.37, 0.20], [0.45, 0.33, 0.165], [0.37, 0.29, 0.14], [0.62, 0.47, 0.29]] },
  clump: { wide: 2.8, out: 0.8, wild: 0.45, tall: 0.5, sway: 0.03, tips: [[0.45, 0.31, 0.17], [0.36, 0.24, 0.125], [0.55, 0.41, 0.25]] },
  stalk: { wide: 2.2, out: 0.22, wild: 0.3, tall: 0.5, sway: 0.025, tips: [[0.36, 0.24, 0.15], [0.27, 0.17, 0.1], [0.46, 0.34, 0.22]] },
}, FOOT = [0.55, 0.49, 0.43], LEVELS = [0, 0.34, 0.68], WIND = 0.4, OWN = 24;   // (the foot's colour against the tip's; where a blade is cut into pieces; the wind's heading, the sea's; numbers to a blade)
/** The lawn's bunches out of the numbers tools/rim/turf.py wrote, as rows for a list. */
export const bunches = T => (T ? Array.from({ length: T.rows.length / 9 }, (_, i) => { const [x, y, z, h, c, gx, gz, sun, sky] = T.rows.slice(i * 9, i * 9 + 9), [r, n] = c ? T.clump : T.bunch; return { kind: c ? 'clump' : 'turf', at: [x / 100, y / 1000, z / 100], slope: [gx / 50, gz / 50], r, n, h: h / 1000, lean: c ? [0.18, -0.2] : [0, 0], sun: sun / 100, sky: sky / 100 }; }) : []);
export function sow(list) {
  let s = 20261227; const rnd = () => { s = Math.imul(s ^ (s >>> 15), 1 | s); s ^= s + Math.imul(s ^ (s >>> 7), 61 | s); return ((s ^ (s >>> 14)) >>> 0) / 4294967296; }, gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const count = list.reduce((n, t) => n + t.n, 0), root = new Float32Array(count * 4), way = new Float32Array(count * 4), tip = new Uint8Array(count * 4), given = new Uint8Array(count * 4), order = Float32Array.from({ length: count }, (_, i) => (i + 0.5) / count); let i = 0;
  for (let k = count - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
  for (const t of list) {
    const K = KINDS[t.kind], [gx, gz] = t.slope ?? [0, 0], [lx, lz] = t.lean ?? [0, 0];
    for (let b = 0; b < t.n; b++, i++) {
      const a = 2 * Math.PI * rnd(), rho = Math.sqrt(rnd()), x = Math.cos(a) * rho, z = Math.sin(a) * rho; let u = x * K.out + lx + K.wild * gauss(), v = z * K.out + lz + K.wild * gauss(); const o = Math.hypot(u, v), most = Math.min(o, 0.94) / Math.max(o, 1e-6); u *= most; v *= most;
      const c = K.tips[Math.floor(rnd() * K.tips.length)], light = Math.exp(0.16 * gauss()), h = t.h * Math.max(0.25, 1 - K.tall * rnd() * 1.6 + 0.12 * gauss()) * (1 - 0.25 * rho);
      root.set([t.at[0] + x * t.r, t.at[1] + (gx * x + gz * z) * t.r - 0.015, t.at[2] + z * t.r, order[i]], i * 4); way.set([u, v, h, K.wide / 1000 * (0.7 + 0.6 * rnd())], i * 4);
      tip.set([...c.map(q => Math.min(255, Math.round(255 * Math.sqrt(q * light)))), Math.floor(256 * rnd())], i * 4); given.set([255 * t.sun, 255 * t.sky, 255 * K.sway * 10, 0].map(q => Math.round(Math.min(255, q))), i * 4);
    }
  }
  return { count, root, way, tip, given };
}
/** the strip all blades are made of: how far up, which side */
export const strip = () => ({ P: new Float32Array([...LEVELS.flatMap(t => [t, -1, 0, t, 1, 0]), 1, 0, 0]), I: [0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6] });
let material = null, U = null; const grown = new WeakMap(), growing = new Set();
const paint = ctx => {
  if (material) return material; const L = ctx.light, pixel = ctx.granite?.U.pixel ?? uniform(0.0008); U = { time: uniform(0), grow: uniform(0).onObjectUpdate(({ object }) => grown.get(object)?.grow ?? 1) }; ctx.app.onFrame(dt => { U.time.value += dt; for (const o of growing) if ((o.grow = Math.min(1, o.grow + 2 * dt)) === 1) growing.delete(o); });
  const root = attribute('root', 'vec4'), way = attribute('way', 'vec4'), tip = attribute('tip', 'vec4'), given = attribute('given', 'vec4'), t = positionGeometry.x, over = way.xy.length(), h = way.z;
  const mid = vec3(way.x.mul(0.14), 0.55, way.y.mul(0.14)), end = vec3(way.x, over.mul(over).oneMinus().max(0.05).sqrt(), way.y), turn = tip.w.mul(6.283);
  // (gusts pass over the tuft with the wind; each blade trembles a little by itself)
  const gust = sin(U.time.mul(1.3).sub(root.x.mul(Math.cos(WIND)).add(root.z.mul(Math.sin(WIND))).mul(2.2))).mul(0.6).add(0.5).add(sin(U.time.mul(5.1).add(turn)).mul(0.35)), sway = vec3(Math.cos(WIND), 0, Math.sin(WIND)).mul(gust.mul(given.z).mul(0.1).mul(t.mul(t)));
  const P = root.xyz.add(mid.mul(t.mul(t.oneMinus()).mul(2)).add(end.mul(t.mul(t))).add(sway).mul(h)), T = normalize(mid.mul(t.oneMinus()).add(end.sub(mid).mul(t))), eye = cameraPosition.sub(P);
  material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: true, blending: THREE.NoBlending }); material.name = 'tufts';
  material.positionNode = Fn(() => {
    const at = P.toVar(), to = eye.toVar(), thin = way.w.toVar(), wide = max(thin, to.length().mul(pixel).mul(1.1)).toVar(), kept = thin.div(wide).mul(U.grow).sub(root.w).mul(12).add(1).clamp(0, 1), shape = min(t.mul(1.2).add(0.7), t.oneMinus().mul(2.4)).min(1);
    return at.add(normalize(cross(T, to)).mul(positionGeometry.y.mul(wide).mul(shape).mul(kept).mul(0.5)));
  })();
  // light on both sides of a thin blade: what falls on the side one sees, and what shines through from the other, warmer; the foot stands in the others' shade
  const seen = Fn(() => {
    const n = normalize(cross(T, vec3(cos(turn), 0, sin(turn)))).toVar(), d = dot(n, L.dir).mul(select(dot(n, eye).lessThan(0), float(-1), float(1))).toVar(), up = smoothstep(0.08, 0.8, t).toVar(), c = tip.rgb.mul(tip.rgb).mul(mix(vec3(...FOOT), vec3(1), up)).toVar(); c.mulAssign(meadow(L, tip.rgb.mul(tip.rgb), 0.6, 0.3));
    const sun = L.sun.mul(vec3(max(d, 0)).add(vec3(0.5, 0.43, 0.32).mul(max(d.negate(), 0)))).mul(given.x).mul(mix(0.07, 1, up)); return c.mul(sun.add(L.from(vec3(0, 1, 0)).mul(given.y).mul(mix(L.grey.mul(0.4).add(0.2), 0.85, up))).add(L.bounce.mul(0.5)));
  })();
  material.colorNode = varying(seen); material.opacityNode = float(0.9);   // (.9: smoothed all over, shell/app.js)
  return material;
};
export function createTufts(ctx, list, { within = 32 } = {}) {
  const group = new THREE.Group(); group.name = 'tufts'; if (!list?.length || ctx.lean > 1) return { group, blades: 0 }; const all = ctx.lean ? list.map(t => ({ ...t, n: Math.ceil(t.n * 0.6) })) : list, box = new THREE.Box3();
  for (const { at, h, r } of all) { const v = new THREE.Vector3(...at); box.expandByPoint(v.clone().addScalar(h + r)); box.expandByPoint(v.addScalar(-h - r)); }
  const make = () => {
    const { count, root, way, tip, given } = sow(all), { P, I } = strip(), g = new THREE.InstancedBufferGeometry(); g.instanceCount = count; g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I);
    g.setAttribute('root', new THREE.InstancedBufferAttribute(root, 4)); g.setAttribute('way', new THREE.InstancedBufferAttribute(way, 4)); g.setAttribute('tip', new THREE.InstancedBufferAttribute(tip, 4, true)); g.setAttribute('given', new THREE.InstancedBufferAttribute(given, 4, true));
    g.boundingBox = box.clone(); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, paint(ctx)); m.name = 'tufts'; m.renderOrder = -8; m.matrixAutoUpdate = false; return m;
  };
  let mesh = null; ctx.near?.add({ box: { min: box.min.toArray(), max: box.max.toArray() }, within, async load() { mesh = make(); const own = { grow: 0 }; grown.set(mesh, own); await ctx.app.prepare(mesh); group.add(mesh); growing.add(own); }, letGo() { mesh.removeFromParent(); mesh.geometry.dispose(); mesh = null; } });
  return { group, make, blades: all.reduce((n, t) => n + t.n, 0) };
}
