// What the rain does to the sea: rings on the water near the viewer, no more sharp mirror farther out, and showers that the wind drives across it.
//   const showers = createShowers(ctx, over) -> { group, U, update(R) }     (part of place/drops.js, which shows and hides the group; over(): its kind of material)
// sea.js's own program is full, so all of this lies on top of it. The rings are the difference that they make to what the water mirrors, more or less light, added to the picture; the picture's alpha, the mark for shell/app.js, says where: all of it on clear water, next to nothing on foam, none on rock.
import * as THREE from 'three/webgpu';
import { Fn, If, vec2, vec3, vec4, float, uniform, attribute, varying, positionWorld, positionGeometry, cameraPosition, normalize, length, dot, reflect, smoothstep, max, mix, log2, exp2, floor, fract, sin, mod } from 'three/tsl';

const REACH = 50, SHEETS = [[60, 0.5], [120, 1], [240, 1.2]];   // (REACH: how far the rings are drawn, m; SHEETS: how far off the showers are drawn, m, and how thick)
export function createShowers(ctx, over) {
  const { sea, sky, rings, weather: W } = ctx, group = new THREE.Group(), U = { rings: uniform(0.8), pale: uniform(0.05), veil: uniform(0.08), much: uniform(0), dull: new THREE.Vector2(1.3, 0.65) }; group.name = 'rain on the sea';
  // (rings: 1 as the slopes have it, less because rock that the water mirrors there is not known here; pale: how much of the sky's light the small splashes and bubbles all over the water give back (not near by, where a film of water over the rock would show as a grey sheet); veil: how much of what lies behind it the thickest shower hides at 25 mm an hour: only how unevenly it falls, for the haze of so much rain is place/daylight.js's; dull: how much of the wind's own undrawn slopes the rings add to those (the rings' of place/rings.js, .17 in all at 25 mm an hour, against sea.js's rest), and how much of the finest drawn waves, 2 to 15 cm long, the rain beats down. All chosen)

  // The rings: the sea's own rings of corners as far as REACH, once more.
  const g0 = sea.mesh.geometry, m0 = sea.mesh.material, P = g0.attributes.position, I = g0.index.array, near = []; for (let i = 0; i < I.length; i += 3) if (P.getX(I[i]) < REACH && P.getX(I[i + 1]) < REACH && P.getX(I[i + 2]) < REACH) near.push(I[i], I[i + 1], I[i + 2]);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', P); g.setIndex(near); g.instanceCount = 0;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  m.positionNode = Fn(() => { const p = vec3(m0.positionNode).toVar(); return p.add(cameraPosition.sub(p).mul(0.004)); })();   // (a hair before the sea, so that the depth does not decide by chance)
  m.colorNode = Fn(() => {
    const to = cameraPosition.sub(positionWorld).toVar(), far = length(to).toVar(), v = to.div(far).toVar(), wide = far.mul(ctx.drops.U.pixel).div(max(v.y, 0.05).sqrt()).toVar();
    // (farther off, where a point is wider than a ring, the whole pattern is drawn twice, four times ... as large and fainter: there it is no ring any more but the fine unrest that takes the gloss off a sea in the rain. wide: the mean of a point's breadth and of its length on the water)
    const step_ = log2(max(wide.div(0.008), 1)).toVar(), i = floor(step_).toVar(), at = n => { const k = exp2(n.negate()).toVar(); return rings.slope(positionWorld.xz.mul(k), wide.mul(k)); }, s = at(i).toVar(); If(step_.greaterThan(0), () => { s.assign(mix(s, at(i.add(1)), fract(step_))); }); s.mulAssign(U.rings.div(step_.mul(0.3).add(1)));
    const n = normalize(vec3(s.x.negate(), 1, s.y.negate())).toVar();
    const mirrored = n => { const r = reflect(v.negate(), n).toVar(); r.y.assign(max(r.y, 0.01)); return sky.blurred(normalize(r), float(3)).mul(float(1).sub(max(dot(v, n), 0.02)).pow(5).mul(0.98).add(0.02)); }, flat = mirrored(vec3(0, 1, 0)).toVar();
    return vec4(max(mirrored(n).sub(flat), flat.mul(-0.6)).add(ctx.light.sky.mul(U.pale).mul(U.much).mul(smoothstep(9, 24, far))).mul(2.5).mul(smoothstep(REACH, REACH * 0.4, far)), 1);   // (2.5: clear water's mark is .5 to .7, so .3 to .5 of it arrives)
  })();
  const near_ = new THREE.Mesh(g, m); near_.frustumCulled = false; near_.renderOrder = 30.2; near_.name = 'rings on the sea'; group.add(near_);

  // The showers: three round walls of air about the eye, on each the rain as paler shafts some 10 to 30 m wide that lean and go with the wind. They have the colour of the sky low over the horizon, so before the sky there is nothing of them.
  // Each point of a wall asks for the shower that stands there in the world, so they pass by as one walks and there is no seam.
  const lump = q => { const i = floor(q), f = fract(q), u = f.mul(f).mul(f.mul(-2).add(3)), h = (x, y) => fract(sin(dot(vec2(mod(i.x.add(x), 1024), mod(i.y.add(y), 1024)), vec2(12.9898, 78.233))).mul(43758.5453)); return mix(mix(h(0, 0), h(1, 0), u.x), mix(h(0, 1), h(1, 1), u.x), u.y); };
  for (const [r, thick] of SHEETS) {
    const wall = new THREE.CylinderGeometry(r, r, r * 0.5, 96, 1, true), a = over(), high = varying(attribute('uv', 'vec2').y); a.side = THREE.BackSide;
    a.positionNode = positionGeometry.add(vec3(cameraPosition.x, cameraPosition.y.add(r * 0.05), cameraPosition.z));
    a.colorNode = Fn(() => {
      const d = positionWorld.sub(cameraPosition).toVar(), lies = positionWorld.xz.sub(ctx.drops.U.shift.xz).add(W.U.drift.xz.div(6.5).mul(positionWorld.y)).toVar(), shaft = lump(lies.div(24)).mul(0.65).add(lump(lies.div(9)).mul(0.35)).toVar(), hair = lump(lies.div(r * 0.012)).toVar();
      const much = smoothstep(0.3, 0.85, shaft).mul(hair.mul(0.4).add(0.7)).mul(smoothstep(1, 0.55, high)).mul(smoothstep(0, 0.12, high));
      return vec4(sky.blurred(normalize(vec3(d.x, r * 0.03, d.z)), float(3)), much.mul(thick).mul(U.veil).mul(U.much));
    })();
    const o = new THREE.Mesh(wall, a); o.frustumCulled = false; o.renderOrder = 30.9 - r * 1e-4; o.name = 'shower'; group.add(o);
  }

  // (the farther water: the drops' own small waves are steeper than the wind's finest and stand every way: the mirror is broad and dull. Numbers of sea.js, given back exactly when the rain is over)
  const { rest, fine, steep } = sea.U, was = { rest: rest.value.clone(), fine: fine.value.z, steep: steep.value.z }; let touched = false;
  return {
    group, U,
    update(share) {
      U.much.value = share; g.instanceCount = g0.instanceCount; near_.visible = sea.mesh.visible && rings.running;
      if (share > 0 || touched) { const k = Math.sqrt(share); rest.value.copy(was.rest).addScalar(U.dull.x * share); fine.value.z = was.fine * (1 - U.dull.y * k); steep.value.z = was.steep * (1 - U.dull.y * k); touched = share > 0; }
    },
  };
}
