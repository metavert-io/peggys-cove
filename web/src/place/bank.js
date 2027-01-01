// Rock whose form and picture come from photographs taken from several places (tools/granite/form): the southern part of the gully's left bank. Its shape is measured between the photographs, its blocks and cracks are real; its picture
// lies on a plane that leans as the rock does, so no steep face draws it out. It stands in a hole of the land's (tools/granite/cut.mjs); at its rim, and where no photograph shows it, the land's own surface goes on.
// M.top.wet: how wet the rock is in the picture from above (0: the sky it mirrored was taken off, the page lays its own on); grain.fade: at how many of its points to one of the screen the grain goes out
//   const bank = await createBank(ctx) -> { group, meta, ahead() } or null where there is no such data; ctx.granite must be there. Not in the scene yet. ahead(): the full picture comes when one comes near (shell/near.js), until then the small one stands, read no finer than it is
import * as THREE from 'three/webgpu';
import { Fn, If, float, vec2, vec3, vec4, dot, texture, uv, attribute, normalize, normalWorld, positionWorld, cameraPosition, cross, dFdx, dFdy, length, select, abs, min, max, mix, smoothstep } from 'three/tsl';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { held } from '../shell/sharpen.js';
import { evened, broad, meadow, tidal } from '../shared/morning.js';

// grain on the three planes, each as the rock's own small faces lie (by the smooth normal it was drawn out on them); a factor, 1 where a point covers more than it shows
// G.relief: the tile was cut from sunlit rock, the sun along its +x (tools/granite/skin/grit.py). Each plane is turned so that the page's sun lies there too, its colour is the stone's, its fourth part (times relief) what the small knobs make of the sun: more where the sun only grazes, nothing in shade. Given back as .w
// G.slant: ground seen flatly keeps its grain as far as its points are wide on the whole, not at their longest (it lay plain from 4 m on)
// G.moss: where a second tile lies, grass and moss, for the joints that `grass` (0..1) says are grown (tools/granite/skin/moss.py)
// graining(map, S) -> grained(G, P, N, size, Px, Py, grass?) -> vec4 node: .rgb times the colour, .w times the sun's share of the light. map: the picture that holds the tile (its texture node, linear when read); S: the sun's direction [x, y, z] in the world; G: { at: [x, y] the tile's first point in the picture, size: its points, step: metres a point, scale: what 1 in the picture stands for, fade: [from, to] the tile's points to one of the screen, relief?, slant?, moss? }; P, N: place in the world and smooth normal; size: vec2 of the picture's points; Px, Py: dFdx(P), dFdy(P). To be called inside a Fn
export const graining = (map, S) => {
  const turned = (a, b) => { const r = Math.hypot(a, b); return p => vec2(p.x.mul(a / r).add(p.y.mul(b / r)), p.y.mul(a / r).sub(p.x.mul(b / r))); };
  return (G, P, N, size, Px, Py, grass = null) => {
    const cell = G.size * G.step, lx = length(Px), ly = length(Py), wide = G.slant ? max(lx.mul(ly).sqrt(), max(lx, ly).div(8)) : max(lx, ly), tile = G.moss && grass ? select(grass.greaterThan(0.5), vec2(...G.moss), vec2(...G.at)).toVar() : vec2(...G.at), seen = smoothstep(G.step * (G.fade?.[0] ?? 2), G.step * (G.fade?.[1] ?? 5), wide).oneMinus().toVar(), out = vec4(1).toVar(), [xz, zy, xy] = G.relief ? [turned(S[0], S[2]), turned(S[2], S[1]), turned(S[0], S[1])] : [p => p, p => p, p => p];
    If(seen.greaterThan(0.01), () => {
      const cr = cross(Px, Py).toVar(), face = select(length(cr).greaterThan(1e-12), cr.div(max(length(cr), 1e-12)), N).toVar(), w = max(abs(face).sub(0.35), 0).pow(3).toVar(); w.divAssign(w.x.add(w.y).add(w.z)); const lay = (to, p, a, b) => map.sample(to(p).div(cell).fract().mul(G.size).add(tile).div(size)).grad(to(a).div(G.step).div(size), to(b).div(G.step).div(size));
      const g = lay(xz, P.xz, Px.xz, Py.xz).mul(w.y).add(lay(zy, P.zy, Px.zy, Py.zy).mul(w.x)).add(lay(xy, P.xy, Px.xy, Py.xy).mul(w.z)).toVar();
      let sun = float(1); if (G.relief) { const n = face.mul(select(dot(face, N).lessThan(0), float(-1), float(1))), h = dot(n, vec3(...S)).clamp(0.12, 1).toVar(); sun = g.a.mul(G.relief).sub(1).mul(h.mul(h).oneMinus().sqrt().div(h).div(2.68).clamp(0.35, 1.2)).add(1); }
      out.assign(mix(vec4(1), vec4(g.rgb.mul(G.scale), sun), seen));
    });
    return out;
  };
};

/** A form's corners, [name, numbers, how many a corner], and its triangles. `coded`: the same corners and triangles as tools/start/coded.mjs packs them, half as large (npm test reads both ways and compares them: tools/start/read.mjs). */
export function lists(raw, M, C = M.coded) {
  const n = C?.vertices ?? M.vertices, list = (Kind, k, many, by) => { if (!C) return new Kind(raw, M.at[k], many); const a = new Kind(many), to = new Uint8Array(a.buffer), from = new Uint8Array(raw, C.at[k][0], C.at[k][1]); if (k < 4) MeshoptDecoder.decodeVertexBuffer(to, n, by, from); else MeshoptDecoder.decodeIndexBuffer(to, many, 4, from); return a; };
  return { corners: [['position', Uint16Array, 4, 8], ['normal', Int8Array, 4, 4], ['uv', Uint16Array, 2, 4], ['given', Uint8Array, 4, 4]].map(([name, Kind, k, by], i) => [name, list(Kind, i, n * k, by), k]), triangles: list(Uint32Array, 4, M.indices) };
}

const SKY = 1.75;   // (a form has .36 of the sky's light, M.light, where the photographs' own pictures of it have some .6: chosen so that the boulders and the slope of 8009 come out as they are there, 109 to 133 of 255)
export async function createBank(ctx, name = 'bank') {
  const dir = `${ctx.data}/${name}/`, M = await fetch(dir + `${name}.json`).then(r => (r.ok && /json/.test(r.headers.get('content-type') ?? '') ? r.json() : null)); if (!M || !ctx.granite) return null;
  const stamp = `?${encodeURIComponent(M.made)}`, land = ctx.granite, L = ctx.light, picture = f => ctx.ktx.loadAsync(dir + f + stamp).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; });
  const [raw, t] = await Promise.all([fetch(dir + (M.coded ?? M).file + stamp).then(r => new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), picture(M.colour.first ?? M.colour.small), M.coded && MeshoptDecoder.ready]);
  const g = new THREE.BufferGeometry(), whole = M.step * 65535, { corners, triangles } = lists(raw, M); for (const [name, a, k] of corners) g.setAttribute(name, new THREE.BufferAttribute(a, k, true)); g.setIndex(new THREE.BufferAttribute(triangles, 1));
  // A handful of corners came out of the mesh without an upright (nought in all three): the shader would divide by its length and lose the whole triangle. Each takes that of the first neighbour that has one.
  const up = g.attributes.normal.array, ix = g.index.array, none = k => !up[4 * k] && !up[4 * k + 1] && !up[4 * k + 2]; for (let i = 0; i < ix.length; i++) if (none(ix[i])) { const f = i - i % 3, q = [ix[f], ix[f + 1], ix[f + 2]].find(k => !none(k)); up.set(q === undefined ? [0, 127, 0] : up.slice(4 * q, 4 * q + 3), 4 * ix[i]); }
  // given.x: how much the photographs show there, .y: how far in from the rim, .z * M.shade: what the joints and edges take from the sky's light, or give, against the rock round about (M.deep: raised to that power, so that an open joint's wall is dark from just below its edge); M.wet: how wet the rock was in the photographs
  // M.top: a second picture below the first in the same file, the rock from straight above. The photograph saw level ground nearly along itself: from another side its picture is drawn out into hairs (`drawn`, how many times longer than wide), there the one from above stands in for it. given.w: how far that one is known
  const from = M.colour.size[0] / t.image.width, sharp = ctx.soft.of(from), map = held(texture(t), sharp, M.colour.size), grained = graining(map, ctx.place.sun.dir), given = attribute('given', 'vec4'), material = new THREE.MeshBasicNodeMaterial(); material.colorNode = Fn(() => {
    const size = vec2(...M.colour.size), N = normalize(normalWorld).toVar(), P = positionWorld, Px = dFdx(P).toVar(), Py = dFdy(P).toVar(), at = uv().toVar(), ax = dFdx(at).toVar(), ay = dFdy(at).toVar(), ta = ax.mul(size).toVar(), tb = ay.mul(size).toVar(), half = dot(ta, ta).add(dot(tb, tb)).mul(0.5).toVar(), area = ta.x.mul(tb.y).sub(ta.y.mul(tb.x)).toVar(), root = half.mul(half).sub(area.mul(area)).max(0).sqrt().toVar(),
      drawn = half.add(root).div(half.sub(root).max(1e-9)).sqrt().toVar(), own = map.sample(at).grad(ax, ay).toVar(), damp = float(M.wet ?? 0).toVar(), known = given.x.mul(smoothstep(M.drawn?.[0] ?? 1e6, M.drawn?.[1] ?? 2e6, drawn).oneMinus()).toVar(), soft = own.toVar();
    // (under clouds the colours lose what that morning's sun and shade have left in them, as the photographs' round it do: shared/morning.js. A form's picture lies in pieces: it is read 8 points broad at most, or a piece would take from its neighbour)
    const even = (c, at) => If(L.grey.greaterThan(0), () => { const e = evened(L, n => map.sample(at).grad(...broad(size, ta.dot(ta).max(tb.dot(tb)).sqrt(), M.top ? n : Math.min(n, 8))).rgb.mul(M.colour.scale), c.rgb.mul(M.colour.scale), tidal(ctx.place.sea, P.y), SKY); c.rgb.mulAssign(M.grain?.moss ? mix(vec3(1), e.wide.mul(e.fine), given.w) : e.wide.mul(e.fine)); }); if (M.top) even(own, at);
    if (M.top) {
      const T = M.top, G = T.grain, plan = vec2(P.x.sub(T.at[0]), P.z.add(T.at[1])).div(T.step).toVar(), below = plan.clamp(vec2(1), vec2(T.size[0] - 1, T.size[1] - 1)).add(vec2(0, T.down)).div(size), share = max(smoothstep(T.drawn[0], T.drawn[1], drawn), known.oneMinus()).toVar(), above = map.sample(below).grad(dFdx(plan).div(size), dFdy(plan).div(size)).toVar();
      // (its grain, from the same rock near the photographs' eyes)
      If(share.greaterThan(0.01), () => { above.rgb.mulAssign(grained(G, P, N, size, Px, Py).rgb); }); even(above, below);
      own.assign(mix(own, above, share)); known.assign(mix(known, given.w, share)); damp.assign(mix(damp, float(T.wet ?? M.wet ?? 0), share)); soft.assign(above);
    } else { soft.assign(map.sample(at).bias(3)); even(own, at); even(soft, at); }
    // a picture of even fineness on the rock's own faces (tools/granite/skin): what is finer than it comes from the grain's tile, near
    if (M.grain?.moss) own.rgb.mulAssign(mix(vec3(1), meadow(L, own.rgb.mul(M.colour.scale)), given.w.oneMinus()));
    const paint = own.rgb.mul(M.colour.scale).toVar();
    const grit = !M.top && M.grain ? grained(M.grain, P, N, size, Px, Py, given.w.oneMinus()).toVar() : null; if (grit) own.rgb.mulAssign(grit.rgb);
    const colour = own.rgb.mul(M.colour.scale).mul(M.shade ? (M.deep ? given.z.pow(M.deep) : given.z).mul(M.shade) : 1).toVar(), l = vec3(own.a.mul(M.light[0]).mul(M.grain?.relief && !M.top ? grit.w : 1), M.light[1], M.light[2]).toVar(), out = colour.mul(L.on(l, N)).toVar(), dry = float(1).toVar();
    If(P.y.lessThan(ctx.place.sea + 1.6), () => { const w = land.wet(P, N).sub(damp).max(0).mul(smoothstep(ctx.place.sea + 1.1, ctx.place.sea + 1.6, P.y).oneMinus()).toVar(); If(w.greaterThan(0.01), () => { out.assign(land.wetten(colour, l, N, P, w)); dry.assign(w.oneMinus()); }); });
    out.addAssign(land.shine(P, N, l.x, grit ? dot(grit.rgb, vec3(0.2126, 0.7152, 0.0722)) : 1).mul(dry).mul(land.bright(paint)));
    If(known.lessThan(0.99), () => {
      const across = P.sub(cameraPosition).length().mul(land.U.pixel).toVar(), f = cross(dFdx(P), dFdy(P)).toVar(), face = select(length(f).greaterThan(1e-10), f.div(max(length(f), 1e-10)), N).toVar(), up = min(N.y, abs(face.y).add(0.06)).toVar();
      const r = land.surface(P, N, across, { colour: soft.rgb.mul(M.colour.scale), light: vec3(soft.a.mul(M.light[0]), M.light[1], M.light[2]), cracks: given.y.oneMinus(), share: given.y, unseen: given.y.oneMinus() }, up, face);
      out.assign(mix(r.colour.mul(L.on(r.light, N)).add(r.shine).mul(r.mirror.a.oneMinus()).add(r.mirror.rgb), out, known));
    });
    return out.mul(land.crystals(P, N));
  })();
  const mesh = new THREE.Mesh(g, material); mesh.position.set(...M.base.map(x => x * M.step)); mesh.scale.setScalar(whole); mesh.updateMatrix(); mesh.matrixAutoUpdate = false; mesh.renderOrder = -9.5; mesh.name = name;
  g.boundingBox = new THREE.Box3(new THREE.Vector3(...M.min), new THREE.Vector3(...M.max)).translate(mesh.position.clone().negate()); g.boundingBox.min.divideScalar(whole); g.boundingBox.max.divideScalar(whole); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  const group = new THREE.Group(); group.name = name; group.add(mesh); return { group, meta: M, ahead: () => ctx.near.sharp({ box: { min: M.min, max: M.max }, map, u: sharp, coarse: from, load: () => picture(M.colour.file) }) };
}
