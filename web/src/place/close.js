// The lighthouse from arm's length (tools/lighthouse/near.py): the walls the photographs show from close by once more, with their stickers, the plaque's letters as solid shapes, and the plaster's grain for all other walls.
// Nothing of it is asked for before one comes near: within MIDDLE metres of the walls the shapes and pictures of 2.4 mm a point, within FINE metres those of .6 mm (phones: 1.2; where the page travels lightest, only for the two walls with stickers and plaque), which go again beyond AWAY.
// All of it is urgent (shared/line.js): whoever stands there gets it before the rest of the land. The nearest wall's picture is asked for first, and each stands there as soon as it has come.
// The change is only one of sharpness: a new picture is read no finer than the one before, and then, within about a second, down to its own points. The pictures are unpacked beside the page (unpack-picture.js) and go onto the card strip by strip.
//   createClose(ctx, sky, building) -> { state() ('far' | 'middle' | 'fine'), busy(), distance() }: runs by itself from then on; building: the lighthouse of place/building.js, whose own walls stand back for these
import * as THREE from 'three/webgpu';
import { Fn, attribute, texture, uv, vec2, vec3, vec4, float, mix, max, min, normalize, normalWorld, positionWorld, cameraPosition, reflect, dot, cross, length, dFdx, dFdy, uniform } from 'three/tsl';
import { fresnel } from 'daedala/nodes/sea';
import { sharpen } from '../shell/sharpen.js';
import { unpacking } from './unpack-picture.js';

const MIDDLE = 26, FINE = 8.5, AWAY = 14, BUDGET = 1.2e6, AGAIN = 15, LIGHTEST = ['side', 'face'];   // (metres from the walls, the task's 25 and 8 with room to load; BUDGET: points put on the card a picture; AGAIN: s until something that could not be made is tried again; LIGHTEST: the walls with stickers and plaque, 44 MB on the card at half their size; all chosen)

/** Pictures unpacked beside the page: file(url) -> its bytes, load(url or bytes, srgb) -> a three.js texture that is whole on the card. */
function unpacker(app) {
  const device = app.renderer.backend.device, worker = new Worker(URL.createObjectURL(new Blob([`(${unpacking})()`], { type: 'text/javascript' }))), jobs = new Map(), queue = []; let n = 0;
  worker.onmessage = ({ data: m }) => {
    const j = jobs.get(m.id); if (m.error) { jobs.delete(m.id); return j.no(new Error(m.error)); }
    if (m.width) j.gpu = device.createTexture({ size: [m.width, m.height], format: j.srgb ? 'rgba8unorm-srgb' : 'rgba8unorm', mipLevelCount: Math.floor(Math.log2(Math.max(m.width, m.height))) + 1, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT, label: j.url }), j.size = [m.width, m.height];
    else queue.push({ ...m, j });
  };
  app.onFrame(() => {
    for (let left = BUDGET; left > 0 && queue.length;) {
      const { j, id, level, y, strip, done } = queue.shift();
      if (done) { const t = new THREE.ExternalTexture(j.gpu); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.anisotropy = 8; t.wrapS = t.wrapT = j.round ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.size = j.size; t.needsUpdate = true; t.free = () => { t.dispose(); j.gpu.destroy(); }; jobs.delete(id); j.ok(t); continue; }
      device.queue.copyExternalImageToTexture({ source: strip }, { texture: j.gpu, mipLevel: level, origin: [0, y], colorSpace: 'srgb', premultipliedAlpha: false }, [strip.width, strip.height]); left -= strip.width * strip.height; strip.close();
    }
  });
  const file = async url => { const r = await fetch(url, { urgent: true }); if (!r.ok) throw new Error(`${r.status} ${url}`); return Object.assign(await r.blob(), { url }); };
  return { file, load: async (what, { srgb = true, round = false } = {}) => { const file_ = typeof what === 'string' ? await file(what) : what; return new Promise((ok, no) => { const id = ++n; jobs.set(id, { ok, no, url: file_.url, srgb, round }); worker.postMessage({ id, file: file_ }); }); }, busy: () => jobs.size > 0 };
}

/** How these walls are drawn: p { map, sheen: texture nodes, size: the map's points }, coarse: no finer than so many of them, mark: the alpha they write (place/building.js).
 *  own: `sheen` says not how they shine but how much of the corners' light comes to every point (the steps: tools/lighthouse/shadow.py). */
export function closeSurface(ctx, sky, p, coarse, mark = 0.9, own = false) {
  const L = ctx.light;
  /** What is read no finer than so many points of it. */
  const reads = p => Fn(() => { const at = uv().toVar(), x = dFdx(at).mul(p.size).toVar(), y = dFdy(at).mul(p.size).toVar(), k = d => max(coarse.div(max(length(d), 1e-4)), 1); return p.map.grad(x.mul(k(x)).div(p.size), y.mul(k(y)).div(p.size)).rgb; })();
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: true, blending: THREE.NoBlending }); m.opacityNode = float(mark);   // (as place/building.js; the steps .94: they lie on the ground, shell/app.js)
  m.colorNode = Fn(() => {
    const l = own ? attribute('light', 'vec4').mul(vec4(p.sheen.rgb, 1)) : attribute('light', 'vec4'), lit = reads(p).mul(ctx.place.paint.lighthouse).mul(L.on(l, normalize(normalWorld))).mul(L.paint).toVar(), g = p.sheen.rgb.toVar();
    if (own) return lit;
    // (stickers and bronze mirror what stands before them: the sky, or, looking down, the rock; each sticker leans a little its own way)
    const v = normalize(cameraPosition.sub(positionWorld)).toVar(), n0 = normalize(normalWorld).toVar(), right = cross(vec3(0, 1, 0), n0), n = normalize(n0.add(right.mul(g.y.sub(0.5))).add(vec3(0, 1, 0).mul(g.z.sub(0.5)))).toVar(), d = reflect(v.negate(), n).toVar(), F = fresnel(max(dot(n, v), 0.02)).mul(1.2).min(1).mul(g.x);
    const seen = mix(L.bounce.mul(0.8), min(sky.blurred(normalize(vec3(d.x, max(d.y, 0.01), d.z)), float(2)), vec3(1.2)), d.y.smoothstep(-0.1, 0.1));
    return mix(lit, seen.mul(l.y.mul(1.3).min(1)), F);
  })(); return m;
}

export function createClose(ctx, sky, building) {
  const { app } = ctx, dir = `${ctx.data}/lighthouse/`, [ax, az] = building.meta.axis, eye = app.camera.position, soft = ctx.soft ?? sharpen(app);
  const distance = () => Math.max(Math.hypot(eye.x - ax, eye.z - az) - 2.4, eye.y - 24, 0);   // (the porch stands out 1.3 m further: taken care of by FINE)
  const off = ({ meta: { box: { min, max } } }) => Math.hypot(...['x', 'y', 'z'].map((k, i) => Math.max(min[i] - eye[k], 0, eye[k] - max[i]))), wants = p => off(p) + (LIGHTEST.includes(p.meta.name) ? 0 : 1.5);   // (the walls with something to read before a plain one that is 1.5 m nearer; the plain ones' box goes all round the porch)
  let state = 'far', busy = false, not = 0, time = 0, pictures = null, parts = null;
  const middle = async () => {
    const meta = await fetch(`${dir}close.json`, { urgent: true }).then(r => (r.ok ? r.json() : null)); if (!meta) return 'none'; const stamp = `?${encodeURIComponent(meta.made)}`; pictures ??= unpacker(app);
    const [buf, grain, ...maps] = await Promise.all([fetch(dir + meta.file + stamp, { urgent: true }).then(r => r.arrayBuffer()), pictures.load(`${dir}${meta.grain.file}${stamp}`, { srgb: false, round: true }), ...meta.meshes.map(m => Promise.all([pictures.load(`${dir}${m.files.quarter}${stamp}`), pictures.load(`${dir}${m.sheen}${stamp}`, { srgb: false })]))]);
    const group = new THREE.Group(); group.visible = true;
    const all = meta.meshes.map((m, i) => {
      const [map, sheen] = maps[i], p = { meta: m, stamp, map: texture(map, uv()), sheen: texture(sheen, uv()), size: uniform(new THREE.Vector2(...map.size)), coarse: soft.of(2.1), middle: map, fine: null }, g = new THREE.BufferGeometry(), n = m.vertices, set = (name, Kind, k, norm) => g.setAttribute(name, new THREE.BufferAttribute(new Kind(buf, m[name], n * k), k, norm));   // (2.1: the far picture has 5 mm a point)
      set('position', Float32Array, 3, false); set('normal', Int8Array, 4, true); set('uv', Uint16Array, 2, true); set('light', Uint8Array, 4, true); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, m.index, m.triangles * 3), 1));
      g.boundingBox = new THREE.Box3(new THREE.Vector3(...m.box.min), new THREE.Vector3(...m.box.max)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
      p.mesh = new THREE.Mesh(g, closeSurface(ctx, sky, p, p.coarse, m.name === 'steps' ? 0.94 : 0.9, !!m.lit)); p.mesh.renderOrder = -6; group.add(p.mesh); return p;
    });
    await app.prepare(group); parts = all; app.scene.add(group); building.walls(false); building.grain(grain, meta.grain.metres); for (const p of parts) soft.go(p.coarse); ctx.parts.close = [group]; return 'middle';
  };
  const show = (p, map, from) => { p.map.value = map; p.size.value.set(...map.size); p.coarse.value = from; };
  /** The next picture is asked for when the bytes of the one before are there, so the one nearest by has the line for itself; they are unpacked meanwhile. */
  const fine = async () => {
    const light = ctx.lean ?? 0, k = light ? 'half' : 'fine', times = light ? 2 : 4, left = parts.filter(p => !p.fine && (light < 2 || LIGHTEST.includes(p.meta.name))), put = [];
    while (left.length && distance() < AWAY) {
      left.sort((a, b) => wants(a) - wants(b)); const p = left.shift(), file = await pictures.file(dir + p.meta.files[k] + p.stamp);
      put.push(pictures.load(file).then(t => { p.fine = t; show(p, t, times * Math.max(1, p.coarse.value)); soft.go(p.coarse); }));
    }
    await Promise.all(put); return left.length ? 'middle' : 'fine';
  };
  const coarser = () => { for (const p of parts) if (p.fine) { const t = p.fine; p.fine = null; soft.stop(p.coarse, 0); show(p, p.middle, 0); setTimeout(() => t.free(), 500); } };
  // (a file that is dropped on the way is no failure here, shared/line.js asks for it again; what fails for another reason is tried anew after a while)
  const run = async what => { busy = true; try { state = await what(); } catch (e) { console.error(e); not = time + AGAIN; } busy = false; };
  let t = 0; app.onFrame(dt => {
    time += dt; if ((t += dt) < 0.1 || busy) return; t = 0; const d = distance();
    if (d > AWAY && parts?.some(p => p.fine)) { coarser(); state = 'middle'; } else if (time < not) return;
    else if (state === 'far' && d < MIDDLE) run(middle); else if (state === 'middle' && d < FINE) run(fine);
  });
  return { state: () => state, busy: () => busy, distance, fine: () => (parts ?? []).filter(p => p.fine).map(p => p.meta.name), coarse: () => Math.max(0, ...(parts ?? []).map(p => p.coarse.value)) };
}
