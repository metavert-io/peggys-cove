// What the weather does to that morning's light: sun, sky and bounce on the land, the sea's own numbers of light, what holds the morning in its picture (far shore, the view from the landing, one pool's bottom), the eyes, and the haze that rain and mist lay over the distance.
//   createDaylight(ctx) -> { ready(), step() }     after sky, far shore and sea are made; ready(): its programs are built (with place/clouds.js), from then on it follows by itself
// Nearly all of it is numbers: every material multiplies its colour with ctx.light's uniforms. At a clear sky each of them has its own number back, bit for bit, and what is drawn here is not visible: the page is what it was.
// Two things need a program of their own, swapped in with the first cloud: the far shore's strips (the sky over the hills is in the photograph), and the haze, one layer over the finished land before pools and sea are drawn. The sea has a haze of its own (sea.js, U.haze) and gets the same law.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, uniform, texture, uv, dot, cross, exp, max, mix, min, normalize, length, pow, smoothstep, step, screenUV, positionWorld, positionGeometry, cameraPosition, cameraProjectionMatrixInverse, cameraWorldMatrix } from 'three/tsl';
import { daylight, WHITE } from '../shared/clouds.js';

const MIST = 7e-4, STRIP = 8000, LAMP = { at: [1.93, 22.4, 5.21], wide: 0.055, high: 0.17 }, HILLS = [0.047, 0.078, 0.137], PAINT = 0.42, RED = 0.58;   // (MIST: what mist takes beside the drops at full rain, 1/m, chosen; STRIP: from so far on it is the far strip, which hazes itself, m; LAMP: the light burns red on a grey day, two bright spots one over the other: its place and half sizes, m, MEASURED on 8009; whether it goes on and off cannot be told from a photograph: it stays on; HILLS: the far hills of 8009, page units, MEASURED. PAINT: under the morning's sun the tower asked for 2.5 times its light, place.json, paint; in 8009 for .42 of that, and its red for another .42 of it, MEASURED: RED is what goes)
export function createDaylight(ctx) {
  const { app, light: L, place, weather, clouds, sky, sea, far } = ctx, W = weather.U, S = sea?.U, set = (u, v) => (u.value.isColor ? u.value.setRGB(...v, THREE.LinearSRGBColorSpace) : u.value.isVector3 ? u.value.set(...v) : (u.value = v));
  const list = v => (v.isColor ? [v.r, v.g, v.b] : v.isVector3 ? [v.x, v.y, v.z] : v), was = u => list(u.value), mix_ = (a, b, t) => a + (b - a) * t;
  // (the sea's: deep, green, milk, aired, offing: light that came back out of the water, so as much more or less as falls on it; skylight, glare: what lies on its foam. mirror, outside, towards, pale, most: how that morning's sky map had to be turned for its mirror
  //  in the water, which a grey sky does not need: chosen so that the sea has the hue of the sky over it, as in 8009, 8010 and 7995: ln(red/blue) of the picture -.20 to -.29 against the sky's -.23 to -.27, MEASURED)
  const own = S && Object.fromEntries(['deep', 'green', 'milk', 'aired', 'offing', 'skylight', 'glare', 'mirror', 'outside', 'towards', 'most', 'haze', 'gloom'].map(k => [k, was(S[k])])), pale = S?.pale.value.w, GREY = { mirror: [1.6, 1.56, 1.43], outside: [1, 1, 1], towards: 1, most: [1.2, 1.25, 1.4], pale: 1.1, gloom: 0.6 };
  const TINT = { deep: 1, green: 1, aired: 1, offing: 1, milk: 0.7 }, NEAR = [0.52, 1, 1.78], lum = v => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2], tinted = own && Object.fromEntries(Object.keys(TINT).map(k => [k, own[k].map((v, i) => [v, mix_(v, NEAR[i] * lum(own[k]) / lum(NEAR), TINT[k])])]));
  let on = false, swaps = null; const haze = ctx.haze;
  const follow = () => {
    const clear = weather.clear; if (clear && !on) return; on = !clear; clouds.step();
    const c = clouds.there ? W.clouds.value : 0, th = W.thick.value, s = clouds.sunshine(), D = daylight(place, { clouds: c, thick: th }, s);
    set(L.sun, D.sun); D.from.forEach((k, i) => set(L.U[i], k)); set(L.sky, D.sky); set(L.bounce, D.bounce); set(L.day, D.day); L.photos.value = 1 - c; L.grey.value = c; L.paint.value = 1 - (1 - PAINT) * c; L.red.value = RED * c; if (S) S.heavy.value = c;
    // (eyes: how much the sun is still to be looked away from, and how bright a picture they take for the usual one: a grey day stays darker than a clear one, a rainy one more so; chosen)
    ctx.eyes.sun = s; ctx.eyes.day = 1 - 0.15 * c - 0.23 * th; app.U.held.value = 0.5 + 0.5 * c; app.U.sky.value = sky.shown() * (1 - c); app.U.curve.value = curve * (1 - 0.75 * th);
    haze.more.value = W.dims.value + MIST * th * th;
    if (S) {
      // (what comes back out of the water near by comes from the same light as what comes back from its foam: so much less or more of it as of that. And it has more of the far sea's hue: 1.26 to 1.35 of blue to one of green up to the rocks in 8009, MEASURED; TINT: how far each goes there; chosen. offing, the far sea's own, goes with them: left as blue as that morning's it lay as a band beyond a level line some 110 m off)
      for (const k in TINT) set(S[k], tinted[k].map(([v, to], i) => mix_(v, to, c) * mix_(1, D.under[i] * WHITE / (own.skylight[i] + own.glare[i] * (place.sun.dir[1] + S.wrap.value) / (1 + S.wrap.value)), c))); set(S.skylight, own.skylight.map((v, i) => mix_(v, D.under[i] * WHITE, c))); set(S.glare, own.glare.map(v => v * s));
      for (const k of ['mirror', 'outside', 'most']) set(S[k], own[k].map((v, i) => mix_(v, GREY[k][i], c))); S.towards.value = mix_(own.towards, GREY.towards, c); S.gloom.value = mix_(own.gloom, GREY.gloom, c); S.pale.value.w = mix_(pale, GREY.pale, c); S.haze.value = haze.more.value ? 1 / (1 / own.haze + haze.more.value) : own.haze;
    }
    swaps?.(c, haze.more.value);
  }, curve = app.U.curve.value;
  const air = d => sky.blurred(normalize(vec3(d.x, 0.01, d.z)), float(2));   // (as the sea's own haze has it, sea.js)
  const layer = () => {
    const depth = sea.copies.depth, m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    m.vertexNode = vec4(positionGeometry.xy, 0.5, 1); const out = Fn(() => {
      const z = depth.sample(screenUV).level(0).r.toVar(), q = cameraProjectionMatrixInverse.mul(vec4(screenUV.x.mul(2).sub(1), screenUV.y.oneMinus().mul(2).sub(1), max(z, 1e-7), 1)).toVar(), v = cameraWorldMatrix.mul(vec4(q.xyz.div(q.w), 0)).xyz.toVar(), off = length(v).toVar(), left = mix(float(1), exp(off.mul(haze.more).negate()), step(off, STRIP)).toVar();
      return vec4(air(v.div(off)).mul(left.oneMinus()), left);
    })(); m.colorNode = out.rgb; m.opacityNode = out.a;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 28.9; mesh.name = 'haze'; return mesh;
  };
  // the lamp: a small picture that always faces one, before the lens; its red halo is what a camera, and an eye, makes of a light so bright. Nothing but added light
  const lamp = () => {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), off = cameraPosition.sub(vec3(...LAMP.at)), p = positionGeometry.xy, far = length(off);
    const to = normalize(off), side = normalize(vec3(to.z, 0, to.x.negate())); m.positionNode = vec3(...LAMP.at).add(to.mul(0.25)).add(side.mul(p.x.mul(LAMP.high * 3))).add(cross(to, side).mul(p.y.mul(LAMP.high * 3)));
    m.colorNode = Fn(() => {
      const q = p.mul(LAMP.high * 3).toVar(), r = length(vec2(q.x.div(LAMP.wide), max(q.y.abs().sub(LAMP.high - LAMP.wide), 0).div(LAMP.wide))).toVar(), spots = exp(pow(length(vec2(q.x, q.y.abs().sub(LAMP.high * 0.7))).div(LAMP.wide * 0.6), 2).negate()), edge = smoothstep(0.6, 1, length(p)).oneMinus();
      return vec3(0.9, 0.035, 0.06).mul(exp(r.mul(r).mul(-0.8))).add(vec3(1.4, 0.75, 0.75).mul(spots)).add(vec3(0.16, 0.012, 0.018).mul(exp(length(q).div(LAMP.high).mul(-2.2))).mul(edge)).mul(smoothstep(0.25, 0.75, W.clouds)).mul(exp(far.mul(haze.more).negate()));
    })(); m.opacityNode = float(1);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); mesh.frustumCulled = false; mesh.renderOrder = 39.5; mesh.name = 'lamp'; return mesh;
  };
  const strips = () => (far?.strips ?? []).map(({ mesh, cut, picture, clear }) => {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), shown = texture(picture, uv());
    if (cut) { m.colorNode = Fn(() => clear().mul(mix(vec3(1), vec3(0.62, 0.72, 0.86), W.clouds)))(); m.opacityNode = shown.a; m.alphaTest = 0.5; }   // (hills in the sun: chosen beside the hills of 8009, nearer and so paler)
    else m.colorNode = Fn(() => {
      // (which part of the strip is sky: its brightness against the sky's higher up in the same column. The hills are 7 to 45 % darker than that, the sky down to them at most 5, the water begins at .224 of its height: MEASURED on the strip. The palest are a point high and lie in the haze: something in between, not a line)
      const Y = vec3(0.2126, 0.7152, 0.0722), high = dot(texture(picture, vec2(uv().x, 0.52)).rgb, Y).toVar(), k = dot(shown.rgb, Y).div(high).toVar(), sea = smoothstep(0.222, 0.232, uv().y).oneMinus().toVar(), land = max(smoothstep(0.85, 0.945, k).oneMinus(), sea).toVar();   // (sea: what lies under the strip's waterline)
      const d = normalize(positionWorld.sub(cameraPosition)).toVar(), was = clear().toVar(), hills = mix(vec3(...HILLS).mul(pow(k.div(0.74), 2).clamp(0.8, 2.4)), mix(air(d), vec3(0.11, 0.145, 0.19), 0.7), sea), left = exp(length(positionWorld.sub(cameraPosition)).mul(haze.more).negate());
      return mix(clouds.seen(d, was), mix(was, mix(air(d), hills, left), W.clouds), land);
    })();
    const twin = new THREE.Mesh(mesh.geometry, m); twin.frustumCulled = false; twin.renderOrder = mesh.renderOrder; twin.visible = false; return { mesh, twin };
  });
  let making = null; const make = async () => {
    const group = new THREE.Group(), pairs = strips(), veil = sea ? layer() : null, light = lamp(); group.add(light); for (const { twin } of pairs) group.add(twin); if (veil) group.add(veil); group.name = 'weather';
    for (const o of group.children) o.visible = true; await clouds.ready(); await app.prepare(group, ctx.weather.goal > 0); for (const o of group.children) o.visible = false; app.scene.add(group); const stood = pairs.map(p => p.mesh.visible);
    swaps = (c, more) => { pairs.forEach(({ mesh, twin }, i) => { mesh.visible = stood[i] && !c; twin.visible = stood[i] && !!c; }); if (veil) veil.visible = more > 0; light.visible = c > 0; }; ctx.parts && (ctx.parts.weather = [group]);
  };
  app.onFrame(follow);
  return { ready: () => (making ??= make()), step: follow };
}
