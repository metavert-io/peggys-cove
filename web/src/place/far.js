// The far shore: the photographs' own coast (tools/far/), hung as curtains at the shores' distances from the spot: one far out, one along the near coast to the north-west and its ledges, and one with the wooded ridge behind the village (from a photograph beside the lighthouse, so it has an eye and a height of its own). So the sea covers
// their feet at the waterline, and they shift as they should when the viewer walks. Above the land the far strip is the sky map's own sky and hands over to it; the two near ones are cut out along their hills.
// The photographs' horizon stands LEVEL degrees up, the sea's own where the Earth's curve puts it, a tenth of a degree lower: left of the strip its first column goes on for LEAD degrees, sinks to the sea's
// own horizon there and turns into the sky map's sky, so neither ends in a step.
//   await createFar(ctx, sky) -> { group, strips }
import * as THREE from 'three/webgpu';
import { Fn, texture, uv, mix, max, smoothstep, normalize, positionWorld, cameraPosition, attribute } from 'three/tsl';
import { decodeNode, inverseNode } from '../shared/tone-node.js';
import { loadPicture } from '../shell/picture.js';

const LEVEL = 0.012, LEAD = 12;

// (on phones and tablets half as many points each way: 36 to a degree, where their own picture has 23 to 32)
const picture = async (url, half) => {
  if (!half) return loadPicture(url);
  const b = await fetch(url).then(r => r.blob()), o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, whole = await createImageBitmap(b, o), t = new THREE.Texture(await createImageBitmap(whole, { ...o, resizeWidth: whole.width >> 1, resizeHeight: whole.height >> 1, resizeQuality: 'high' })); whole.close(); t.needsUpdate = true; return t;
};

export async function createFar(ctx, sky) {
  const dir = `${ctx.data}/far/`, meta = await fetch(dir + 'far.json').then(r => { if (!r.ok) throw new Error('the far shore is missing'); return r.json(); });
  const r = Math.PI / 180, group = new THREE.Group(), strips = [];
  for (const { cut, line, file, bearing: [b0, b1], height: [e0, e1] = meta.height, eye: [ex, ey, ez] = meta.eye, lean } of meta.curtains) {
    const own = -Math.sqrt(2 * (ey - ctx.place.sea) / 7.43e6) / r, over = (LEVEL - e0) / (e1 - e0);   // (the sea's horizon from the strip's eye, degrees; the photographs' as a share of the strip's height)
    const t = await picture(dir + file, ctx.lean); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
    // rows of points on the lines of sight from the strip's eye, the lowest just under the waterline's depth. lean [from, to, metres]: hills stand farther off than their shore, from one height (degrees) to
    // the other they move back by so much; from the strip's eye nothing changes, but from higher up they rise as they should
    const rows = lean ? [e0, ...Array.from({ length: 9 }, (_, i) => lean[0] + (e1 - lean[0]) * i / 8)] : [e0, e1], n = rows.length, back = e => lean ? lean[2] * Math.min(1, Math.max(0, (e - lean[0]) / (lean[1] - lean[0]))) : 0;
    const P = [], U = [], I = [], S = [], way = cut ? line : [...Array.from({ length: LEAD }, (_, i) => [b0 - LEAD + i, line[0][1]]), ...line];
    way.forEach(([b, d], i) => { const k = Math.max(0, b0 - b) / LEAD, s = k * k * (3 - 2 * k); for (const e of rows) { const D = d + back(e); P.push(ex + D * Math.sin(b * r), ey + D * Math.tan((e + (own - LEVEL) * s) * r), ez - D * Math.cos(b * r)); U.push(Math.max(1e-4, (b - b0) / (b1 - b0)), (e - e0) / (e1 - e0)); S.push(s); } if (i) for (let j = 1; j < n; j++) { const k = n * i + j - 1; I.push(k - n, k, k - n + 1, k - n + 1, k, k + 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('lead', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I);
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), shown = texture(t, uv());
    const clear = () => cut ? inverseNode(decodeNode(shown.rgb)) : mix(inverseNode(decodeNode(shown.rgb)), sky.radiance(normalize(positionWorld.sub(cameraPosition))), max(smoothstep(0.84, 0.95, uv().y), attribute('lead', 'float').mul(smoothstep(over + 0.004, over + 0.03, uv().y)))); m.colorNode = Fn(clear)();
    if (cut) { m.opacityNode = shown.a; m.alphaTest = 0.5; }
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = cut ? 9 : 10; group.add(mesh); strips.push({ mesh, cut, picture: t, clear });
  }
  ctx.app.scene.add(group);
  return { group, strips };   // (strips: for the clouds, place/daylight.js)
}
