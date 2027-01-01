// The page's shell: the renderer, the picture's way to the screen (the scene in linear light, the one tone curve, FXAA, a dither before the canvas's 8 bits), the frame loop
// and the resolution that follows the frame time.
//   const app = await createApp(params) -> { renderer, scene, camera, params, onFrame(fn(dt), first), start(), draw(), prepare(object), setSize(w, h), lookThrough(fn), scenePass, U }
//   app.lookThrough(fn)   the review's: fn({ page }) -> vec4 node, already encoded for the screen, in place of the page's own picture (null: the page's)
// URL: ?scale=<pixel ratio> (else the screen's own, 1.5 at most, brought down when pictures come slowly); ?nofxaa; ?crisp=<0 to 1>; ?gputime (the card's own timers, for tools/time.mjs); ?pictures=16 (as on a device whose shaders read no more than that)
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, Break, pass, vec4, vec3, vec2, ivec2, float, int, uniform, select, step, smoothstep, mix, min, max, clamp, screenCoordinate, screenSize, interleavedGradientNoise, convertToTexture, pow, log, dot } from 'three/tsl';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { toneNode, encodeNode, decodeNode, contrastNode } from '../shared/tone-node.js';
import place from '../shared/place.json' with { type: 'json' };
import { createClock, createRatio } from './ratio.js';

export async function createApp(params) {
  // (more pictures read in one shader than WebGPU's usual 16, where the card has them)
  const adapter = await navigator.gpu?.requestAdapter?.(); if (!adapter) throw Object.assign(new Error('no WebGPU'), { say: 'This place is drawn with WebGPU, which this browser does not have. It opens in a current Chrome or Edge.' });
  const pictures = Math.min(adapter.limits.maxSampledTexturesPerShaderStage ?? 16, +(params.get('pictures') ?? 32));
  const renderer = new THREE.WebGPURenderer({ antialias: false, reversedDepthBuffer: true, trackTimestamp: params.has('gputime'), ...(pictures > 16 ? { requiredLimits: { maxSampledTexturesPerShaderStage: pictures } } : {}) });
  await renderer.init();
  renderer.setPixelRatio(params.has('scale') ? +params.get('scale') : Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.NoToneMapping;
  document.body.prepend(renderer.domElement);
  // (what looks at the picture behind it, sea and pools, has three.js copy that picture; when it is made ready between two pictures there is none, and three.js would try the canvas: "formats do not match")
  const copy = renderer.copyFramebufferToTexture; renderer.copyFramebufferToTexture = (...a) => { if (renderer._currentRenderContext?.renderTarget) copy.apply(renderer, a); };
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.08, 40000);

  const post = new THREE.RenderPipeline(renderer); post.outputColorTransform = false;
  const scenePass = pass(scene, camera, { samples: 0 }); scenePass.renderTarget.depthTexture.type = THREE.FloatType;   // (three.js would set this at the first picture only, too late for prepare())
  // A copy is always made in the scene picture's own format, never in the canvas's. Without this, one reckoning or picture that fails half way (three.js r0.187 then leaves nodeFrame.renderId standing) has every copy that is made while a program is built come out in
  // the canvas's format for good: nothing can be copied into it, and the ground in the rain stays black until the page is loaded again. (All that reads such a copy is drawn into the scene's picture: soaked, sea and pools.)
  const kept = renderer._textures, make = kept.updateTexture; kept.updateTexture = function (t, o = {}) { if (t.isFramebufferTexture && !o.renderTarget) { const to = scenePass.renderTarget; if (!renderer.backend.get(to.texture).format) this.updateRenderTarget(to); o.renderTarget = to; } return make.call(this, t, o); };
  const sc = screenCoordinate.xy, dither = interleavedGradientNoise(sc).add(interleavedGradientNoise(sc.add(vec2(47.3, 13.7)))).sub(1).div(255);
  // FXAA looks at what the eye sees: the encoded picture. It smooths only along the water's brim and where one thing stands before another, found by the depth (which, stored as one over the distance, runs straight across any flat
  // face): within a face the pictures are filtered already, and FXAA would take a third of the granite's grain away. Water writes .5 as its alpha: it is drawn with several lines of sight to a point as it
  // is, so points that have water all round them stay as they are; buildings write .9 and are smoothed all over, for they have edges between a wall in the sun and one in the shade. U.crisp: the slight sharpening a telephone gives its pictures, never past what stands beside a point.
  // The water is looked at along a few thin lines to a point, a camera's point takes in all the light that falls on its area. So that the far sea is not grain from point to point, a point of water takes U.lens of the mean of the four beside
  // it; and as the phone lifts the contrast of small things, it then moves away from what lies some points farther out by U.local. Measured on 3150's foam-free sea: likeness to the point beside and below, and the spread of the brightness.
  // (U.held: that root: .5, and 1 under clouds, where a phone has no bright sky to hold back; place/daylight.js)
  // U.open: how far the eyes are open (place/exposure.js). Sky, far shore and sea take the root of it (sky and far shore the whole, once U.sky is 1: the seen sky is there, place/sky.js show), all else the whole; where one sees the bottom through the water, what lies between, so that no line runs along the shore. (alpha: 1 land, .9 a
  // building, .98 foam, .5 water and up to .7 the more the clearer it is. three.js r0.187: a function, for U and the pictures are made below)
  // (A building's wall in the sun is held back, as the phone holds it back: its white stands at 236 in 3177, taken with the eyes wide open for the shade beside it, and at 240 here with them as at the start. So from a brightness of .25 (white in the shade
  // before the eyes open: .16, measured) to 1.1 (white in the sun: 1.05) it takes less and less of an opening, down to a fifth of its power; slow enough that brighter always stays brighter.)
  // U.land: the land's own share of brightness by the place one stands at (shell/lift.js): on what lies on the ground and, through water, on as much of the bottom as one sees. (alpha .94: the lighthouse's steps, a building in all else)
  const landed = (a, z) => mix(1, U.land, step(0.99, a).mul(step(0.08 / 4400, z)).add(step(0.92, a).mul(step(a, 0.95))).add(a.sub(0.5).div(0.2).clamp(0, 1).mul(step(a, 0.75))));
  let deep = null; const depthHere = () => (deep ??= depth.load(ivec2(screenCoordinate.xy)).r);   // (read once for all that ask)
  const opened = () => { const a = scenePicture.a, z = depthHere(), whole = select(a.greaterThan(0.99).or(a.greaterThan(0.8).and(a.lessThan(0.95))), 1, a.sub(0.5).div(0.2).clamp(0, 1).mul(step(a, 0.75))); const built = step(0.8, a).mul(step(a, 0.95)), sunlit = smoothstep(Math.log(0.25), Math.log(1.1), log(max(dot(scenePicture.rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-4)));
    return pow(U.open, mix(U.held, 1, whole.mul(mix(U.sky.mul(step(0.99, a)), 1, step(0.08 / 4400, z)))).mul(select(U.open.greaterThan(1), built.mul(sunlit).mul(0.8).oneMinus(), 1))).mul(landed(a, z)); };
  // U.curve: the picture's contrast (shared/tone.js, contrast), on the land and what is built. The sky and the far shore stay out of it (U.skyCurve): they are photographs already, taken back through the curve alone, and with it they went away from them.
  // So does the water, whose tones were matched to the photographs without it: foam wholly, the sea as far as it hides the bottom, the pools' own sheet too (place/pools.js: alpha 1 on the rock down to .992 where all is water).
  const curved = c => { const a = scenePicture.a, near = step(0.08 / 4400, depthHere()), share = select(a.greaterThan(0.99), a.sub(0.992).div(0.008), select(a.greaterThan(0.95), 0, a.sub(0.5).div(0.2))).clamp(0, 1); return contrastNode(c, place.contrast, U.curve.mul(select(a.greaterThan(0.99).and(near.lessThan(0.5)), U.skyCurve, share))); };
  const U = { held: uniform(0.5), crisp: uniform(+(params.get('crisp') ?? 0)), lens: uniform(+(params.get('lens') ?? 0.4)), local: uniform(+(params.get('local') ?? 0.2)), open: uniform(1), land: uniform(1), sky: uniform(0), curve: uniform(params.get('curve') === '0' ? 0 : place.contrast.more), skyCurve: uniform(0) }, scenePicture = scenePass.getTextureNode('output'), depth = scenePass.getTextureNode('depth'), encoded = convertToTexture(vec4(encodeNode(toneNode(curved(scenePicture.rgb.mul(opened())))), scenePicture.a), null, null, { depthBuffer: false }), smoothed = params.has('nofxaa') ? encoded : fxaa(encoded);
  // A roof's or a ledge's outline against the sky, and the horizon when the picture is not held level, is one long clean step, and FXAA rounds off only the ends of its stairs. There the run is followed both ways, REACH points at most, and every point
  // beside it takes as much of the point across as lies beyond the straight line through the middles of the run's two ends: the outline as it is, drawn with all its shades. (A stair no longer than a point: an eighth.)
  const REACH = 28, SKY = 0.08 / 4400, rim = ivec2(screenSize).sub(1), solid = (z, a) => max(step(SKY, z), step(a, 0.75)), kind = q => { const p = q.clamp(ivec2(0), rim).toVar(); return solid(depth.load(p).r, encoded.load(p).a); };   // (0: the sky and the far shore before it)
  const area = (x, L) => { const a = float(0.5).sub(x.div(L)).toVar(), b = a.sub(L.reciprocal()).toVar(); return select(a.lessThanEqual(0), 0, select(b.greaterThanEqual(0), a.add(b).mul(0.5), a.mul(a).mul(L).mul(0.5))); };
  const beyond = (at, own, across) => {
    const [u, v] = [1, -1].map(way => {
      const n = float(0).toVar(), into = float(0).toVar();
      Loop({ start: int(1), end: int(REACH), type: 'int', condition: '<=' }, ({ i }) => {
        const q = at.add(ivec2(across[1], across[0]).mul(i.mul(way))).toVar(), a = kind(q).toVar(), b = kind(q.add(ivec2(...across))).toVar();
        If(a.notEqual(own).or(b.equal(own)), () => { into.assign(select(a.notEqual(own).and(b.notEqual(own)), 1, 0)); Break(); }); n.addAssign(1);
      });
      return { n, into };
    }), L = u.n.add(v.n).add(1).toVar();
    return u.into.mul(area(u.n, L)).add(v.into.mul(area(v.n, L)));
  };
  const page = Fn(() => {
    const at = ivec2(sc).toVar(), near = (x, y) => encoded.load(at.add(ivec2(x, y)).clamp(ivec2(0), rim)), c = near(0, 0).toVar(), beside = [near(1, 0), near(-1, 0), near(0, 1), near(0, -1)].map(n => n.toVar());
    const far = (x, y) => depth.load(at.add(ivec2(x, y)).clamp(ivec2(0), rim)).r, d = far(0, 0).toVar(), [r, l, b, t] = [far(1, 0), far(-1, 0), far(0, 1), far(0, -1)].map(n => n.toVar());
    const edge = smoothstep(0.004, 0.012, max(r.add(l).sub(d.mul(2)).abs(), b.add(t).sub(d.mul(2)).abs()).div(max(max(max(r, l), max(b, t)), max(d, 1e-9))));
    const most = step(0.75, beside.reduce((m, n) => max(m, n.a), c.a)), least = step(0.75, beside.reduce((m, n) => min(m, n.a), c.a)), brim = most.mul(least.oneMinus()), built = step(0.8, c.a).mul(step(c.a, 0.95)), p = mix(c.rgb, smoothed.rgb, max(max(edge, brim), built).mul(most)).toVar(), mean = beside.reduce((m, n) => m.add(n.rgb), vec3(0)).mul(0.25);
    const own = solid(d, c.a).toVar(), other = [r, l, b, t].map((z, i) => solid(z, beside[i].a).notEqual(own));
    If(most.greaterThan(0).and(other[0].or(other[1]).or(other[2]).or(other[3])), () => {
      const light = decodeNode(c.rgb).toVar(), sum = light.toVar();
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach((across, i) => If(other[i], () => { sum.addAssign(decodeNode(beside[i].rgb).sub(light).mul(beyond(at, own, across))); }));
      p.assign(encodeNode(sum));
    });
    If(most.lessThan(0.5), () => {
      const water = mix(p, mean, U.lens).toVar(), out = [[6, 1], [-6, -1], [2, -3], [-2, 3]].reduce((m, [x, y]) => { const n = near(x, y).toVar(); return m.add(select(n.a.lessThan(0.75), n.rgb, water)); }, vec3(0)).mul(0.25);
      p.assign(water.add(water.sub(out).mul(U.local)));
    });
    return vec4(clamp(p.add(p.sub(mean).mul(U.crisp)), beside.reduce((m, n) => min(m, n.rgb), p), beside.reduce((m, n) => max(m, n.rgb), p)), 1);
  })();
  const app = {
    renderer, scene, camera, params, pictures, post, scenePass, U, hooks: [], fixed: null, time: 0,
    lookThrough(fn) { const n = fn ? fn({ page: page.rgb }) : page; post.outputNode = vec4(n.rgb.add(dither), 1); post.needsUpdate = true; },
    // (first: before all the others, for what moves the camera: the rest is worked out for where the eyes are in this picture)
    onFrame(fn, first = false) { first ? app.hooks.unshift(fn) : app.hooks.push(fn); return fn; },
    /** The picture's size in CSS pixels; the camera's shape follows it. */
    setSize(w, h) { renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); },
    draw() { renderer.setRenderTarget(null); renderer.setMRT(null); post.render(); app.drawn = true; },   // (three.js r0.187: a compileAsync under way leaves its own target set between its steps)
    /** The last pass's program, built beside everything else: to be called while the scene is still empty (its picture is drawn on the way). { asked, done }: when the card's compiler has it (only then may another prepare() begin: three.js
     *  keeps one state for all that is built ahead; prepare() waits for it by itself), when it is ready. */
    ahead() {
      // (as RenderPipeline.render() sets things up; a full-screen pass has its corners' program only while it draws)
      const quad = post._quadMesh, was = renderer.outputColorSpace; post._update(); quad.render({ render: q => { q.corners = q.material.vertexNode; } }); quad.material.vertexNode = quad.corners;
      renderer.outputColorSpace = THREE.ColorManagement.workingColorSpace; const P = renderer._pipelines, ask = P.getForRender;
      const asked = new Promise(ok => { P.getForRender = function (o, ...a) { const r = ask.call(this, o, ...a); if (o.object === quad) { delete P.getForRender; setTimeout(ok, 0); } return r; }; });
      const done = renderer.compileAsync(quad, quad.camera).finally(() => { renderer.outputColorSpace = was; }); inTurn(() => Promise.race([asked, done.catch(() => {})])); return { asked, done };
    },
    /** The programs for things that are not in the scene yet, built beside the running pictures, for the scene's own target; put the things in after that. May be called while others are still at it: one after the other, in the order they came,
     *  and with soon before all that still wait: somebody has asked for it (two at once take three.js's one state from each other, and the page does not start; tools/together.mjs). */
    /** The same for a picture that is painted over a whole target of its own (a QuadMesh). A full-screen pass has its corners' program only while it draws, so it is kept. Painted once after that, into a target of the same kind, it is ready for good. */
    prepareQuad(quad, target, soon = false) {
      return inTurn(async () => { const m = quad.material; quad.render({ render: q => { q.corners = q.material.vertexNode; } }); m.vertexNode = quad.corners; const was = renderer.getRenderTarget(), mrt = renderer.getMRT(); renderer.setMRT(null); renderer.setRenderTarget(target); const built = renderer.compileAsync(quad, quad.camera); renderer.setRenderTarget(was); renderer.setMRT(mrt); await built; }, soon);
    },
    prepare(object, soon = false) { return inTurn(() => ready(object), soon); },
  };
  const jobs = []; let building = false; const work = async () => { if (building) return; building = true; await null; for (let j; (j = jobs.shift());) try { j.ok(await j.fn()); } catch (e) { j.no(e); } finally { await null; await null; } building = false; };   // (whoever waited for it goes on before the next begins)
  const inTurn = (fn, soon = false) => new Promise((ok, no) => { const i = soon ? jobs.findIndex(j => !j.soon) : -1, j = { fn, soon, ok, no }; if (i < 0) jobs.push(j); else jobs.splice(i, 0, j); work(); });
  const ready = async object => {
    const culled = [], was = renderer.getRenderTarget(), mrt = renderer.getMRT(); object.traverse(o => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    renderer.setRenderTarget(scenePass.renderTarget); renderer.setMRT(scenePass._mrt ?? null); await renderer.compileAsync(object, camera, scene); renderer.setRenderTarget(was); renderer.setMRT(mrt); for (const o of culled) o.frustumCulled = true;
  };
  app.lookThrough(null);
  addEventListener('resize', () => { if (!app.fixed) app.setSize(innerWidth, innerHeight); });
  const ratio = app.resolution = createRatio({ most: renderer.getPixelRatio(), on: !params.has('scale') }), clock = createClock(() => renderer.backend.device.queue.onSubmittedWorkDone()), stood = new THREE.Vector3();
  let last = performance.now();
  /** Everything moved on by the time that has passed (or by dt, s), and the picture drawn. */
  app.frame = async (now = performance.now(), dt = Math.min(0.1, (now - last) / 1000)) => {
    const ms = now - last; last = now; const was = renderer.getPixelRatio(), r = ratio.picture(ms, was); if (r !== was) renderer.setPixelRatio(r); if (ratio.on) { if (stood.distanceTo(camera.position) > 4) { stood.copy(camera.position); ratio.moved(); } clock.begin(); }
    app.time += dt; for (const fn of app.hooks) await fn(dt, app.time); app.draw(); if (ratio.on) clock.end(ms => ratio.card(ms, r)); ratio.drawn();
  };
  let busy = false;
  app.start = () => { last = performance.now(); ratio.begin(renderer.getPixelRatio()); return renderer.setAnimationLoop(async now => { if (busy) return; busy = true; try { await app.frame(now); } finally { busy = false; } }); };   // (the wait under the still was no picture's time)
  return app;
}
