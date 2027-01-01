// A building: the lighthouse on Peggys Point, built after the photographs and the laser (tools/lighthouse/), the viewing deck beside the spot (tools/deck/), the restaurant on the skyline (tools/restaurant/).
// How much of the sun, the sky and the ground's light reaches it that morning stands at the mesh's corners, so it costs one read of its picture.
//   await createBuilding(ctx, sky, name) -> { group, meta, refine(), walls(on), grain(picture, metres) } (null without its data); the group is the caller's to put into the scene, refine() brings the full picture
//   walls(false): the walls place/close.js draws finer are left out here; grain: the plaster's grain from near, laid over the others as far as light's fourth number says
import * as THREE from 'three/webgpu';
import { Fn, attribute, texture, uv, vec3, vec4, float, mix, max, min, normalize, normalWorld, positionWorld, positionGeometry, normalGeometry, cameraPosition, cameraProjectionMatrix, screenSize, varying, cross, length, dot, reflect, uniform } from 'three/tsl';
import { fresnel } from 'daedala/nodes/sea';

/** Mid grey until the grain is there; read as the grain will be, for the shader is made with this one's filter and wrapping (a picture without a filter would be read point by point, and never beyond its rim). */
const blank = () => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
export async function createBuilding(ctx, sky, name) {
  const { renderer } = ctx.app, L = ctx.light, dir = `${ctx.data}/${name}/`, meta = await fetch(`${dir}${name}.json`).then(r => (r.ok ? r.json() : null)); if (!meta) return null;
  const stamp = `?${encodeURIComponent(meta.made)}`, { ktx } = ctx;
  const picture = file => ktx.loadAsync(dir + file + stamp).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }), [buf, small] = await Promise.all([fetch(dir + meta.file + stamp).then(r => r.arrayBuffer()), picture(meta.picture.small)]);
  const shape = (m, first = 0, count = m.triangles * 3) => {
    const g = new THREE.BufferGeometry(), n = m.vertices, set = (name, Kind, at, k, norm) => g.setAttribute(name, new THREE.BufferAttribute(new Kind(buf, at, n * k), k, norm));
    set('position', Float32Array, m.position, 3, false); set('normal', Int8Array, m.normal, 4, true); set('uv', Uint16Array, m.uv, 2, true); set('light', Uint8Array, m.light, 4, true);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, m.index, m.triangles * 3), 1)); g.setDrawRange(first, count); g.boundingBox = new THREE.Box3(new THREE.Vector3(...m.box.min), new THREE.Vector3(...m.box.max)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); return g;
  };
  const group = new THREE.Group(), shown = texture(small, uv()), l = attribute('light', 'vec4'), grown = meta.meshes.paint.last ? { map: texture(blank()), per: uniform(new THREE.Vector2(1, 1)), on: uniform(0) } : null, own = grown ? shown.rgb.mul(mix(1, grown.map.sample(uv().mul(grown.per)).r.mul(2).sub(1).mul(1.5).add(1), l.w.mul(grown.on))) : shown.rgb, lit = own.mul(ctx.place.paint[name] ?? 1).mul(L.on(l, normalize(normalWorld))).mul(ctx.place.paint[name] ? L.painted(shown.rgb) : 1);
  // (nothing shines through: alpha .9 is the mark of buildings for shell/app.js, which smooths all their edges)
  const solidly = { transparent: true, depthWrite: true, blending: THREE.NoBlending }, paint = new THREE.MeshBasicNodeMaterial(solidly); paint.colorNode = lit; paint.opacityNode = float(0.9);
  // what a pane mirrors: the sky, or, looking down, the rock
  const mirrored = (more = 1.9) => Fn(() => { const v = normalize(cameraPosition.sub(positionWorld)).toVar(), n = normalize(normalWorld).toVar(), d = reflect(v.negate(), n).toVar(), F = fresnel(max(dot(n, v), 0)).mul(more).min(1); return vec4(mix(vec3(0.055, 0.045, 0.036), min(sky.blurred(normalize(vec3(d.x, max(d.y, 0.01), d.z)), float(1)), vec3(1.2)), d.y.smoothstep(-0.03, 0.03)), F); })();
  const glass = new THREE.MeshBasicNodeMaterial(solidly); glass.opacityNode = float(0.9); // (panes of a dark room: what comes through them is told by place.json, measured against the wall beside them, for the picture's own points there are a photograph's, sky and all)
  const Q = ctx.place.panes?.[name], own_ = Q && { through: uniform(new THREE.Vector3(...Q.through)), more: uniform(Q.mirror) }; glass.colorNode = Fn(() => { const m = mirrored(own_?.more).toVar(); return mix(Q ? own_.through.mul(ctx.place.paint[name] ?? 1).mul(L.on(vec3(...Q.light), normalize(normalWorld))).mul(L.paint) : lit, m.rgb, m.a); })();
  const pane = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), seen = mirrored(); pane.colorNode = seen.rgb; pane.opacityNode = seen.a.max(0.05);
  // A chain is thinner than a picture point from most places. It is drawn as a band that faces the eye, half a point wider than the chain to each side, and every point is covered as far as the chain itself covers it.
  const wire = r => {
    const chain = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), to = cameraPosition.sub(positionGeometry), h = length(to).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y)), wide = h.add(r).mul(l.w.mul(2).sub(1)), half = varying(h), x = varying(wide);
    chain.positionNode = positionGeometry.add(normalize(cross(normalGeometry, to)).mul(wide)); chain.colorNode = lit; chain.opacityNode = min(x.add(half), r).sub(max(x.sub(half), -r)).div(half.mul(2)).clamp(0, 1); return chain;
  };
  const { paint: P, glass: G, wire: W } = meta.meshes, solid = new THREE.Mesh(shape(P), paint); solid.renderOrder = -5; group.add(solid);
  if (G) { const windows = new THREE.Mesh(shape(G, 0, G.triangles * 3 - G.panes), glass); windows.renderOrder = -5; group.add(windows); }
  if (G?.panes) { const panes = new THREE.Mesh(shape(G, G.triangles * 3 - G.panes, G.panes), pane); panes.renderOrder = 40; group.add(panes); }   // (panes: glass one sees through)
  if (W) { const chains = new THREE.Mesh(shape(W), wire(W.radius)); chains.renderOrder = 41; group.add(chains); }
  // (the picture's points are 5 mm wide on every wall, so its own place on the picture is a place on the wall too)
  const more = grown && { walls(on) { solid.geometry.setDrawRange(0, P.triangles * 3 - (on ? 0 : P.last)); }, grain(t, metres) { grown.map.value = t; grown.per.value.set(...meta.picture.size).multiplyScalar(0.005 / metres); let k = 0; ctx.app.onFrame(dt => { if (k < 1) { k = Math.min(1, k + dt); grown.on.value = k; } }); } };
  return { group, meta, panes: own_, ...more, async refine() { const t = await picture(meta.picture.file), was = shown.value; renderer.initTexture?.(t); shown.value = t; was.dispose(); } };
}
