// Clouds over the photographed sky (place/weather.js: U.clouds covers it, U.thick makes a rain cloud of it): one deck on a shell round the Earth, so that its bands close up towards the horizon as in the photographs of 19 November 2024, thin places bright and
// thick ones dark and bluish, torn scraps drifting faster under it when it rains. Its numbers and where they are from: shared/clouds.js. Nothing of it exists before somebody asks for clouds, and nothing of it is drawn while there are none.
//   const clouds = createClouds(ctx, sky) -> { ready() -> a promise, seen(d, clear) -> vec3 node, horizon(d) -> vec3 node, sunshine() -> 0 to 1, sunward }
//   seen: the sky in the direction d with the clouds before `clear`, the clear sky's light there (a node);  ready(): made and its programs built; from then on it follows by itself
// The sky one looks at is worked out for every point in every picture. What mirrors the sky or is lit by it reads the small pictures of place/sky.js: these are painted anew by turns, one of them in every EVERY-th picture, from a copy of the clear one, and as they were when the clouds have gone.
import * as THREE from 'three/webgpu';
import { Fn, If, vec2, vec3, vec4, ivec2, float, texture, textureLoad, uv, uniform, normalize, max, min, mix, exp, sqrt, dot, smoothstep, positionWorld, cameraPosition, screenCoordinate } from 'three/tsl';
import { pieces, sunshine, N, LUMPS, ROLLS, WIND, HIGH, LOW, EARTH, DENSE, RIM, CLOSES, THICK, THIN } from '../shared/clouds.js';

const EVERY = 4;   // (chosen: the map 7 times a second, the dome as often)
export function createClouds(ctx, sky) {
  const { renderer, scene, camera } = ctx.app, W = ctx.weather.U, sun = vec3(...ctx.place.sun.dir); let tile = null, map = null, made = null, share = 1;
  const V = {
    deck: uniform(new THREE.Vector2(0.43, 0.5)), rain: uniform(new THREE.Vector2(0.226, 0.9)),   // (brightness of the deck's middle at the horizon, how much more overhead: light overcast (measured up to 17 degrees), rain cloud (chosen))
    spread: uniform(new THREE.Vector2(0.3, 0.2)), skew: uniform(new THREE.Vector2(0.05, 0.02)), // (of the logarithm: measured .25 with the air before it taken off; skew: the gaps are narrow and bright, the clouds broad and dark, as measured; rain: chosen)
    air: uniform(new THREE.Vector3(0.243, 0.307, 0.414)), clean: uniform(25),                    // (what lies at the horizon, measured; after how many km the air has taken 63 %, chosen so that the spread falls towards the horizon as measured)
    dim: uniform(new THREE.Vector2(0.72, 1.08)),                                                   // (how much of that light the air has under a rain cloud, at the horizon and more overhead: about as dark as the cloud itself, or the picture turns milky; chosen)
    fair: uniform(new THREE.Vector2(1, 0.46)), glow: uniform(0.45), scraps: uniform(0.32),      // (a single cloud: its rim in the sun, how much darker its belly; how much brighter the deck is round the sun; what the torn ones take: all chosen)
  };
  const high = uniform(HIGH), reach = (up, h) => { const r = up.mul(EARTH), q = h.mul(2 * EARTH).add(h.mul(h)); return q.div(r.add(sqrt(r.mul(r).add(q)))); };
  const at = (p, wide, long, cos, sin, pace) => { const q = p.sub(vec2(...WIND).mul(W.time.mul(pace))); return vec2(q.x.mul(cos).add(q.y.mul(sin)).div(wide), q.y.mul(cos).sub(q.x.mul(sin)).div(long)); };
  const seen = (dir, clear) => {
    const d = vec3(dir).toVar(), up = max(d.y, 0.003).toVar(), far = reach(up, high).toVar(), n = float(0).toVar(), fine = float(0).toVar(), on = T => d.xz.mul(high.div(max(d.y, 0).add(T))).toVar(), sum = (list, p) => list.reduce((s, { k, wide, long, share, cos, sin, pace }) => s.add(texture(map, at(p, wide, long, cos, sin, pace))['xyzw'[k]].mul(share)), float(0));
    // (the light deck's lumps give way to the rain cloud's broad fields: the one is read only while there is any of it)
    If(W.thick.lessThan(1), () => { const p = on(THICK); n.assign(sum(LUMPS, p)); fine.assign(texture(map, at(p, 1.7, 2.4, 0.98, 0.199, 1.1)).z); });
    const own = n.toVar(); If(W.thick.greaterThan(0), () => { n.assign(mix(n, sum(ROLLS, on(THIN)), W.thick)); });
    const deep = max(n.sub(W.clouds.mul(-2).add(1).mul(3.2)), 0).toVar(), hides = max(exp(deep.mul(deep).div(deep.add(RIM)).mul(-DENSE)).oneMinus(), smoothstep(CLOSES, 1, W.clouds)).toVar(), thin = n.negate().clamp(-2.6, 2.6).toVar();
    // (a lump is evenly dark over its belly and gets light quickly at its edge: chosen, so that middle and spread come out as measured)
    const lump = smoothstep(-0.8, 1.6, own.negate()).mul(2.5).sub(1.1).sub(own.clamp(-0.6, 2.2).mul(0.38)).sub(fine.mul(0.42)), lit = mix(lump, thin, W.thick).toVar();
    const round = exp(dot(d, sun).oneMinus().mul(-9)).mul(V.glow).mul(W.thick.oneMinus()), light = mix(V.deck.x.mul(up.mul(V.deck.y).add(1)), V.rain.x.mul(up.mul(V.rain.y).add(1)), W.thick).mul(round.add(1)).toVar();
    const deck = light.mul(exp(lit.mul(mix(V.spread.x, V.spread.y, W.thick)).add(lit.mul(lit).mul(mix(V.skew.x, V.skew.y, W.thick))))).toVar(), hue = mix(mix(vec3(0.81, 1, 1.35), vec3(0.86, 1, 1.19), smoothstep(-1.2, 1.4, lit)), vec3(0.9, 1, 1.13), W.thick.mul(0.8));
    const belly = exp(deep.mul(-0.8)).oneMinus().toVar(), one = V.fair.x.mul(belly.mul(V.fair.y).oneMinus()).mul(exp(thin.add(1.3).mul(0.11))).mul(mix(vec3(0.99, 1, 1.02), vec3(0.88, 1, 1.18), belly)), c = mix(one, deck.mul(hue), smoothstep(0.35, 1, W.clouds)).toVar();
    // (scraps: lower, so nearer and quicker, darker than the deck and only where the rain is)
    const q = d.xz.mul(float(LOW).div(max(d.y, 0).add(0.035))), low = texture(map, at(q, 5.5, 8, 0.8, 0.6, 1.5)).y.mul(0.75).add(texture(map, at(q, 2.2, 2.8, 0.62, -0.785, 1.7)).z.mul(0.5)).add(texture(map, at(q, 1.3, 1.3, 0.98, 0.2, 1.9)).w.mul(0.22)).toVar(); c.mulAssign(smoothstep(0.1, 1.1, low).mul(W.thick).mul(V.scraps).oneMinus());
    // the air before them, and the rain in it: a line of sight goes through as much of it as lies under the deck
    const air = V.air.mul(mix(float(1), up.mul(V.dim.y).add(V.dim.x), W.thick)).mul(mix(vec3(1), vec3(1.1, 1, 0.86), W.thick)); c.assign(mix(air, c, exp(far.div(V.clean).negate()).mul(exp(ctx.haze.more.mul(-20).div(up.add(0.03))))));
    return mix(clear.mul(W.thick.mul(0.35).oneMinus()), c, hides);   // (the last gaps before the rain: less light above them too, chosen; with thick at rest there are none)
  };
  const quads = [], paint = (target, m) => { const was = renderer.getRenderTarget(), mrt = renderer.getMRT(), quad = quads[0] ??= new THREE.QuadMesh(m); quad.material = m; renderer.setMRT(null); renderer.setRenderTarget(target); quad.render(renderer); renderer.setRenderTarget(was); renderer.setMRT(mrt); };
  const material = node => { const m = new THREE.NodeMaterial(); m.fragmentNode = Fn(node)(); return m; };
  const make = async () => {
    // (made in pieces of a few ms, one a picture: somebody may be walking already)
    const rest = () => new Promise(ok => setTimeout(ok, 8)), made4 = pieces(), half = new Uint16Array(N * N * 4), part = half.length / 8; let one; while (!(one = made4.next()).done) await rest();
    for (let i = 0; i < half.length; i += part) { for (let j = i; j < i + part; j++) half[j] = THREE.DataUtils.toHalfFloat(one.value[j]); await rest(); }
    tile = one.value; map = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType); Object.assign(map, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
    const { width: w, height: h } = sky.map, clear = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), point = () => ivec2(screenCoordinate.xy);
    paint(clear, material(() => textureLoad(sky.map.texture, point(), 0)));
    const cloudy = material(() => vec4(min(seen(sky.dirOf(uv()), textureLoad(clear.texture, point(), 0).rgb), vec3(8)), 1)), back = material(() => textureLoad(clear.texture, point(), 0)), dome = material(() => sky.domed(uv()));
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }); m.colorNode = Fn(() => { const d = normalize(positionWorld.sub(cameraPosition)).toVar(); return seen(d, sky.radiance(d)); })();
    const mesh = new THREE.Mesh(sky.mesh.geometry, m); mesh.frustumCulled = false; mesh.renderOrder = 20; mesh.name = 'clouds';
    // (the three paintings too, each once into a small spare target: built at the first cloud they cost one picture of 100 ms)
    const spare = [clear, sky.dome].map(t => new THREE.RenderTarget(8, 8, { type: t.texture.type, format: t.texture.format, depthBuffer: t.depthBuffer, generateMipmaps: false }));
    for (const [m, t] of [[cloudy, spare[0]], [back, spare[0]], [dome, spare[1]]]) { await ctx.app.prepareQuad(new THREE.QuadMesh(m), t, ctx.weather.goal > 0); await rest(); paint(t, m); await rest(); }
    for (const t of spare) t.dispose(); await ctx.app.prepare(mesh, ctx.weather.goal > 0); mesh.visible = false; scene.add(mesh); let turn = 0, on = false; const shown = sky.mesh.visible;
    made = { mesh, step() {
      const c = W.clouds.value; mesh.position.copy(camera.position);
      if (!c) { if (on) { on = false; mesh.visible = false; sky.mesh.visible = shown; paint(sky.map, back); paint(sky.dome, dome); } return; }
      if (!on) { on = true; turn = 1; mesh.visible = shown; sky.mesh.visible = false; paint(sky.map, cloudy); if (ctx.stop != null) paint(sky.dome, dome); return; }
      turn++; if (ctx.stop != null || turn % EVERY === 0) paint(sky.map, cloudy); if (ctx.stop != null || turn % EVERY === 2) paint(sky.dome, dome);
    } };
  };
  let making = null; const own = {
    V, seen, ready: () => (making ??= make()), get there() { return !!made; },
    /** The sun's own light that still comes, 0 to 1. */
    sunshine: () => share, step() { share = tile ? sunshine(tile, ctx.place.sun.dir, W.clouds.value, W.time.value) : 1; made?.step(); },
  };
  return own;
}
