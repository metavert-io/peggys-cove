// The rock a wave has just left: water runs off it as a film, and it is dark until it dries. Laid over the land after the sea is drawn: tiles as large as the picture, which finds the ground again by its depth and has that depth itself, so the sea hides it where it stands before the rock. (Drawn between land and sea it cost half a millisecond more: the card had to put the picture down and take it up once more.)
//   createWet(ctx, water, foam, sky, shore, light) -> { mesh, U }     light: { glare, skylight }, uniforms of sea.js
// Where and how much: water.js's T.rock (how wet, how deep a film, m). Measured in the steadied videos 3121 to 3124 (2492 places a wave covered and left): after 1 s the rock is still 1.3 to 1.7 times as bright as before the next wave, after
// 2 s 1.0 to 1.4, after 3 to 4 s it has settled: so the film runs off with 1.4 s. It is still dark when the next wave comes, 20 s on at most; how long it takes to dry could not be seen (water.js's U.wet, chosen).
// The land's own colours hold the dark band by the sea already, up to some 1.3 m over calm water (granite.js): only above that does this make rock darker.
import * as THREE from 'three/webgpu';
import { Fn, If, Discard, vec2, vec3, vec4, float, uniform, positionGeometry, cameraPosition, cameraProjectionMatrixInverse, cameraWorldMatrix, screenUV, normalize, length, dot, cross, reflect, max, min, mix, clamp, smoothstep, texture, texture3D, select, step, screenSize } from 'three/tsl';

export function createWet(ctx, water, foam, sky, shore, light, depth) {
  const A = water.A, U = { dark: uniform(0.62), line: uniform(new THREE.Vector2(0.9, 1.4)), deep: uniform(0.007), slides: uniform(0.55), ripple: uniform(0.35), grain: uniform(0.45), strands: uniform(0.94), full: uniform(1.6), glint: uniform(0.05), soak: uniform(0.68), low: uniform(0.3), share: uniform(0.4), far: uniform(new THREE.Vector2(30, 20)) };   // (dark: what is left of dry rock's light; line: over calm water, m; deep: a film so deep covers all, m; soak: what is left of the rock's own light under it; low: the sky it mirrors stands at so much of the height a smooth face there would show, for of the rock's small faces those seen this flat mirror the sky lower down: share: how much of it: all three so that the slab in photograph 3120 comes out (grey: .056 .063 .072 in linear light at its far end; here .060 .060 .070 to .089 .084 .100. It was brown and deep blue at once, so violet. The land's own wet sheen, or the photograph's, lies under this film already: with all of the sky on top it was there twice); slides: how fast its tongues go down, m/s: chosen)
  // (the picture in TX x TY tiles, x and y from 0 to 1, z which corner: a tile in none of whose 16 places there is wet ground near by is left out. Whole, it cost .6 ms, nearly all for points with nothing to do)
  const TX = 64, TY = 36, corners = [], ids = []; for (let j = 0; j < TY; j++) for (let i = 0; i < TX; i++) { const k = corners.length / 3; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) corners.push(i, j, a + 2 * b); ids.push(k, k + 2, k + 1, k, k + 3, k + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners), 3)); g.setIndex(ids);
  const at = uv => { const q = cameraWorldMatrix.mul(cameraProjectionMatrixInverse.mul(vec4(uv.x.mul(2).sub(1), uv.y.oneMinus().mul(2).sub(1), depth.sample(uv).level(0).r, 1)).toVar()).toVar(); return q.xyz.div(q.w); };
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  m.vertexNode = Fn(() => {
    const some = float(0).toVar(), tile = positionGeometry.xy, corner = tile.add(vec2(positionGeometry.z.mod(2), positionGeometry.z.mul(0.5).floor())).div(vec2(TX, TY)).toVar();
    for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const P = at(tile.add(vec2((a + 0.5) / 4, (b + 0.5) / 4)).div(vec2(TX, TY))).toVar(), high = P.y.sub(ctx.place.sea).toVar(); some.addAssign(step(length(cameraPosition.sub(P)), U.far.x).mul(step(-0.7, high)).mul(step(high, 3.7)).mul(step(0.002, A.plain(A.T.rock, vec2(P.x, P.z.negate())).x))); }
    return select(some.greaterThan(0), vec4(corner.x.mul(2).sub(1), corner.y.oneMinus().mul(2).sub(1), 0.5, 1), vec4(0, 0, -9, 1));
  })();
  m.colorNode = Fn(() => {
    const P = at(screenUV).toVar(), to = cameraPosition.sub(P).toVar(), far = length(to).toVar(), V = to.div(far).toVar(), out = vec4(0, 0, 0, 1).toVar();
    const en = vec2(P.x, P.z.negate()).toVar(), high = P.y.sub(ctx.place.sea).toVar(), near = smoothstep(U.far.x, U.far.y, far).mul(smoothstep(3.6, 2.6, high)).toVar();
    If(near.lessThan(0.01).or(high.lessThan(-0.6)), () => { Discard(); });
    const R = A.plain(A.T.rock, en).toVar(), torn = texture3D(foam.heads, P.div(1.7), 0).toVar(); R.x.assign(A.plain(A.T.rock, en.add(vec2(torn.w, torn.x).sub(vec2(0.5, 0.8)).mul(0.8))).x);   // (how far it got wet ends unevenly, and softly: chosen)
    If(R.x.lessThan(0.005).or(high.lessThan(U.line.x).and(R.y.lessThan(U.deep.mul(0.15)))), () => { Discard(); });   // (nothing to darken there, and no film)
    const S = A.plain(A.T.shape, en).toVar(), here = near.mul(water.share(en)).mul(smoothstep(0.75, 0.35, high.sub(S.x))).mul(max(smoothstep(-0.03, 0.02, high.sub(S.x)), smoothstep(0.03, 0.012, S.w))).toVar(), wet = smoothstep(0, 0.9, R.x).mul(here).toVar();   // (a wall beside a wet hollow is not wet up to its top; and what lies under the sea has no film of its own)
    If(wet.lessThan(0.01), () => { Discard(); });
    const film = float(0).toVar(), F = float(0).toVar();
    // (`discard` alone does not end the work on a point)
    If(R.y.greaterThan(U.deep.mul(0.15)).and(wet.greaterThanEqual(0.01)), () => {
      // tongues of water: a pattern that hangs down and slides down
      const p = P.add(vec3(0, water.time.mul(U.slides), 0)).toVar(), n = texture3D(foam.heads, p.mul(vec3(1, 0.4, 1)).div(1.1), 0).toVar(), f = texture3D(foam.heads, p.mul(vec3(1, 0.45, 1)).div(0.31), 0).toVar();
      // (the solver's cells are 25 cm wide: how deep the film is, is asked for a hand's breadth to the side, or one cell of it stands on the rock as an upright strip)
      // (and in four places about there: a film a finger thick begins from one cell to the next, and stood on the rock with a cut rim)
      const run = float(0).toVar(); for (const [a, b] of [[0.52, 0.2], [-0.2, 0.52], [-0.52, -0.2], [0.2, -0.52]]) run.addAssign(clamp(A.plain(A.T.rock, en.add(vec2(n.w, f.w).sub(0.5).mul(0.6)).add(vec2(f.x, f.z).sub(0.8).mul(0.2)).add(vec2(a, b))).y.div(U.deep), 0, 1.6).mul(0.25));
      film.assign(smoothstep(0.05, U.full, run.mul(n.w.mul(0.9).add(n.x.mul(0.5))).add(f.y.sub(0.8).mul(0.3))).mul(here));
      If(film.greaterThan(0.01), () => {
        // (which way the rock faces: from places 3 points of the picture off, each way the nearer one, or an edge would stand in it)
        const d3 = vec2(3).div(screenSize).toVar(), side = v => { const a = at(screenUV.add(v)).sub(P).toVar(), b = P.sub(at(screenUV.sub(v))).toVar(); return select(dot(a, a).lessThan(dot(b, b)), a, b); }, N = normalize(cross(side(vec2(0, d3.y)), side(vec2(d3.x, 0)))).toVar(); N.assign(N.mul(dot(N, V).sign()));
        // (level rock: the solver's own slope, which runs on from cell to cell; the rock's drawn faces, flat pieces a metre wide on the far shore, stood in the film as cut plates)
        const sl = A.smooth(A.T.shape, en).yz.toVar(); N.assign(normalize(mix(N, normalize(vec3(sl.x.negate(), 1, sl.y)), smoothstep(0.55, 0.8, N.y).mul(smoothstep(1, 0.6, length(sl))))));
        // (grains of the granite stand through it: near by its sheen is a sparkle, not a pane)
        const grain = texture3D(foam.heads, P.div(0.075), 0).toVar(), fine = smoothstep(14, 5, far).toVar();
        const face = normalize(N.add(vec3(f.x, f.y, f.z).sub(0.8).mul(U.ripple).mul(film)).add(vec3(grain.x, grain.y, grain.z).sub(vec3(0.8, 0.8, 0.8)).mul(U.grain).mul(fine))).toVar(); F.assign(max(dot(face, V), 0.3).oneMinus().pow(5).mul(0.98).add(0.02).mul(film).mul(U.share));
        // (the sun's own sheen is broad and faint: on the wet boulder in video 3124 no spot of it stands out)
        const d = reflect(V.negate(), face).toVar(); d.y.assign(max(d.y.mul(U.low), 0.02)); d.assign(normalize(d)); const half = normalize(ctx.light.dir.add(V)).toVar(), glint = max(dot(face, half), 0).pow(30).mul(U.glint).mul(shore.sunlit(P.xz, P.y));
        out.rgb.assign(min(sky.blurred(d, float(3)), vec3(3)).mul(F).mul(N.y.abs().mul(0.5).add(0.5)).mul(shore.sky(P.xz)).mul(shore.blocked(P.xz, d, float(0.6)).oneMinus()).add(light.glare.mul(glint).mul(film)));
      });
    });
    const strand = smoothstep(0.7, 1.8, R.z).mul(here).mul(smoothstep(9, 6, far)).toVar();
    out.a.assign(mix(float(1), U.dark, wet.mul(smoothstep(U.line.x, U.line.y, high))).mul(F.oneMinus()).mul(mix(float(1), U.soak, film)));
    // (what a front that draws back leaves: threads of foam. As the foam there grows old (water.js's T.rock.z) they get thinner and break: they don't turn to glass)
    If(strand.greaterThan(0.01).and(wet.greaterThanEqual(0.01)), () => {
      const q = vec2(P.x.mul(0.94).add(P.z.mul(0.34)), P.z.mul(0.94).sub(P.x.mul(0.34))).toVar(), a = texture(foam.tile, q.div(4.1)).depth(0).level(1).z, b = texture(foam.tile, q.div(1.6)).depth(1).level(0).toVar(), last = mix(1, 0.7, strand).toVar(), thread = smoothstep(last, last.add(0.16), b.x.mul(0.8).add(a.mul(0.45)).sub(b.w.mul(0.12))).mul(smoothstep(0.01, 0.12, strand)).mul(U.strands).toVar();
      out.rgb.assign(mix(out.rgb, light.skylight.mul(shore.sky(P.xz)).mul(1.1).add(light.glare.mul(0.62).mul(shore.sunlit(P.xz, P.y))).add(light.glare.mul(0.06)), thread)); out.a.mulAssign(thread.oneMinus());
    });
    return out;
  })();
  m.depthNode = depth.sample(screenUV).r.mul(1.0005);   // (half a thousandth of the way nearer than the rock: the depth runs from 1 at the eye to 0)
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 30.5;
  return { mesh, U };
}
