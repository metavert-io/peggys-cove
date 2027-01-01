// The review: the page seen through the camera of a photograph, beside that photograph. Development only: the photographs and their cameras come from local/review through the
// development server (vite.config.js), this module is loaded only there, and neither is part of a build.
// The page's camera has no lens errors; the photograph is straightened as it is shown (shared/camera.js), so a rock lies at the same place in both.
//   ?review=3150[&mode=page|photo|split|diff|laser]   keys: 1 to 5 the modes, space the page and the photograph in turn, drag to move the slider
//   laser: the survey's points as the page draws them, over the photograph; the ground is there only to hide the points behind it
// A phone exposes every photograph anew: the page is shown by the photograph's own exposure against 3150's, one factor on its light (cameras.json, measured on the sky; &exposure= another)
import * as THREE from 'three/webgpu';
import { placeCamera, drawnAt } from '../shared/camera.js';
import { toneNode, inverseNode, encodeNode, decodeNode } from '../shared/tone-node.js';
import { Fn, uniform, texture, vec2, vec3, vec4, screenUV, select, abs, max, positionGeometry, instancedBufferAttribute, cameraProjectionMatrix, cameraViewMatrix, mix, float } from 'three/tsl';
import { createStandin } from '../place/standin.js';

const MODES = { page: 'Page', photo: 'Photo', split: 'Slider', diff: 'Difference', laser: 'Laser' }, NAMES = Object.keys(MODES);
export async function createReview(app, ctx, { id, mode = 'split' }) {
  const cams = await fetch('/review/cameras.json').then(r => r.json()); let cam = null;
  const picture = async id => { if (!cams[id]) throw new Error(`no camera for ${id}`); const t = await new THREE.TextureLoader().loadAsync(`/review/${id}.jpg`); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; };
  const U = { mode: uniform(0), at: uniform(0.5), exposure: uniform(1) }, photo = texture(await picture(id)); cam = cams[id]; const aspect = cam.size[0] / cam.size[1];
  // the photograph as the page's camera would see it: shared/camera.js's straightened(), in the shader
  const L = Object.fromEntries(['k', 'k2', 'k3', 'p1', 'p2', 'px', 'py', 'f', 'zoom'].map(k => [k, uniform(0)]));
  const lens = () => { for (const k in L) L[k].value = cam[k] ?? (k === 'zoom' ? 1 : 0); U.exposure.value = +(app.params.get('exposure') ?? cam.exposure ?? 1); }; lens();
  const seen = Fn(([uv]) => {
    const p = uv.sub(0.5).mul(vec2(1, 1 / aspect)).div(L.f.mul(L.zoom)).toVar(), x = p.x, y = p.y, r2 = p.dot(p).toVar(), g = r2.mul(L.k3).add(L.k2).mul(r2).add(L.k).mul(r2).add(1).toVar();
    const q = vec2(x.mul(g).add(L.p1.mul(x).mul(y).mul(2)).add(L.p2.mul(r2.add(x.mul(x).mul(2)))), y.mul(g).add(L.p1.mul(r2.add(y.mul(y).mul(2)))).add(L.p2.mul(x).mul(y).mul(2))).mul(L.f).add(vec2(L.px, L.py)).mul(vec2(1, aspect)).add(0.5).toVar();
    return select(q.x.lessThan(0).or(q.x.greaterThan(1)).or(q.y.lessThan(0)).or(q.y.greaterThan(1)), vec3(0), encodeNode(photo.sample(vec2(q.x, q.y.oneMinus())).rgb));   // (shrunk as light, as the page's own points are, not as codes)
  });
  const camera = app.camera;
  const place = () => placeCamera(camera, cam);
  const fit = () => { const w = Math.min(innerWidth, Math.floor(innerHeight * aspect)); app.setSize(w, Math.round(w / aspect)); place(); app.renderer.domElement.style.margin = '0 auto'; };
  app.fixed = true; fit(); addEventListener('resize', fit);
  app.lookThrough(({ page }) => {
    const uv = screenUV, shot = seen(uv);
    return vec4(Fn(() => {
      const c = select(U.exposure.equal(1).or(ctx.rock ? ctx.rock.U.show.greaterThan(0) : false), vec3(page), encodeNode(toneNode(inverseNode(decodeNode(vec3(page))).mul(U.exposure)))).toVar(), m = U.mode, line = abs(uv.x.sub(U.at)).lessThan(0.0008);
      const two = select(line, vec3(1), select(uv.x.lessThan(U.at), c, shot)), off = abs(c.sub(shot)).mul(2), dots = select(max(c.r, max(c.g, c.b)).greaterThan(0.1), c, shot);
      return select(m.equal(0), c, select(m.equal(1), shot, select(m.equal(2), two, select(m.equal(3), off, dots))));
    })(), 1);
  });
  let dots = null, drawn = null;
  const R = {
    id, cam, place, now: null,
    /** The way of looking. Laser: everything but the ground and the points is out of the scene, and the ground writes its depth alone. */
    async mode(m) {
      const laser = m === 'laser'; if (laser && !dots) { if (!ctx.standin) { ctx.standin = await createStandin(ctx); ctx.standin.group.visible = false; app.scene.add(ctx.standin.group); } dots = await laserDots(ctx, app); }
      if (laser !== (R.now === 'laser')) { if (laser) { drawn = app.scene.children.filter(o => o.visible && o !== dots && o !== ctx.standin.group); for (const o of drawn) o.visible = false; } else for (const o of drawn ?? []) o.visible = true; if (ctx.standin) { ctx.standin.material.colorWrite = !laser; if (ctx.granite) ctx.standin.group.visible = laser; } }
      // (the rock's own pictures alone, as they are on file. matter, its state, photographed or filled, wet or dry: for tools/review/identity.py; colour; light)
      const shown = { matter: 1, colour: 2, light: 3 }, state = m in shown; if (ctx.rock) ctx.rock.U.show.value = shown[m] ?? 0; if (state !== (R.now in shown) && ctx.rock) { if (state) { drawn = app.scene.children.filter(o => o.visible && o !== ctx.rock.group); for (const o of drawn) o.visible = false; } else for (const o of drawn ?? []) o.visible = true; }
      if (dots) dots.visible = laser; U.mode.value = Math.max(0, NAMES.indexOf(m)); R.now = m; bar.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    },
    slider(x) { U.at.value = x; },
    /** Another photograph, all else as it is (they are all of one shape). */
    async through(other) { const t = await picture(other), was = photo.value; photo.value = t; was.dispose(); cam = cams[other]; R.id = other; R.cam = cam; lens(); place(); },
    /** A camera of one's own, at the exposure of 3150. */
    stand(eye, at, fov) { U.exposure.value = 1; camera.position.set(...eye); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(...at); },
    /** Where the page draws world points: [[x, y, z], ...] -> [[u, v], ...], 0 to 1 from the picture's top left. */
    where(P) { return P.map(p => drawnAt(camera, p)); },
  };
  const bar = document.createElement('div'); bar.id = 'review'; bar.innerHTML = NAMES.map(m => `<button data-m="${m}">${MODES[m]}</button>`).join('') + Object.keys(cams).map(k => `<a href="?review=${k}">${k}</a>`).join('');
  bar.onclick = e => { if (e.target.dataset.m) R.mode(e.target.dataset.m); }; document.body.append(bar);
  addEventListener('keydown', e => { const n = +e.key; if (n >= 1 && n <= NAMES.length) R.mode(NAMES[n - 1]); if (e.code === 'Space') { R.mode(U.mode.value === 1 ? 'page' : 'photo'); e.preventDefault(); } });
  let held = false; const el = app.renderer.domElement, move = e => { const b = el.getBoundingClientRect(); U.at.value = (e.clientX - b.left) / b.width; };
  el.addEventListener('pointerdown', e => { held = true; move(e); }); addEventListener('pointerup', () => { held = false; }); el.addEventListener('pointermove', e => { if (held) move(e); });
  await R.mode(mode);
  return R;
}

// the laser's points as small squares of a fixed size on the screen, coloured by height; hidden where the ground drawn before them stands nearer by more than 25 cm
async function laserDots(ctx, app) {
  const all = await ctx.standin.points(), P = all.filter((v, i) => all[i - (i % 3) + 1] > ctx.place.sea + 0.1), n = P.length / 3, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
  const at = new THREE.InstancedBufferAttribute(P, 3); g.setAttribute('at', at);
  const m = new THREE.MeshBasicNodeMaterial({ depthWrite: false, side: THREE.DoubleSide }), p = instancedBufferAttribute(at), size = uniform(1.4), px = uniform(new THREE.Vector2(1, 1));
  m.vertexNode = Fn(() => { const v = cameraViewMatrix.mul(vec4(p, 1)).toVar(), l = v.xyz.length(); v.xyz.mulAssign(float(1).sub(float(0.25).div(l))); const c = cameraProjectionMatrix.mul(v).toVar(); return vec4(c.xy.add(positionGeometry.xy.mul(size).mul(px).mul(c.w)), c.z, c.w); })();
  const h = p.y.add(1).div(8).clamp(0, 1); m.colorNode = mix(mix(vec3(0.05, 0.1, 1.6), vec3(0.05, 1.4, 0.5), h.mul(2).clamp(0, 1)), vec3(1.8, 0.7, 0.05), h.mul(2).sub(1).clamp(0, 1));
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 50; app.scene.add(mesh); const s = new THREE.Vector2();
  app.onFrame(() => { app.renderer.getDrawingBufferSize(s); px.value.set(2 / s.x, 2 / s.y); });
  return mesh;
}
