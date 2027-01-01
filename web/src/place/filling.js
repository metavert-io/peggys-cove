// Light stand-ins for the ground that comes after the first live picture (tools/filling): where a form from the photographs lies the land has a hole, and beyond the granite there is nothing yet; whoever turns round at once would look through it.
// They are there from the first picture on, one file for all, fetched with the land; each goes in the very picture its own ground comes. All wear their own colours, at the corners, with the granite's grain between. The lighthouse stands there from the first, too: it is what everyone looks for.
//   const filling = await createFilling(ctx, leave) -> { group, gone(name), left() } or null without its data; leave(name): not to be made; not in the scene yet
import { ask } from '../shared/ask.js';
import * as THREE from 'three/webgpu';
import { Fn, If, attribute, float, smoothstep, uniform, vec3, exp, length, min, max, mix, normalize, normalWorld, positionWorld, cameraPosition } from 'three/tsl';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const HAZE = 9000;   // (as in place/beyond.js)
export const FILE = 'filling/filling.bin';
export async function createFilling(ctx, leave = () => false) {
  const land = ctx.granite; if (!land) return null;
  const raw = await ask(`${ctx.data}/${FILE}`).then(r => (r.ok && !/html/.test(r.headers.get('content-type') ?? '') ? new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer() : null)).catch(() => null); if (!raw) return null; await MeshoptDecoder.ready;
  const head = new DataView(raw).getUint32(0, true), { of, pieces } = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, head))), bytes = new Uint8Array(raw, 4 + head), group = new THREE.Group(), at = new Map(); group.name = 'filling';
  const get = (Kind, [o, n], count, size, mode) => { const a = new Kind(count); MeshoptDecoder.decodeGltfBuffer(new Uint8Array(a.buffer), count * a.BYTES_PER_ELEMENT / size, size, bytes.subarray(o, o + n), mode); return a; };
  const plain = () => { const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = Fn(() => {
    const c = attribute('colour', 'vec4').toVar(), P = positionWorld, N = normalize(normalWorld).toVar(), way = P.sub(cameraPosition).toVar(), off = length(way).toVar();
    const lit = c.rgb.mul(c.rgb).mul(land.grain(P, N, off.mul(land.U.pixel))).mul(ctx.light.on(vec3(c.a, N.y.mul(0.5).add(0.5).mul(0.95), N.y.mul(-0.25).add(0.29)), N));
    return ctx.sky ? mix(lit, min(ctx.sky.blurred(normalize(vec3(way.x, max(off, 1).mul(0.02), way.z)), float(3)), vec3(1)), exp(off.div(-HAZE)).oneMinus()) : lit;
  })(); return m; };
  // (the lighthouse: what the page would show stands at its corners; alpha .9 as in place/building.js)
  const shown = bright => { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: true, blending: THREE.NoBlending }), c = attribute('colour', 'vec4').rgb; m.colorNode = c.mul(c).mul(bright); m.opacityNode = float(0.9); return m; };
  // (a form: its own colour, shade and sunlight at the corners, lit and wetted as in place/bank.js; the granite's grain between them)
  const form = (() => { const m = new THREE.MeshBasicNodeMaterial(), S = ctx.place.light.painted, sea = ctx.place.sea, damp = uniform(0).onObjectUpdate(({ object }) => object.userData.damp); m.colorNode = Fn(() => {
    const c = attribute('colour', 'vec4').toVar(), P = positionWorld, N = normalize(normalWorld).toVar(), paint = c.rgb.mul(c.rgb).mul(land.grain(P, N, length(P.sub(cameraPosition)).mul(land.U.pixel))).toVar(), l = vec3(c.a.mul(S[0]), S[1], S[2]).toVar(), out = paint.mul(ctx.light.on(l, N)).toVar(), dry = float(1).toVar();
    If(P.y.lessThan(sea + 1.6), () => { const w = land.wet(P, N).sub(damp).max(0).mul(smoothstep(sea + 1.1, sea + 1.6, P.y).oneMinus()).toVar(); If(w.greaterThan(0.01), () => { out.assign(land.wetten(paint, l, N, P, w)); dry.assign(w.oneMinus()); }); });
    return out.add(land.shine(P, N, l.x, 1).mul(dry).mul(land.bright(paint)));
  })(); return m; })();
  for (const p of pieces) {
    if (leave(p.name)) continue; const g = new THREE.BufferGeometry(), whole = p.step * 65535; g.setAttribute('position', new THREE.BufferAttribute(get(Uint16Array, p.at[0], p.vertices * 4, 8, 'ATTRIBUTES'), 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(get(Int8Array, p.at[1], p.vertices * 4, 4, 'ATTRIBUTES'), 4, true)); g.setIndex(new THREE.BufferAttribute(get(Uint32Array, p.at[2], p.indices, 4, 'TRIANGLES'), 1));
    g.setAttribute('colour', new THREE.BufferAttribute(get(Uint8Array, p.at[3], p.vertices * 4, 4, 'ATTRIBUTES'), 4, true));
    const m = new THREE.Mesh(g, p.bright ? shown(p.bright) : p.wet !== undefined ? form : plain()); m.userData.damp = p.wet; m.position.set(...p.base); m.scale.setScalar(whole); m.updateMatrix(); m.matrixAutoUpdate = false; m.renderOrder = p.bright ? -5 : p.wet !== undefined ? -8 : -7; m.name = p.name; if (p.name === 'beyond') m.frustumCulled = false; group.add(m); at.set(p.name, m);
  }
  return { group, of, left: () => [...at.keys()], gone(name) { const m = at.get(name); if (!m) return; at.delete(name); m.removeFromParent(); m.geometry.dispose(); if (m.material !== form) m.material.dispose(); if (!at.size) { group.removeFromParent(); form.dispose(); } } };
}
