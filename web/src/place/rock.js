// The rock from the photographs: patches of the survey's shape refined by the pictures, each with its colour (the light taken out), the light that fell on it that morning, its relief and its state
// (rough or smooth, wet or dry, photographed or filled). data/rock/rock.json lists them. The page multiplies the light back in, so dry rock gives the photograph back.
//   const rock = await createRock(ctx, { under, onProgress }) -> { group, meta, patches, refine(), U }
//   under: the surface for places no photograph shows, (position, normal, footprint in metres, { colour, light, cracks } of the patch there, so that tint and shade run on; cracks: 0 where the photograph shows its own) -> { colour, light, normal, rough } nodes in
//   world space (place/granite.js); it stands where the source says so
// Some places two photographs show from two sides (rock.json, `second`): each is right from where it was taken, so the rock is drawn from the one whose direction lies nearer to the viewer's, and passes from one to the other as he walks.
// A small first file per picture comes with the page; refine() brings the full ones, one after another, decoded off the page's thread and handed to the card between pictures; each grows sharp within a second (shell/sharpen.js).
import * as THREE from 'three/webgpu';
import { Fn, If, vec2, vec3, vec4, float, log2, dFdx, dFdy, uniform, texture, uv, mix, max, smoothstep, normalize, normalWorld, positionWorld, cameraPosition, dot, cross, select, attribute, step, length, atan, asin, min } from 'three/tsl';
import { decodeNode, inverseNode } from '../shared/tone-node.js';
import { inTurn } from '../shell/turn.js';
import { sharpen } from '../shell/sharpen.js';
import { evened, broad, tidal } from '../shared/morning.js';

const FINER = 0.0003;   // (what the sharpest photograph could resolve, radians: the corners whose `second`.y is 1 show it)
const LUM = vec3(0.3, 0.6, 0.1), MAPS = ['colour', 'light', 'normal', 'matter'], TWO = ['colour', 'light', 'matter'], ORDER = { colour: 0, light: 1, matter: 2, normal: 3 }, NORMAL = { snorm8x4: [Int8Array, 4], snorm8x3: [Int8Array, 3], float32x3: [Float32Array, 3] };
const octahedral = Fn(([e]) => { const f = e.mul(2).sub(1).toVar(), y = float(1).sub(f.x.abs()).sub(f.y.abs()).toVar(), t = max(y.negate(), 0); return normalize(vec3(f.x.add(f.x.greaterThanEqual(0).select(t.negate(), t)), y, f.y.add(f.y.greaterThanEqual(0).select(t.negate(), t)))); });

export async function createRock(ctx, { under = null, onProgress = () => {} } = {}) {
  const { renderer, scene } = ctx.app, dir = `${ctx.data}/rock/`, meta = await fetch(dir + 'rock.json').then(r => (r.ok ? r.json() : null)); if (!meta) return null;
  const { ktx } = ctx, group = new THREE.Group(), U = { wet: uniform(0), show: uniform(0), pixel: uniform(0.0008), point: uniform(1), drawn: uniform(2.5), own: uniform(0), crisp: uniform(new THREE.Vector4(0.7, 1.4, 0.65, 0.4)), phone: uniform(0.00065), eye: uniform(new THREE.Vector3(...meta.eye)), bias: uniform(+(ctx.app.params.get('bias') ?? 0)), second: uniform(+(ctx.app.params.get('second') ?? 0)), phoneGain: uniform(+(ctx.app.params.get('phone') ?? 0)) };   // (U.second, for the checks: -1 the first pictures alone, 1 the second wherever they show the rock. U.phoneGain: 1 gives the second pictures back the exposure the phone chose for them, for sheets beside the photograph; the place itself has one light.)   // (U.bias: how much finer a step of the pictures is read than the card would choose. U.wet: the water's; until it comes the rock is as dry or wet as the photograph has it. U.show, for the checks: 1 the state's picture itself, 2 the colour's, 3 the light's. U.drawn: how many picture points a texel may be long, and how many times its breadth the least the phone could resolve, before made grain takes over; U.own: -1: the patches' own fill everywhere under the made grain, 0: the made land's colours and light where no photograph shows the rock, so that nothing changes where a patch ends; U.phone: that least, an angle, some 2.5 of its points)
  // (patches of one bearing share their pictures, and so their material)
  const stamp = meta.made ? `?${encodeURIComponent(meta.made)}` : '', held = new Map(), mats = new Map(), once = (map, key, make) => { if (!map.has(key)) map.set(key, make()); return map.get(key); };
  const picture = (file, colour) => ktx.loadAsync(dir + file + stamp).then(t => { t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; });
  let done = 0; const total = meta.patches.length, later = new Map();   // (later: the full pictures still to come, each with the nodes that read it)
  const soft = ctx.soft ??= sharpen(ctx.app), wait = (t, k, node, band, order, u) => { if (t?.small) { const l = once(later, t.file, () => ({ k, file: t.file, nodes: [], band, order, soft: new Set() })); l.nodes.push(node); l.soft.add(u); } };
  // (how coarse a picture is still read, in points of its full one, and how many of those there are: numbers of the material's own, so that patches of one kind keep one program)
  const own = t => ({ from: soft.of(t?.small ? 4 : 0), size: uniform(new THREE.Vector2(...(t?.size ?? [1, 1]))) }), points = ({ size }, g) => max(length(g.mul(size)), 1e-6);
  const patches = await Promise.all(meta.patches.map(async p => {
    const m = p.mesh, view = (Kind, at, n) => new Kind(buf, at, n);
    const two = (p.second && meta.second?.[p.second]) || null, get = t => k => (t[k] ? once(held, t[k].small ?? t[k].file, () => picture(t[k].first ?? t[k].small ?? t[k].file, k === 'colour')) : null);
    const [buf, tex, tex2] = await Promise.all([fetch(dir + m.file + stamp).then(r => r.arrayBuffer()), Promise.all(MAPS.map(get(p.textures))), two && Promise.all(TWO.map(get(two.textures)))]);
    const g = new THREE.BufferGeometry(), nv = p.vertices, [NK, nn] = NORMAL[m.normal.format] ?? NORMAL.snorm8x4, wide = m.index.format === 'uint32', P = new THREE.BufferAttribute(view(Uint16Array, m.position.offset, nv * 4), 4, true);
    g.setAttribute('position', P); g.setAttribute('normal', new THREE.BufferAttribute(view(NK, m.normal.offset, nv * nn), nn, NK !== Float32Array)); g.setAttribute('uv', new THREE.BufferAttribute(view(Uint16Array, m.uv.offset, nv * 2), 2, true));
    if (two) g.setAttribute('second', new THREE.BufferAttribute(view(Uint8Array, m.second.offset, nv * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(view(wide ? Uint32Array : Uint16Array, m.index.offset, m.index.count), 1));
    const mat = once(mats, p.textures.colour.file + (two ? '+' + p.second : ''), () => {
      const base = MAPS.map((k, i) => (tex[i] ? texture(tex[i], uv()) : null)), near = MAPS.map(k => own(p.textures[k])), ua = dFdx(uv()), ub = dFdy(uv()), T = Object.fromEntries(MAPS.map((k, i) => [k, base[i]?.bias(U.bias.add(max(log2(max(near[i].from, 1e-4).div(min(points(near[i], ua), points(near[i], ub)))), 0))) ?? null])); T.wide = base;
      MAPS.forEach((k, i) => wait(p.textures[k], k, T[k], p.band?.[0] ?? 0, ORDER[k], near[i].from));
      let S = null; if (two) {
        S = { ...two, eye: new THREE.Vector3(...two.eye), maps: Object.fromEntries(TWO.map((k, i) => [k, texture(tex2[i])])), size: two.textures.colour.size }; const o = new Map(TWO.map(k => [S.maps[k], own(two.textures[k])])); for (const k of TWO) wait(two.textures[k], k, S.maps[k], p.band?.[0] ?? 0, ORDER[k] + 0.5, o.get(S.maps[k]).from);
        S.coarse = (t, g) => { const c = o.get(t); return g.mul(max(1, c.from.div(points(c, g)))); };
      }
      return rockMaterial(ctx, T, under, U, meta.colourScale ?? 1, p.textures.colour.size, p.eye ? vec3(...p.eye) : U.eye, S);
    });
    const mesh = new THREE.Mesh(g, mat), s = m.position.scale, a = m.position.add; mesh.scale.set(...[0, 1, 2].map(i => (Array.isArray(s) ? s[i] : s) * 65535)); mesh.position.set(...a);
    g.boundingBox = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 1, 1)); const b = new THREE.Box3(new THREE.Vector3(...p.box.min), new THREE.Vector3(...p.box.max)), c = b.getCenter(new THREE.Vector3()).sub(mesh.position).divide(mesh.scale); g.boundingSphere = new THREE.Sphere(c, b.getSize(new THREE.Vector3()).length() / 2 / Math.min(mesh.scale.x, mesh.scale.y, mesh.scale.z));
    mesh.name = p.id; mesh.renderOrder = -10 + (p.band?.[0] ?? 0) / 100; group.add(mesh);
    onProgress(++done / total); return { ...p, object: mesh };
  }));
  scene.add(group);
  const view = new THREE.Vector2(); ctx.app.onFrame(() => { renderer.getDrawingBufferSize(view); U.pixel.value = 2 * Math.tan(ctx.app.camera.fov * Math.PI / 360) / view.y; U.point.value = 1 / renderer.getPixelRatio(); });
  return {
    group, meta, patches, U,
    /** Which cells of a grid from above the patches cover, holes up to 2 x `close` cells wide closed, `rim` cells in from their edge: (i, j) -> bool. */
    cover({ nx, nz, step, x0, z0 }, close = 4, rim = 2) {
      const G = new Uint8Array(nx * nz), v = new THREE.Vector3();
      for (const { object: o } of patches) {
        const P = o.geometry.attributes.position, I = o.geometry.index.array, X = new Float32Array(P.count), Z = new Float32Array(P.count); o.updateMatrix(); for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(o.matrix); X[k] = (v.x - x0) / step; Z[k] = (v.z - z0) / step; }
        for (let k = 0; k < I.length; k += 3) {
          const [a, b, c] = [I[k], I[k + 1], I[k + 2]], d = (Z[b] - Z[c]) * (X[a] - X[c]) + (X[c] - X[b]) * (Z[a] - Z[c]), i0 = Math.max(0, Math.ceil(Math.min(X[a], X[b], X[c]) - 0.01)), i1 = Math.min(nx - 1, Math.floor(Math.max(X[a], X[b], X[c]) + 0.01)), j0 = Math.max(0, Math.ceil(Math.min(Z[a], Z[b], Z[c]) - 0.01)), j1 = Math.min(nz - 1, Math.floor(Math.max(Z[a], Z[b], Z[c]) + 0.01));
          if (Math.abs(d) < 1e-9) continue;
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const p = ((Z[b] - Z[c]) * (i - X[c]) + (X[c] - X[b]) * (j - Z[c])) / d, q = ((Z[c] - Z[a]) * (i - X[c]) + (X[a] - X[c]) * (j - Z[c])) / d; if (p > -0.02 && q > -0.02 && p + q < 1.02) G[j * nx + i] = 1; }
        }
      }
      const grow = (W, to) => { const N = new Uint8Array(W); for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; if (W[k] !== to && (W[k - 1] === to || W[k + 1] === to || W[k - nx] === to || W[k + nx] === to)) N[k] = to; } return N; };
      let W = G; for (let r = 0; r < close; r++) W = grow(W, 1); for (let r = 0; r < close + rim; r++) W = grow(W, 0);
      return (i, j) => W[j * nx + i] === 1;
    },
    /** The full pictures in place of the small ones, the nearest first; each is put on the card in a pause of its own. */
    async refine() {
      const list = [...later.values()].sort((a, b) => a.band - b.band || a.order - b.order); later.clear();
      await inTurn(list, l => picture(l.file, l.k === 'colour'), (t, l) => { const was = new Set(l.nodes.map(n => n.value)); renderer.initTexture?.(t); for (const n of l.nodes) n.value = t; for (const w of was) w.dispose(); for (const u of l.soft) soft.go(u); });
    },
  };
}

// scale: what the colour's picture is to be multiplied by (the light is a chosen one, and pale granite in it comes out brighter than 1)
// eye: where the pictures were taken from; S: the second pictures, from another place
// (sizes are uniforms, not numbers written into the program: so patches of one kind share one program, and the card's compiler does its long work once)
function rockMaterial(ctx, T, under, U, scale, size, eye, S = null) {
  // (with second pictures the program reads 17 with the finest grain: a device that has only WebGPU's 16 goes without that grain there)
  const finest = ctx.granite?.crystals && !(S && ctx.app.pictures < 17);
  const m = new THREE.MeshBasicNodeMaterial(), L = ctx.light, rad = Math.PI / 180, texels = uniform(new THREE.Vector2(...size));
  m.colorNode = Fn(() => {
    const colour = T.colour.rgb.mul(scale).toVar(), l = T.light.rgb.toVar(), film = vec4(0).toVar(), dry = float(1).toVar(), land = ctx.granite, N = normalize(normalWorld).toVar(), sheen = vec3(0).toVar(), st = (T.matter ? T.matter.rgb : vec3(0.8, 0, 1)).toVar(), from = vec3(eye).toVar();
    // (how long and wide a picture point is in points of the pictures' own)
    const ua = dFdx(uv()).toVar(), ub = dFdy(uv()).toVar(), ta = ua.mul(texels).toVar(), tb = ub.mul(texels).toVar(); let near = null;   // (near: the second pictures' share and where to read them)
    if (S) {
      const eye2 = vec3(S.eye), to = normalize(cameraPosition.sub(positionWorld)).toVar(), one = length(to.sub(normalize(U.eye.sub(positionWorld)))), other = length(to.sub(normalize(eye2.sub(positionWorld)))), mid = (S.bearing[0] + S.bearing[1]) / 2 * rad, d = normalize(positionWorld.sub(eye2)).toVar(), east = d.x, north = d.z.negate();
      const at = vec2(atan(east.mul(Math.cos(mid)).sub(north.mul(Math.sin(mid))), north.mul(Math.cos(mid)).add(east.mul(Math.sin(mid)))).div((S.bearing[1] - S.bearing[0]) * rad).add(0.5), asin(d.y.clamp(-1, 1)).div(rad).sub(S.elevation[0]).div(S.elevation[1] - S.elevation[0])).toVar(), gx = dFdx(at).toVar(), gy = dFdy(at).toVar();
      const k = smoothstep(S.between[0], S.between[1], one.div(one.add(other).max(1e-6)).add(U.second)).mul(attribute('second', 'vec4').x).toVar(), read = t => t.sample(at).grad(S.coarse(t, gx), S.coarse(t, gy)).rgb, share = float(0).toVar(), gain = vec3(1).toVar(); near = { share, gain, at, gx, gy };
      If(k.greaterThan(0.002), () => {
        // (its colours lie on the first picture's exposure; for a sheet beside its photograph it can get back its own, the phone's, by a smooth field: brightness and red over blue)
        const st2 = read(S.maps.matter).toVar(); k.mulAssign(smoothstep(0.1, 0.9, st2.b)); const G = S.gain, e = st2.rg.sub(G?.zero ?? 0).mul(G?.range ?? 0).mul(k).mul(U.phoneGain).toVar(), green = e.x.add(e.y.mul(G?.green ?? 0)), blue = e.x.sub(green.mul(0.7152)).sub(e.y.mul(0.2126)).div(0.2848), own = vec3(blue.add(e.y), green, blue).exp2().toVar();
        colour.assign(mix(colour, read(S.maps.colour).mul(own).mul(scale), k)); l.assign(mix(l, read(S.maps.light), k)); st.b.assign(mix(st.b, 1, k)); share.assign(k); gain.assign(own);
        const other = step(0.5, k); from.assign(mix(from, eye2, other)); ta.assign(mix(ta, gx.mul(vec2(...S.size)), other)); tb.assign(mix(tb, gy.mul(vec2(...S.size)), other));
      });
    }
    // (where a patch ends in the midst of level rock its photograph gives way to the made ground over a hand's breadth or two, by numbers of its corners, tools/granite/skin/hide.py: the photograph's border there is a row of triangles)
    if (S) { const own = attribute('second', 'vec4'); st.b.mulAssign(own.w.sub(own.x).abs().oneMinus()); }
    // Nearer than the photograph was taken its crystals would grow into soft blobs, all alike (the golden boulder by the channel was seen from 13 m: 4 mm a texel, three to a crystal). From where a texel is wider than a picture point on,
    // each crystal keeps its place and its brightness and gets an edge: the picture is read a little beside itself, by another amount from one true crystal to the next, and what is a little brighter or darker than its surroundings stands out more. Joints and what is far darker stay as they are.
    // (crisp: from how many picture points a texel on, where it is whole, how far beside itself, texels, and how much more contrast)
    const crisp = float(0).toVar();
    if (finest && land.flecks) {
      const zoom = max(dot(ta, ta), dot(tb, tb)).max(1e-6).inverseSqrt().toVar(); crisp.assign(smoothstep(U.crisp.x, U.crisp.y, zoom.mul(U.point)).mul(land.U.crystals.x));
      If(crisp.greaterThan(0.004), () => {
        const f = land.flecks(positionWorld, N, positionWorld.sub(cameraPosition).length().mul(U.pixel)).mul(U.crisp.z).toVar(), r = zoom.mul(6), both = (o, wide) => { const g = v => (wide ? v.mul(r) : v), a = T.wide[0].sample(uv().add(o.div(texels))).grad(g(ua), g(ub)).rgb; return near ? mix(a, S.maps.colour.sample(near.at.add(o.div(vec2(...S.size)))).grad(S.coarse(S.maps.colour, g(near.gx)), S.coarse(S.maps.colour, g(near.gy))).rgb.mul(near.gain), near.share) : a; };
        const a = both(f, false).mul(scale).toVar(), t = log2(dot(a, LUM).max(1e-4).div(dot(both(vec2(0), true).mul(scale), LUM).max(1e-4))).toVar();
        colour.assign(mix(colour, a.mul(t.mul(U.crisp.w).mul(t.mul(t).mul(-2).exp2()).exp2()), crisp));
      });
    }
    // (under clouds the colours lose what that morning's sun and shade have left in them: shared/morning.js)
    const even = vec3(1).toVar(); If(L.grey.greaterThan(0), () => {
      const wide = max(dot(ta, ta), dot(tb, tb)).sqrt().toVar();
      const e = evened(L, n => { const a = T.wide[0].grad(...broad(texels, wide, n)).rgb; return (near ? mix(a, S.maps.colour.sample(near.at).grad(...broad(vec2(...S.size), wide, n)).rgb.mul(near.gain), near.share) : a).mul(scale); }, colour, max(st.g.mul(0.5), tidal(ctx.place.sea, positionWorld.y))); even.assign(e.wide); colour.mulAssign(e.wide.mul(e.fine));
    });
    // Where no photograph shows the rock the made surface stands, in the same light. The border is as wide as the pictures' own fading (18 cm), and broken up by the photograph's grain so that no line shows:
    // the bright crystals of the photograph give way last
    // Seen from the side a photograph's grain is drawn out, where the phone looked along the rock: there too the made grain takes over, on the photograph's colours read coarsely.
    if (land?.shine) sheen.assign(land.shine(positionWorld, N, l.x).mul(land.bright(colour)).mul(st.g.oneMinus().clamp(0, 1)));   // (what was wet in the photograph has its film, not this)
    if (under) {
      const V = cameraPosition.sub(positionWorld).toVar(), across = V.length().mul(U.pixel).toVar(); V.assign(normalize(V));
      // What the phone could resolve covers an oval on the rock, longer the flatter it looked along it. Seen from here the oval is so many picture points long and so many times its breadth; from the phone's own place it is round.
      const V0 = from.sub(positionWorld).toVar(), d0 = V0.length().mul(S ? mix(U.phone, FINER, attribute('second', 'vec4').y) : U.phone).toVar(), v0 = normalize(V0), a0 = normalize(cross(N, v0)).toVar(), flat = v => v.sub(V.mul(dot(v, V))).div(across).toVar(), a = flat(a0.mul(d0)), b = flat(cross(a0, N).mul(d0.div(max(dot(N, v0).abs(), 0.06))));
      const all = dot(a, a).add(dot(b, b)).toVar(), off = max(all.mul(all).sub(cross(a, b).lengthSq().mul(4)), 0).sqrt().toVar(), long = all.add(off).mul(0.5).sqrt().mul(U.point).toVar(), times = all.add(off).div(all.sub(off).max(1e-6)).sqrt();
      // and nearer than the phone was a texel itself grows too long (three times as late where the crystals lie over it: they bring what the texel has not)
      const texel = max(dot(ta, ta), dot(tb, tb)).max(1e-6).inverseSqrt().mul(U.point);
      const late = finest && land.U?.crystals ? land.U.crystals.x.mul(2).add(1) : float(1), drawn = max(smoothstep(U.drawn.mul(0.8).mul(late), U.drawn.mul(1.3).mul(late), texel), smoothstep(U.drawn.mul(0.6), U.drawn.mul(1.2), times).mul(smoothstep(1.1, 2, long))).toVar();
      If(st.b.lessThan(0.985).or(drawn.greaterThan(0)), () => {
        // (its colours and light are then read over a disc on the rock four times as wide as that oval is long, or eight texels: what the phone saw sidelong would show as streaks)
        const wide = max(long.mul(4), texel.mul(8)).div(U.point).clamp(8, 64).toVar(), disc = (first, second) => { const a = first.grad(ua.mul(wide), ub.mul(wide)).rgb; return near ? mix(a, second.sample(near.at).grad(near.gx.mul(wide), near.gy.mul(wide)).rgb.mul(second === S.maps.colour ? near.gain : 1), near.share) : a; };
        const near0 = land?.meta?.maps?.near, q = near0 && vec2(positionWorld.x, positionWorld.z.negate()).sub(vec2(...near0.from)).div(vec2(...near0.size).mul(near0.step)).toVar(), close = near0 ? smoothstep(0, 0.03, min(min(q.x, q.y), min(q.x.oneMinus(), q.y.oneMinus()))).mul(smoothstep(0.2, 0.45, N.y)).mul(smoothstep(6.6, 8.2, length(positionWorld.xz.sub(U.eye.xz))).oneMinus()) : float(0);
        const known = smoothstep(U.own, U.own.add(0.9), st.b).toVar();   // (drawn out: within some 7 m of the spot the land has pieces of the photographed rock of its own, they stand there; farther off this patch's tone does)
        const own = mix(colour, disc(T.wide[0], S?.maps.colour).mul(scale).mul(even), drawn).toVar(), shine = mix(l, disc(T.wide[1], S?.maps.light), drawn).toVar(), u = under(positionWorld, N, across, ctx.app.params.get('fill') === 'made' ? null : { colour: own, light: shine, crystals: !!finest, cracks: max(st.b.oneMinus(), drawn), share: known, spent: drawn.mul(close), wet: st.g.mul(known) }), grain = dot(colour, LUM).sub(dot(u.colour, LUM)).mul(2.5).clamp(-0.25, 0.25), k = smoothstep(0.25, 0.75, st.b.add(grain.mul(st.b.mul(st.b.oneMinus()).mul(4)))).mul(drawn.oneMinus()).toVar();
        colour.assign(mix(u.colour, colour, k)); l.assign(mix(u.light, l, k)); dry.assign(k); if (u.shine) sheen.assign(mix(u.shine, sheen, k)); if (u.mirror) film.assign(u.mirror.mul(k.oneMinus()).mul(st.b.oneMinus()));   // (what a photograph shows holds its own sheen: no second film on it where its grain gives way)
      });
    }
    const lit = colour.mul(L.on(l, N)).add(sheen).toVar();
    // Rock that was dry in the photograph and that this sea wets (what was wet there is dark already). Not far off: seen that flat, a film on a level spot is a bright line, and the photograph has the sheen the far ledges had.
    // Nor high up: the line up to which the sea wets is a map from above, on an upright face it is that of the rock on top of it
    if (land?.wetten) If(positionWorld.y.lessThan(ctx.place.sea + 1.6), () => { const w = max(land.wet(positionWorld, N).sub(st.g), 0).mul(dry).mul(smoothstep(14, 22, positionWorld.sub(cameraPosition).length()).oneMinus()).mul(smoothstep(ctx.place.sea + 1.1, ctx.place.sea + 1.6, positionWorld.y).oneMinus()).toVar(); If(w.greaterThan(0.01), () => { lit.assign(land.wetten(colour, l, N, positionWorld, w)); }); });
    if (finest) lit.mulAssign(land.crystals(positionWorld, N, crisp.mul(1.2).add(1), crisp.mul(0.4).add(1)));   // (and the true crystals lie over it twice as far out)
    lit.assign(lit.mul(film.a.oneMinus()).add(film.rgb));
    return select(U.show.equal(0), lit, select(U.show.equal(1), inverseNode(decodeNode(st)), select(U.show.equal(2), inverseNode(T.colour.rgb), inverseNode(decodeNode(T.light.rgb)))));
  })();
  return m;
}
