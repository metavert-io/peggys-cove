// A sticker of our own on the lighthouse's shaded wall, right of the plaque: the code to Daedala's repository (tools/lighthouse/sticker.py). It covers nobody's things and changes nothing of the wall's own pictures: a small face 1.5 mm before the paint,
// in the wall's light, its outline, its worn corner and its thin shadow drawn here. It is asked for when one comes near, as the wall's own near pictures are (place/close.js).
//   createSticker(ctx, sky) -> { meta() (null until it hangs there), corners: [4 places in the world], normal, group }: runs by itself from then on
import * as THREE from 'three/webgpu';
import { Fn, texture, uv, vec2, vec3, vec4, float, abs, length, max, min, mix, normalize, positionWorld, cameraPosition, reflect, dot, fwidth, smoothstep, sin } from 'three/tsl';
import { fresnel } from 'daedala/nodes/sea';
import { loadPicture } from '../shell/picture.js';

const NEAR = 26, ROUND = 0.008, BESIDE = 0.008, BEFORE = 0.0015;   // (metres: from where it is there, the corners, how far its face goes on for the shadow, how far it stands before the wall)
/** Its thickness: the upper edge takes a little more light, the lower one less. */
const edge_ = (p, half) => p.y.div(half.y).mul(-0.13).add(-0.03);
export function createSticker(ctx, sky) {
  const { app } = ctx, dir = `${ctx.data}/sticker/`, eye = app.camera.position, S = { group: null, corners: [], normal: new THREE.Vector3(), meta: () => null }; let asked = false;
  const come = async () => {
    const M = await fetch(`${dir}sticker.json`, { urgent: true }).then(r => (r.ok && /json/.test(r.headers.get('content-type') ?? '') ? r.json() : null)); if (!M) return; const t = await loadPicture(`${dir}${M.file}?${encodeURIComponent(M.made)}`, { urgent: true });
    t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 16;
    const a = M.turn * Math.PI / 180, v = k => new THREE.Vector3(...M[k]), r0 = v('right'), d0 = v('down'), right = r0.clone().multiplyScalar(Math.cos(a)).addScaledVector(d0, Math.sin(a)), down = d0.clone().multiplyScalar(Math.cos(a)).addScaledVector(r0, -Math.sin(a)), N = S.normal.copy(v('normal')), mid = v('at').addScaledVector(N, BEFORE), [w, h] = M.size;
    const at = (x, y) => mid.clone().addScaledVector(right, x).addScaledVector(down, y), W = w / 2 + BESIDE, H = h / 2 + BESIDE, g = new THREE.BufferGeometry(); S.corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => at(x * w / 2, y * h / 2));
    g.setAttribute('position', new THREE.Float32BufferAttribute([[-W, -H], [W, -H], [W, H], [-W, H]].flatMap(p => at(...p).toArray()), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([-W, -H, W, -H, W, H, -W, H], 2)); g.setIndex([0, 3, 2, 0, 2, 1]);
    // (blended over the wall, whose mark in the picture's alpha stays: place/building.js)
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    const n = vec3(...N.toArray()), half = vec2(w / 2, h / 2), outline = p => { const q = abs(p).sub(half).add(ROUND).toVar(); return length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(ROUND); };
    const drawn = Fn(() => {
      const p = uv().toVar(), wide = max(fwidth(p.x), fwidth(p.y)).toVar(), far = length(cameraPosition.sub(positionWorld)).toVar();
      // (the lower right corner is worn: a few millimetres of it gone, torn paper along the edge)
      const c = half.sub(p).toVar(), in_ = c.x.add(c.y).mul(0.7071).toVar(), along = c.x.sub(c.y).toVar(), worn = float(0.0072).add(sin(along.mul(900)).mul(0.0005)).add(sin(along.mul(2300).add(1)).mul(0.0003)).sub(in_).toVar(), d = max(outline(p), worn).toVar();
      const body = smoothstep(wide.mul(-0.6), wide.mul(0.6), d).oneMinus().toVar(), torn = smoothstep(-0.0016, -0.0006, worn).toVar();
      const paint = mix(texture(t, p.div(vec2(w, -h)).add(0.5)).rgb, vec3(0.74, 0.76, 0.78), torn).toVar(), rim = smoothstep(-0.0007, 0, d).mul(smoothstep(0.0015, 0.0005, wide)).toVar(); paint.mulAssign(rim.mul(edge_(p, half)).add(1));
      const lit = paint.mul(ctx.place.paint.lighthouse).mul(ctx.light.on(vec3(...M.light), n)).mul(ctx.light.paint).toVar();
      // (vinyl: it mirrors a little of the sky before it, as the stickers beside it do)
      const V = normalize(cameraPosition.sub(positionWorld)).toVar(), q = reflect(V.negate(), n).toVar(), F = fresnel(max(dot(n, V), 0.02)).mul(0.5); lit.assign(mix(lit, min(sky.blurred(normalize(vec3(q.x, max(q.y, 0.01), q.z)), float(4)), vec3(1.2)).mul(M.light[1] * 1.3), F));
      // the shadow: a hair's breadth all round, more below, for the light comes from the sky
      const under = smoothstep(0, 0.0035, max(outline(p.sub(vec2(0, 0.0009))), worn)).oneMinus().pow(2).mul(0.34), all = max(body, under).toVar(), out = lit.mul(body).div(max(all, 1e-4));
      return vec4(out, all.mul(smoothstep(NEAR - 6, NEAR, far).oneMinus()));
    })().toVar();
    m.colorNode = drawn.rgb; m.opacityNode = drawn.a;
    const mesh = new THREE.Mesh(g, m), group = new THREE.Group(); mesh.renderOrder = -5.9; mesh.name = 'sticker'; group.add(mesh); await app.prepare(group); app.scene.add(group); S.group = group; S.meta = () => M; (ctx.parts ??= {}).sticker = [group];
  };
  app.onFrame(() => { const near = Math.hypot(eye.x - 3.75, eye.z - 3.75) < NEAR; if (near && !asked) { asked = true; come().catch(e => { console.error(e); setTimeout(() => { asked = false; }, 15000); }); } if (S.group && S.group.visible !== near) S.group.visible = near; });
  return S;
}
