// Rain in the air and where it strikes: drops drawn as a camera catches them, and the small splashes they throw up from rock, steps and walls.
//   const drops = createDrops(ctx) -> { group, U, ready(), update() }     (ctx.drops, made when the page is whole, when the weather is turned, or at once with ?rain; group.visible is false while it does not rain)
// How many drops there are, how large and how fast come from shared/rain.js (measured laws), the wind from ctx.weather.U.drift; all of it goes by the weather's own clock, so a still can be made again.
// While the shutter is open a drop passes over its own streak: from any one point of it, it is seen only for its own width out of the streak's length. So a streak is mostly what stands behind it, and as much light of its own as that share. A drop shows nearly all of the sky,
// upside down (Garg and Nayar 2007): bright before dark rock, nothing before the sky it is made of.
import * as THREE from 'three/webgpu';
import { Fn, If, int, uint, ivec2, vec2, vec3, vec4, float, uniform, instancedArray, instanceIndex, positionGeometry, varyingProperty, texture, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, max, mix, exp, log, hash, floor, fract, dot, cross, normalize, length, smoothstep, select, abs, sin, cos, step } from 'three/tsl';
import { spread, strikes } from '../shared/rain.js';
import { createShowers } from './showers.js';

const NEAR = [5, 5, 5], FAR = [16, 9, 16], FROM = 0.9, FARFROM = 1.7;   // (two boxes about the eye, m, which the drops leave on one side and enter on the other; the smallest drop drawn in each, mm: what is smaller is a thousandth of the light at a hand's breadth)
export function createDrops(ctx) {
  const { app, weather: W } = ctx, { renderer, scene } = app, lean = ctx.lean ?? 0, HITS = lean ? 4096 : 12288, MOST = lean ? [9000, 6000] : [24000, 20000];
  const U = { shift: uniform(new THREE.Vector3()), shutter: uniform(1 / 60), pixel: uniform(0.001), bright: uniform(3.2), size: uniform(2), many: uniform(new THREE.Vector2(1, 1)), light: uniform(1), gust: uniform(0.5), lens: uniform(new THREE.Vector2(0.003, 6)), hit: uniform(0.75), high: uniform(1), life: uniform(new THREE.Vector2(0.08, 0.04)), rate: uniform(0) };
  const L = { view: uniform(new THREE.Matrix4()), eye: uniform(new THREE.Vector3()), size: uniform(new THREE.Vector2(1, 1)), ok: uniform(0) };   // (the last picture, whose depth says where the ground is)
  // (shift: how far the wind has carried the drops, m; shutter: s, a phone's on a dark day; bright: how much more of a streak is seen than a camera would, which the eye's own quicker look at a drop makes up: chosen; size: how the larger drops grow fewer, 1/mm; many: each drawn one stands for so many;
  // gust: how unevenly the rain falls; lens: how wide its opening is and how far off it is sharp, m; hit, high: how white and how high the splashes are, life: how long one stands, from and how much longer at most, s: chosen)
  const T = W.U.time, chance = (a, b, s) => hash(uint(a).mul(2654435).add(uint(int(b)).mul(9176)).add(uint(s * 15487 + 11))), speed = D => float(9.65).sub(exp(D.mul(-0.6)).mul(10.3)).max(0.3), sky = ctx.light.sky;
  const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
  const over = () => new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });   // (the picture's alpha is a mark for shell/app.js: it stays)
  const group = new THREE.Group(); group.name = 'rain'; group.visible = false; const gone = vec4(0, 0, -9, 1);

  // Falling. Each has its place in the box by chance, another one every time it comes in again at the top.
  const falls = [[NEAR, FROM, 0], [FAR, FARFROM, NEAR[0] / 2]].map(([box, from, inner], k) => {
    const g = quad(), m = over(), uv = varyingProperty('vec2', `vFall${k}`), see = varyingProperty('vec2', `vSee${k}`), tone = varyingProperty('vec3', `vTone${k}`), B = vec3(...box), eye = cameraPosition, who = instanceIndex.add(k * 65536);
    m.vertexNode = Fn(() => {
      const D = float(from).sub(log(max(chance(who, 0, 1), 1e-3)).div(U.size)).min(5.5).toVar(), v = speed(D).toVar(), high = chance(who, 0, 2).add(v.mul(T).div(B.y)).toVar(), turn = floor(high).toVar();
      // (the box goes with the eye, but the drops hang in the world: only where they come round again goes with it)
      const at = vec3(chance(who, turn, 3), fract(high).oneMinus(), chance(who, turn, 4)).mul(B).add(vec3(U.shift.x, 0, U.shift.z)).toVar(), P = fract(at.sub(eye).div(B).add(0.5)).sub(0.5).mul(B).add(eye).toVar();
      const way = vec3(W.U.drift.x, v.negate(), W.U.drift.z).toVar(), to = P.sub(eye).toVar(), far = length(to).toVar(), V = to.div(far).toVar(), flat = way.sub(V.mul(dot(way, V))).toVar(), run = length(flat).max(0.05).toVar(), side = normalize(cross(flat.div(run), V)).toVar();
      // (the lens looks at the rock some metres off: a drop close before it is a wide, faint smear, the same light over all of the blur)
      const d = D.mul(0.001).toVar(), blur = far.div(U.lens.y).oneMinus().max(0).mul(U.lens.x).toVar(), wide = max(d.add(blur), far.mul(U.pixel)).toVar(), long = run.mul(U.shutter).add(wide).toVar();
      // (the rain falls in veils some steps wide, which the wind drives along)
      const q = P.xz.sub(U.shift.xz).toVar(), veil = sin(q.x.mul(0.9).add(sin(q.y.mul(0.53)).mul(2))).mul(sin(q.y.mul(0.71).sub(q.x.mul(0.31)))).mul(U.gust).add(1);
      const level = length(to.xz).toVar(), edge = smoothstep(box[0] * 0.5, box[0] * 0.36, level).mul(inner ? smoothstep(inner * 0.72, inner, level) : smoothstep(0.6, 1.5, far));
      // (looked at along its fall a drop is no dash but a dot: the shorter its streak against its width, and the steeper one looks along it, the less there is of it)
      const along = smoothstep(1.5, 7, run.mul(U.shutter).div(d.add(blur))).mul(smoothstep(0.1, 0.65, run.div(length(way)))).mul(0.92).add(0.08);
      const share = d.div(run.mul(U.shutter).add(d)).mul(along).mul(d.div(wide)).mul(U.bright).mul(k ? U.many.y : U.many.x).mul(veil).mul(edge).min(0.4).toVar();
      // (a smear wider than four picture points is half as strong, and half of them are not there at all: on a lens they would be scratches. Before the sky a drop has nearly the light of what it hides)
      const smear = smoothstep(3, 5, wide.div(far.mul(U.pixel))).toVar(); share.mulAssign(mix(float(1), step(0.5, chance(who, turn, 15)).mul(0.5), smear));
      uv.assign(positionGeometry.xy); see.assign(vec2(share, blur.div(wide))); tone.assign(mix(sky.mul(U.light), ctx.sky.blurred(normalize(vec3(V.x, V.y.max(0.03), V.z)), float(3)).mul(1.15), smoothstep(-0.03, 0.03, V.y).mul(0.65)));
      const w = P.add(side.mul(positionGeometry.x.mul(wide).mul(0.5))).add(flat.div(run).mul(positionGeometry.y.mul(long).mul(0.5)));
      return select(share.greaterThan(0.0012), cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(w, 1)), gone);
    })();
    m.colorNode = Fn(() => vec4(tone, see.x.mul(smoothstep(1, 0.8, abs(uv.y))).mul(mix(smoothstep(1.02, 0.4, abs(uv.x)).mul(0.45).add(0.6), smoothstep(1, 0, abs(uv.x)).mul(2), see.y))))();
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 33; mesh.name = k ? 'rain far' : 'rain near'; group.add(mesh); return { g, volume: box[0] * box[1] * box[2], from, most: MOST[k] };
  });

  // Striking. HITS places, each for a twentieth or a tenth of a second and then somewhere else: a point of the last picture taken by chance, the ground found through its depth, and kept there in the world. It is taken only as often as drops fall on so much ground as such a point stands for:
  // so near by there are as many as in nature, and farther off, where one is smaller than a point, as many as there are places.
  const seat = instancedArray(HITS, 'vec4'), kind = instancedArray(HITS, 'vec4'), depthMap = app.scenePass.renderTarget.depthTexture, picture = app.scenePass.renderTarget.texture;   // (seat: where, and which turn it is | kind: which way the ground faces, how large the drop, mm; 0: none)
  const lifeOf = who => chance(who, 0, 5).mul(U.life.y).add(U.life.x);
  const born = Fn(() => {
    const who = instanceIndex, life = lifeOf(who).toVar(), turn = floor(T.div(life).add(chance(who, 0, 6))).toVar(), old = seat.element(who).toVar();
    If(old.w.notEqual(turn).or(L.ok.lessThan(0.5)), () => {
      const uv = vec2(chance(who, turn, 7), chance(who, turn, 8)).toVar(), size = L.size, px = ivec2(uv.mul(size)).clamp(ivec2(1), ivec2(size).sub(2)).toVar(), deep = (x, y) => texture(depthMap).load(px.add(ivec2(x, y))).r, at = (x, y) => { const s = vec2(px.add(ivec2(x, y))).add(0.5).div(size), q = L.view.mul(vec4(s.x.mul(2).sub(1), s.y.oneMinus().mul(2).sub(1), deep(x, y), 1)).toVar(); return q.xyz.div(q.w); };
      const D = float(0).toVar(), N = vec3(0, 1, 0).toVar(), P = vec3(0).toVar();
      If(L.ok.greaterThan(0.5).and(deep(0, 0).greaterThan(0.08 / 60)), () => {
        P.assign(at(0, 0)); const mark = texture(picture).load(px).a.toVar(), side = (x, y) => { const p = at(x, y).sub(P).toVar(), q = P.sub(at(-x, -y)).toVar(); return select(dot(p, p).lessThan(dot(q, q)), p, q); };
        const to = P.sub(L.eye).toVar(), far = length(to).toVar(), V = to.div(far).toVar(); N.assign(normalize(cross(side(0, 1), side(1, 0)))); N.assign(N.mul(select(dot(N, V).greaterThan(0), float(-1), float(1))));
        const way = normalize(vec3(W.U.drift.x, -6.5, W.U.drift.z)), covers = far.mul(U.pixel).pow(2).div(max(dot(N, V).negate(), 0.06)).mul(size.x).mul(size.y), falls = dot(way, N).negate().max(0).div(way.y.negate()).mul(U.rate), share = falls.mul(covers).mul(life).div(HITS);
        // (water has rings instead, and only from the large drops a small jet: the sea's mark is under .75, pools' and puddles' goes from 1 down to .992; the sea's foam, .98, swallows them)
        const dry = mark.greaterThan(0.996).or(mark.greaterThan(0.85).and(mark.lessThan(0.96))), open = mark.lessThan(0.75).or(mark.greaterThan(0.99));
        If(chance(who, turn, 9).lessThan(share).and(dry.or(open)), () => { D.assign(float(1).sub(log(max(chance(who, turn, 10), 1e-3)).div(U.size)).min(5)); If(dry.not(), () => { D.assign(select(D.greaterThan(2.8), D.negate(), float(0))); N.assign(vec3(0, 1, 0)); }); });
      });
      seat.element(who).assign(vec4(P, turn)); kind.element(who).assign(vec4(N, D));
    });
  })().compute(HITS);
  const hitG = quad(), hitM = over(), huv = varyingProperty('vec2', 'vHit'), hold = varyingProperty('vec3', 'vHold'), seed = varyingProperty('vec3', 'vSeed'); hitG.instanceCount = HITS;
  hitM.vertexNode = Fn(() => {
    const who = instanceIndex, s = seat.element(who).toVar(), k = kind.element(who).toVar(), age = T.div(lifeOf(who)).add(chance(who, 0, 6)).sub(s.w).toVar(), to = s.xyz.sub(cameraPosition).toVar(), far = length(to).toVar(), V = to.div(far).toVar(), point = far.mul(U.pixel).toVar();
    // (as high as ten drops, or somewhat more or less: chosen after how drops burst on wet stone; it is drawn on a card that faces the eye, `flat`: how much from above one looks at it)
    const jet = k.w.lessThan(0), big = abs(k.w).toVar();
    // (far off, where it would be smaller than a few points, it is drawn that large and as much fainter: many of them together are a pale shimmer over the rock and no dots. A small drop's is hardly seen even near by)
    const true_ = big.mul(0.0095).mul(U.high).mul(chance(who, s.w, 12).mul(0.9).add(0.45)).toVar(), tall = max(true_, point.mul(3.2)).toVar(), up = normalize(k.xyz.mul(0.6).add(vec3(0, 0.6, 0))).toVar(), flat = dot(up, V).toVar(), high = normalize(up.sub(V.mul(flat)).add(vec3(0, 1e-4, 0))).toVar(), side = cross(high, V);
    huv.assign(vec2(positionGeometry.x.mul(1.25), positionGeometry.y.mul(1.05).add(0.25))); hold.assign(vec3(age, true_.div(tall).pow(1.5).mul(mix(0.3, 1, smoothstep(1, 3, big))).mul(smoothstep(0.25, 0.7, far)), point.div(tall))); seed.assign(vec3(chance(who, s.w, 13), chance(who, s.w, 14), abs(flat).clamp(0.08, 1)));
    const w = s.xyz.add(side.mul(huv.x.mul(tall).mul(select(jet, float(0.45), float(1))))).add(high.mul(huv.y.mul(tall))).sub(V.mul(tall.mul(0.5).add(0.008)));
    return select(big.greaterThan(0).and(age.greaterThanEqual(0)).and(age.lessThan(1)).and(hold.y.greaterThan(0.01)), cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(w, 1)), gone);
  })();
  hitM.colorNode = Fn(() => {
    const t = hold.x.toVar(), soft = hold.z.clamp(0.03, 0.7).toVar(), p = huv.toVar(), flat = seed.z, tall = flat.mul(flat).oneMinus().max(0).sqrt().toVar(), much = float(0).toVar();
    // Within a sixtieth of a second a droplet flies as far as the whole splash is high: what one sees, and what a camera sees, is no crown with pearls on it but a pale tuft, two to five unequal strokes and beads. Rings belong to standing water.
    // the strokes
    const place = (a, out, rise, t) => vec2(cos(a).mul(out).mul(t.mul(0.9).add(0.1)), sin(a).mul(out).mul(t.mul(0.9).add(0.1)).mul(flat).add(t.mul(rise).sub(t.mul(t).mul(rise.mul(0.55).add(0.7))).mul(tall)));
    for (let i = 0; i < 5; i++) { const a = fract(seed.x.mul(17.3 + i * 5.1).add(i * 0.37)).mul(6.283).toVar(), b = fract(seed.y.mul(23.7 + i * 7.9).add(i * 0.61)).toVar(), out = b.mul(0.7).add(0.35), rise = fract(b.mul(7.3)).mul(2).add(1.4), len = fract(b.mul(13.7)).mul(0.24).add(0.02), is = i < 2 ? float(1) : step(fract(seed.x.mul(41.3 + i * 11.7)), 0.55), from = place(a, out, rise, t.sub(len).max(0)).toVar(), way = place(a, out, rise, t).sub(from).toVar(), on = dot(p.sub(from), way).div(max(dot(way, way), 1e-4)).clamp(0, 1), r = fract(b.mul(5.1)).mul(0.03).add(0.018).toVar();
      much.assign(max(much, smoothstep(r.add(soft.mul(0.8)), 0, length(p.sub(from).sub(way.mul(on)))).mul(smoothstep(1, 0.7, t)).mul(r.mul(2).div(r.mul(2).add(soft.mul(0.5)))).mul(float(0.3).div(length(way).add(0.3))).mul(is).mul(b.mul(0.5).add(0.6)))); }
    // the tuft, which is all there is to see where the whole is only a few points high
    const c = p.sub(vec2(0, tall.mul(t.mul(0.5).add(0.1)))), tuft = exp(dot(c, c.mul(vec2(5, 7))).negate()).mul(smoothstep(0.8, 0, t)); much.assign(max(much, tuft.mul(mix(0.28, 0.8, smoothstep(0.16, 0.3, soft)))));
    return vec4(sky.mul(U.light), much.mul(hold.y).mul(U.hit).clamp(0, 1));
  })();
  const hits = new THREE.Mesh(hitG, hitM); hits.frustumCulled = false; hits.renderOrder = 32; hits.name = 'rain strikes'; group.add(hits);

  let showers = null, made = null, was = null; const size = new THREE.Vector2(), M = new THREE.Matrix4();
  const drops = {
    group, U, there: false,
    /** Builds the programs beside the running pictures; the rain is not shown before that. (What is not visible is left out when programs are built: so all of it is, until they are) */
    ready: () => (made ??= (async () => { await ctx.rings?.ready(); await renderer.compileComputeAsync(born); if (ctx.sea) { showers = createShowers(ctx, over); drops.showers = showers; group.add(showers.group); } const hidden = []; group.traverse(o => { if (!o.visible) { o.visible = true; hidden.push(o); } }); const built = app.prepare(group, ctx.weather.goal > 0); await built; for (const o of hidden) o.visible = false; scene.add(group); drops.there = true; })()),
    update() {
      if (!drops.there) return;   // (while its programs are built all of it has to stay visible)
      const R = W.now.rate, t = T.value, on = R > 0; if (group.visible !== on) group.visible = on; if (!on) { if (was !== null) showers?.update(0); was = null; L.ok.value = 0; return; }
      showers?.update(W.U.share.value);
      // (the wind's way is added up as the pictures go; after a jump of the clock it is what the wind of that second would have made of it, so that the same second is the same picture)
      const d = W.U.drift.value, dt = was === null ? Infinity : t - was; if (dt < 0 || dt > 0.3) U.shift.value.set(d.x * t, 0, d.z * t); else U.shift.value.addScaledVector(d, dt); was = t;
      const { much, slope } = spread(R), c = app.camera; U.size.value = slope; U.rate.value = strikes(R, 1); renderer.getDrawingBufferSize(size); U.pixel.value = 2 * Math.tan(c.fov * Math.PI / 360) / size.y;
      falls.forEach((f, i) => { const n = much / slope * Math.exp(-slope * f.from) * f.volume, drawn = Math.min(f.most, Math.ceil(n)); f.g.instanceCount = drawn; U.many.value.setComponent(i, Math.min(4, n / drawn)); });
      renderer.compute(born);
      // (what the next picture's strikes find the ground by: this picture's depth, and where the eye stood)
      c.updateMatrixWorld(); L.view.value.copy(c.matrixWorld).multiply(M.copy(c.projectionMatrixInverse)); L.eye.value.copy(c.position); L.size.value.copy(size); L.ok.value = 1;
    },
  };
  return drops;
}
