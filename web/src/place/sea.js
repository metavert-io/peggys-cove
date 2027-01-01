// The sea of that morning, moving: the swell as it comes in, breaks and runs up the rock (place/water.js solves it), the wind's own waves on it, its light, its foam (place/foam.js).
//   const sea = await createSea(ctx, sky) -> { mesh, chop, water, foam, splash, U }
// Shape: rings about the viewer, a ring for every eighth of a degree of looking down as far as they carry the wind's waves, then one for every eightieth of the way out to 150 m, so that a breaker's front does
// not fall between two of them, every fortieth as far as the solved water goes, a few wide ones beyond, sinking with the Earth's curve so the horizon is where it was. Their corners stand as high as the solver's water, the wind waves (daedala/solvers/windwaves) on top of it where it is deep enough for them.
// Farther out than the rings can carry the wind's waves, the water is seen past its own crests: LINES lines of sight in every picture point's height share one walk of STEPS steps down through the layer
// they stand in, and each ends on the first face it meets. That is what makes the patches and the short dark fronts of a real sea seen from low down; slopes read on a flat sea make dashes instead.
// The solver's own slope is under all of it: a swell's front is looked at more squarely than its back.
// Light: at each of those places the drawn slopes, and two facets of the slopes too small to draw, count by what the eye sees of them and mirror the sky map by Fresnel's law, or the rock where rock
// stands in the way (sea/shore.bin, tools/shore.py). The rest is the water's own colour: dark out at sea, greener near the rock, milky where bubbles are in it, and the rock itself where it lies shallow.
// Foam hides all that where it lies: white in daylight, its lumps lit by the low sun, blue in the rock's shade as the photographs have it.
// Fitted to the photographs (page units, tools/sky): waves and mirror by level, spread and contrast size by size in the parts of 3150 and 3130 that hold no foam. The phone draws its sky bluer than that
// sky's mirror in the water, hence U.mirror; the wind is what the water's look asks for, more than the weather model's 3.5 m/s. (U.tall, the waves' height against the wind's own; U.fine and U.steep, their
// slopes band by band, near and far; U.rest, the slopes too small to draw; U.turn: near to, far from, m; U.gust, how unevenly the wind roughens the water, in patches some 10 to 20 m wide, near by only.)
// U.most: the sky mirrored is never brighter (the burnt-out disc the phone drew round the sun is far wider than the sun, and would strew the sea with glints).
// U.pale: but a sky without blue in it (red over blue from .6 to .95) is mirrored up to its red, .x, and with one and the same factor .w for all colours: cut colour by colour a white sky came back brown-green. All four chosen, after 3209; the north's sky never gets there.
// U.glint: the sun's own glitter: its strength (chosen, .15 of the light there is: 3180 and 3186 were taken with a third to a fifth of the page's exposure, and the page does not close so far), the share of the slopes' spread that is not drawn as lines and its least (chosen: narrower makes sparks, wider a white plate), the most a line may shine. ?glint=0 leaves it out.
// U.skylight: what a level white face has from the sky alone, and U.milk, water full of bubbles in full daylight: measured in the gully's shade in that morning's burst (tools/water).
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, Break, Discard, int, vec2, vec3, vec4, float, uniform, positionGeometry, instanceIndex, positionWorld, cameraPosition, cameraProjectionMatrix, cameraProjectionMatrixInverse, cameraViewMatrix, cameraWorldMatrix, normalize, length, smoothstep, max, min, exp, mix, screenUV, viewportTexture, viewportDepthTexture, select, dot, reflect, refract, atan, sin, step, clamp, sqrt, texture, texture3D, varying, varyingProperty } from 'three/tsl';
import { createWindWaves } from 'daedala/solvers/windwaves';
import { slopeAccount, cascadeSlopeVariance, fresnel } from 'daedala/nodes/sea';
import { createWater } from './water.js';
import { createFoam } from './foam.js';
import { ask } from '../shared/ask.js';
import { createSplash } from './splash.js';
import { createRelief } from './relief.js';
import { createWet } from './wet.js';
import { createStorm } from './storm.js';

const LINES = 8, STEPS = [32, 16], LONG = 2.6, EYE = 4.6, WAVES = 31, SOLVED = 420, SWELL = 1500, RADIUS = 14000, SEGS = 640, LEAD = 60, BLOWS = [Math.cos(0.4), Math.sin(0.4)];   // (LEAD: how long a storm has blown when it is there at once, s; BLOWS: where the wind goes, east and south)
const color = a => uniform(new THREE.Color().setRGB(...a, THREE.LinearSRGBColorSpace));
export async function createSea(ctx, sky) {
  const { renderer, scene, camera, onFrame, params } = ctx.app, wind = +(params.get('wind') ?? 6.5), dir = `${ctx.data}/sea/`;
  const shoreMeta = await ask(dir + 'shore.json').then(r => { if (!r.ok) throw new Error('the shore map is missing'); return r.json(); }), shore = shoreMaps(shoreMeta, new Uint8Array(await ask(dir + shoreMeta.file).then(r => r.arrayBuffer())));
  const water = await createWater(ctx), foam = await createFoam(ctx, water);
  // (short waves from all round, as before a rocky shore that throws them back: a sea of short crests)
  const chop = createWindWaves(renderer, { wind, heading: 0.4, fetch: 9000, cutoff: +(params.get('cutoff') ?? 4), size: 256, cascades: 3, slopes: 'measured-tail', confused: 0.85, whitecaps: 34, seed: 11 });
  // (the largest band's slopes and heights are kept evened out as well, by halves: far out a line of sight that ends a little higher ends metres farther on, among other waves, and the sea there boiled from picture to picture)
  { const s = chop.textures[0].slope; s.generateMipmaps = true; s.minFilter = THREE.LinearMipmapLinearFilter; s.anisotropy = 4; }
  const U = {
    // storm: how much steeper the wind's waves are than that morning, how much taller the longer ones far out, the share of the whitecaps of a wind of 15 m/s, k (storm.js); caps: the stage of their foam, and from .. to how much of one's foam is seen
    storm: uniform(new THREE.Vector4(1, 1, 0, 0.4)), caps: uniform(new THREE.Vector4(3.6, 0.08, 0.5, 2.3)),
    deep: color([0.0028, 0.017, 0.026]), green: color([0.0115, 0.0215, 0.0235]), rock: color([0.055, 0.045, 0.036]), mirror: uniform(new THREE.Vector3(1.27, 1.22, 0.975)), dim: uniform(new THREE.Vector3(1.2, 0.55, 0.5)), bed: uniform(1),
    tall: uniform(new THREE.Vector2(1.9, 0.5)), fine: uniform(new THREE.Vector3(1.7, 2.35, 1.65)), gust: uniform(0.4), steep: uniform(new THREE.Vector3(6.5, 2.8, 0.86)), turn: uniform(new THREE.Vector2(45, 110)), rest: uniform(new THREE.Vector2(0.35, 1.1)), long: uniform(new THREE.Vector4(0.33, 1.2, 30, 360)), most: color([0.46, 0.6, 0.9]), glint: uniform(new THREE.Vector4(0.15, 0.5, 0.015, 8)), pale: uniform(new THREE.Vector4(8, 0.6, 0.95, 1.22)), few: uniform(60), mid: uniform(0.3), spread: uniform(0.5), brim: uniform(0.06),
    haze: uniform(22000), shoal: uniform(25), level: uniform(ctx.place.sea), centre: uniform(new THREE.Vector2()), pixel: uniform(0.0008),
    // foam and milky water: white in light (a share), how far round its lumps the sun's light gets (it shines through them a little), skylight, milk; how fast bubbles hide what is below, 1/m; how deep water must be for the wind's waves, m; how high froth stands where water breaks, in the water's depth; how steep the lumps of thin, of thick and of boiling foam are that are too small to draw; lee: between rocks the wind's waves are low: from .. to that far from dry rock, m, and the least share of them
    // (aired: the water's own light where foam lies or lately lay: fine bubbles stay in it as long as the foam does and send light back that has gone a metre or two through green water: read from between the foam in photograph 3118. outside: how much more
    // offing: the water's own light far out, which 3118 and 3120 both come down to where no sky is mirrored (measured). outside, towards: how much more or less sky than the mirror's own is seen there, and that against the sun (fitted so that the sea's mean is the photographs', and against the sun no darker than it was). behind: a face that leans away from the eye is hidden by its own crest; what is seen in its place is a neighbour that just faces the eye: no face leans less towards it than by the first number, and it goes over to that softly, within the second (a mirror at nothing made a crease of every such place, and the creases a net)
    // steep.x is no measured slope of that sea: fitted to the photographs' contrast by size of pattern, about ten times what waves of that height have
    // long: the long waves' height near by, far out, and from .. to where, m; tall.y, steep.x: far out the waves are low and their faces steep: at 2.9 times the wind's own height every line of sight ended on another wave, and the picture fell into crumbs (steep.x is the one number for how strong the open sea's pattern is; behind.x for how light it is); sift: what of a picture point's length on the water is evened out along the sight, what is added to how flat it is seen, the longest, m, and the share of its breadth across: each for itself, so that the long thin lines across the view stay; fall: how fast the finer bands go out there; few, steps, brow, stride: how the walk goes. Chosen so that spread, mean and darkest tenth at 150 to 1200 m are those of 3118 and 3120, and the contrast by size of the pattern as well (300 m, 2400 points across: 10.2 4.5 3.2 2.1 1.2 codes from under 1 to 16 points, the photograph 10.2 4.4 3.1 1.9 1.1), and the sea stands as still from picture to picture as before
    // of the sky the open sea gives back beyond U.turn than U.mirror says: 3118, 3145, 3150 and 3128, 170 to 800 m out, in shares of what 3120 alone had given; the sky over it agrees within 4 %)
    // (fresh: how much brighter the foam with a body is in sun and in shade, for there its own hollows are dark: fitted to the brightest and the middle of fresh foam in 3150, in linear light)
    // (rim: with how little body left, a share, the roofs over the bodies are drawn as the water itself; peak: how much higher than the water so many metres to both sides of it a storm's crest may stand far off, m: chosen)
    // (calms: from .. to where, m, the wind waves' slopes leave a breaker's foam, by which share, and which share of its lumps' lean goes from 110 to 180 m: chosen by pictures of the storm at one instant)
    // (heavy: how far the sky is a closed deck, three times as bright overhead as at the horizon: then foam has its shape from that alone, its lumps' tops lighter and their feet darker; place/daylight.js. How much: chosen; with more of it lumps smaller than a picture point fall into white and grey specks)
    // gloom: how little the sky's light heeds the shade in the foam's own body in a storm. Much beside a sun, whose light its threads throw about; less under clouds, where there is no other light and a front was one even grey wall. daylight.js sets it
    gloom: uniform(0.8), heavy: uniform(0), rim: uniform(0.3), peak: uniform(new THREE.Vector2(1, 2.2)), face: uniform(new THREE.Vector4(15, 9, 1.2, 1)), billow: uniform(new THREE.Vector4(0.75, 0.85, 0.9, 0.7)), ragged: uniform(0.45), evens: uniform(0.7), heals: uniform(2.5), fresh: uniform(new THREE.Vector2(0.96, 1.35)), white: uniform(1), wrap: uniform(0.15), skylight: color([0.115, 0.19, 0.365]), milk: color([0.15, 0.172, 0.17]), aired: color([0.012, 0.05, 0.039]), outside: color([1.295, 1.196, 1.119]), towards: uniform(2.1), behind: uniform(new THREE.Vector2(0.115, 0.03)), brow: uniform(0.3), stride: uniform(0.6), fall: uniform(1), steps: uniform(16), sift: uniform(new THREE.Vector4(0.2, 0.01, 5, 0.7)), offing: color([0.004, 0.036, 0.066]), glare: color([1.14, 1.116, 0.912]), murk: uniform(5), sound: uniform(0.8), froth: uniform(0.1), lump: uniform(new THREE.Vector3(0.3, 0.5, 0.9)), lee: uniform(new THREE.Vector3(1.5, 8, 0.3)), edge: uniform(new THREE.Vector4(0.05, 0.035, 0.6, 0.62)), bead: uniform(0.4), lip: uniform(new THREE.Vector4(0.02, 0.065, 0.35, 0.9)), rolls: uniform(new THREE.Vector2(0.75, 0.5)), under: uniform(0.5), sheen: uniform(0.35), soak: uniform(0.68), ride: uniform(1), calms: uniform(new THREE.Vector4(60, 120, 0.85, 0.8)), crisp: uniform(new THREE.Vector2(0.5, 0.75)), film: uniform(new THREE.Vector2(2.5, 7)), skirt: uniform(2.3), thrown: uniform(new THREE.Vector2(0.045, 0.14)), warm: uniform(0.1), spare: uniform(new THREE.Vector2(60, 80)), nears: uniform(new THREE.Vector2(14, 32)), ground: color([0.17, 0.135, 0.11]), top: uniform(0.3), churn: uniform(0.22),
  };
  // the rings
  // (from right under the eyes on: they began .65 m off, and one who stood at the water and looked down stood in a round hole in it)
  const R = [0, 0.12, 0.25, 0.38, 0.51], deg = 180 / Math.PI, ring = e => EYE / Math.tan(e / deg); for (let e = 82; e > 40; e -= 1.5) R.push(ring(e)); for (let e = 40; e > Math.atan2(EYE, WAVES) * deg; e -= 0.12) R.push(ring(e));
  for (let r = WAVES; r < SWELL; r += r < SOLVED ? Math.min(r * r / EYE * 0.05 / deg, r * (r < 150 ? 0.0125 : 0.025)) : r * 0.05) R.push(r); while (R.at(-1) < RADIUS) R.push(R.at(-1) * 1.25);
  // (one slice of the round, two rows of points from the feet to the horizon, drawn as often as slices are in view: the whole round as points and a list took 16 MB on the card)
  const RINGS = R.length, P = new Float32Array(RINGS * 2 * 3), I = new Uint16Array((RINGS - 1) * 6);
  for (let r = 0; r < RINGS; r++) for (let s = 0; s < 2; s++) { P[(r * 2 + s) * 3] = R[r]; P[(r * 2 + s) * 3 + 1] = s; }
  for (let r = 0, k = 0; r < RINGS - 1; r++) for (const v of [0, 1, 2, 1, 3, 2]) I[k++] = r * 2 + v;
  const g = new THREE.InstancedBufferGeometry(), first = uniform(0, 'int'); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.instanceCount = SEGS;

  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: true, blending: THREE.NoBlending }), bands = chop.bands, share = cascadeSlopeVariance(chop.modes, true);
  // how much of each band of waves the rings can carry as shape, by distance: a row's depth on the water is d^2 / EYE x .0021, a third of the shortest wave's length at the farther mark
  const carried = [[14, 30], [5, 11]], turn = float(int(instanceIndex).add(first).add(int(positionGeometry.y)).mod(SEGS)).mul(2 * Math.PI / SEGS), far = positionGeometry.x, at = vec2(turn.cos(), turn.sin()).mul(far).add(U.centre), flat0 = varying(at), swell = varyingProperty('vec4', 'vSwell'), shear = varyingProperty('vec4', 'vShear'), north = xz => vec2(xz.x, xz.y.negate());
  const pressed = v => v.sub(vec2(dot(shear.xy, v), dot(shear.zw, v)));
  const sunward = params.get('glint') !== '0';
  const mirrors = (c, by) => min(c, max(U.most, vec3(min(c.r, U.pale.x)))).mul(mix(by, vec3(U.pale.w), smoothstep(U.pale.y, U.pale.z, c.r.div(max(c.b, 1e-4)))));
  const outer = d => smoothstep(U.turn.x, U.turn.y, d), shapeAt = (at, far) => bands.slice(0, 2).map((b, c) => texture(chop.textures[c].displacement, chop.tsl.uvOf(at, b)).level(0).xyz.mul(smoothstep(carried[c][1], carried[c][0], far)).mul(c ? mix(U.fine.y, U.steep.y, outer(far)) : mix(U.tall.x, U.tall.y, outer(far)))).reduce((a, b) => a.add(b)).mul(U.storm.x);
  // (the wind's waves need water under them: in a hand's depth a tenth of them is left)
  const sound = deep => exp(deep.max(0).div(U.sound).negate()).oneMinus(), lee = xz => mix(U.lee.z, float(1), smoothstep(U.lee.x, U.lee.y, shore.distance(xz))), churned = stage => min(stage, 2.5).mul(U.churn).add(1);   // (where the sea breaks its short waves are steeper: thrown back by the rock, crossing one another)
  // near the viewer foam has a body (relief.js). Its rim is ragged: where foam is, and how old, is asked for a hand's breadth to the side, this way here and that way there (chosen)
  const BULGE = 0.15, relief = createRelief(ctx, water, foam, (xz, r, roller, carried) => {
    const e = north(xz).toVar(), S = water.shape(e).toVar(), held = max(water.share(e), water.wide(e)).toVar(), n = vec4(0).toVar(), lean = float(0).toVar(), go = carried.comes(e).toVar();
    // (what tears it goes with the water, or the foam would run through a pattern that stands still and flicker: relief.js's two sets)
    for (const k of [0, 1]) n.addAssign(texture3D(foam.heads, vec3(e.add(k ? go.zw : go.xy).div(1.7).add(k * 0.37), water.time.mul(0.35)), 0).mul(carried.fullAt(k)));
    // (on a front's steep face only the broad part of that is left: a pattern seen from above is drawn out there over the whole height, and hung from the front like icicles. What breaks the face is cut in by relief.js, in all three directions)
    const R0 = roller(e).toVar(), loose = smoothstep(0.08, 0.22, R0.z).mul(smoothstep(0.01, 0.08, R0.y)).oneMinus().toVar();
    const off = vec2(n.w.sub(0.5).add(n.y.sub(0.5).mul(0.7).mul(loose)), n.x.sub(0.5).mul(loose.mul(0.6).add(0.4)).add(n.z.sub(0.5).mul(0.7).mul(loose))).mul(0.6).toVar(); If(foam.U.side.mul(R0.y).greaterThan(0.01), () => { const by = foam.U.side.mul(smoothstep(0.01, 0.06, R0.y)).mul(carried.big.z).mul(smoothstep(carried.shy.x, carried.shy.y, shore.distance(xz))).toVar(); for (const k of [0, 1]) off.addAssign(texture3D(foam.heads, vec3(e.add(k ? go.zw : go.xy).div(carried.big.x), k * 0.3), 0).xw.sub(0.5).mul(carried.fullAt(k)).mul(by)); }); const F = water.lies(e.add(off)).x.toVar(), deep = mix(float(99), S.w, held).toVar();
    // (water that falls steeply is white and torn whatever the foam on it was: chosen)
    // (but a film that runs down upright rock is no fall: there the pattern was drawn out into white strokes, metres high)
    const film = smoothstep(0.25, 0.08, deep).toVar(), leans = length(S.yz).toVar(), falls = film.oneMinus().mul(smoothstep(0.02, 0.12, R0.y)).toVar(); F.addAssign(smoothstep(0.5, 1.1, leans).mul(smoothstep(0.6, 1.8, F)).mul(1.8).mul(falls)); F.mulAssign(float(1).sub(falls.oneMinus().mul(smoothstep(0.7, 1.4, leans)).mul(smoothstep(3.4, 2.8, F))));
    // (on water a hand deep over rock foam does not hold together as a net: it lies in patches, which slide off with it, and between them one sees the wet rock: 3120)
    F.subAssign(smoothstep(0.16, 0.04, deep).mul(smoothstep(0.62, 0.38, n.w)).mul(2.2).mul(smoothstep(3.4, 2.6, F))); F.assign(clamp(F, 0, 4.2));
    // (a front is a roller, and stands forward and back by as much as its foam's rim: relief.js)
    const R = roller(e.add(off)).toVar(), steep = smoothstep(0.1, 0.25, R.z).mul(water.share(e)).toVar();
    // (only the front itself boils: the water that runs level behind it is a torn sheet, as 3120 has it. Limits chosen)
    F.assign(mix(F, min(F, n.w.mul(2.6).add(0.8)), smoothstep(0.28, 0.12, R.z).mul(smoothstep(2.9, 3.6, F)).mul(water.share(e))));
    // (it rolls over the water before it: some .5 m ahead of what boils it ends in a round foot, BULGE high, whose rim is as ragged as the foam's: chosen)
    lean.assign(smoothstep(0.08, 0.35, R.y).mul(water.share(e))); If(lean.greaterThan(0), () => { const to = mix(S.x, R.x, lean).add(sqrt(clamp(R.y.sub(0.1).div(0.3), 0, 1)).mul(BULGE).mul(steep)).toVar(); F.assign(max(F, smoothstep(0.1, 0.13, R.y).mul(steep).mul(4))); F.assign(max(F, smoothstep(0.01, 0.12, R.y).mul(smoothstep(0.03, 0.1, R.z)).mul(U.skirt)));   // (and before that foot it runs out into thin foam that lies on the water, a net first: 3150)
      deep.assign(max(deep.add(to.sub(S.x)), deep.mul(0.3))); S.x.assign(to); });
    return vec4(S.x.add(shapeAt(xz, r).y.mul(sound(deep)).mul(churned(F)).mul(lee(xz))), F, deep, smoothstep(U.film.x, U.film.y, shore.distance(xz)));
  });
  m.positionNode = Fn(() => {
    const e = north(at).toVar(), S = water.shape(e).toVar(), X = water.beyond(e).mul(smoothstep(SWELL, SWELL * 0.6, far)).toVar(), held = max(water.share(e), water.wide(e)).toVar(), w = shapeAt(at, far).mul(sound(mix(float(99), S.w, held))).mul(churned(water.lies(e).x)).mul(lee(at)).toVar(), froth = float(0).toVar();
    // (where a storm's waves cross, the solver throws up a peak a step or two wide: 45 m off a white cone, 4 m tall, stood over the crests for a second or two. A crest is as high on both sides of a place along one line at least; what stands over that along every line is such a peak, and most of it is taken off, its slope with it)
    const less = vec2(0).toVar(); If(foam.U.side.greaterThan(0).and(far.greaterThan(relief.U.fade.x)).and(far.lessThan(130)), () => { const D = U.peak.y, G = D.mul(Math.SQRT1_2), high = (x, z) => water.A.plain(water.A.T.shape, e.add(vec2(x, z))).x.toVar(), [a, b, c, d] = [high(D, 0), high(D.negate(), 0), high(0, D), high(0, D.negate())];
      const over = S.x.sub(max(a.add(b), c.add(d), high(G, G).add(high(G.negate(), G.negate())), high(G, G.negate()).add(high(G.negate(), G))).mul(0.5)).sub(U.peak.x).max(0).toVar(), much = water.share(e).mul(foam.U.side).mul(smoothstep(relief.U.fade.x, relief.U.fade.y, far)).toVar(), w = over.div(over.add(0.3)).toVar();
      S.x.subAssign(over.mul(w).mul(much)); less.assign(vec2(a.sub(b), c.sub(d)).div(D.mul(2)).sub(S.yz).mul(w.mul(w.oneMinus().add(1))).mul(much)); });
    // (and its crest is no cut line: torn up and down by a hand to a forearm, in tufts that go along with it: chosen)
    If(foam.U.side.greaterThan(0).and(far.greaterThan(36)).and(far.lessThan(150)), () => { S.x.addAssign(texture(foam.tile, vec2(at.y.add(at.x.mul(0.3)), at.x.mul(0.15).add(water.time.mul(0.7))).div(5)).depth(0).level(5).z.sub(0.45).mul(U.ragged).mul(foam.U.side).mul(smoothstep(36, 46, far)).mul(smoothstep(150, 110, far)).mul(smoothstep(0.8, 2, S.x)).mul(smoothstep(2, 3.2, water.lies(e).x))); });
    If(far.lessThan(130), () => { const b = water.rock(e).w.toVar(); If(b.greaterThan(0.02), () => { froth.assign(foam.rise(e, smoothstep(U.film.x, U.film.y, shore.distance(at))).mul(b).mul(clamp(S.w.mul(U.froth), 0.06, U.top))); }); });
    // (where foam has a body the rings stand over its highest lumps: each line of sight goes down from there to what it meets)
    // (a gap a few metres wide in the white of a storm's crest was a pane of blue glass in it, with the rock's brown mirrored: what has white water on both sides of it, U.heals m off, is white too)
    const heal = float(0).toVar(); If(foam.U.side.mul(U.heals).greaterThan(0).and(far.greaterThan(34)).and(far.lessThan(140)).and(S.x.greaterThan(0.6)), () => { const l = (x, z) => water.lies(e.add(vec2(x, z).mul(U.heals))).x; heal.assign(max(min(l(1, 0), l(-1, 0)), min(l(0, 1), l(0, -1))).mul(foam.U.side).mul(smoothstep(0.6, 1.2, S.x)).mul(smoothstep(34, 42, far)).mul(smoothstep(140, 110, far))); });
    const rise = float(0).toVar(), W = relief.weight(far).toVar(); If(W.greaterThan(0), () => {
      rise.assign(froth.negate());
      const s = float(0).toVar(), top = float(-99).toVar(); for (const [a, b] of [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]]) { const q = e.add(vec2(a, b)); const Q = water.shape(q).toVar(), f = water.lies(q).x.toVar(); s.assign(max(s, f.add(smoothstep(0.5, 1.1, length(Q.yz)).mul(smoothstep(0.6, 1.8, f)).mul(1.8)).min(4.2))); top.assign(max(top, Q.x)); }
      froth.assign(mix(froth, max(top.sub(S.x), 0).min(1.2).add(foam.tallest(s, S.w)).add(smoothstep(2, 3, s).mul(BULGE + 0.3)).add(0.03).mul(smoothstep(0, 0.05, s)), W)); rise.addAssign(froth); w.x.mulAssign(W.oneMinus()); w.z.mulAssign(W.oneMinus());
    });
    // (how the way the water has come changes from place to place, where the foam is laid by it: the painted foam is read as coarsely as a picture point is wide on the pattern pressed together so; foam.js, body)
    const press = vec4(0).toVar(); If(far.greaterThan(relief.U.fade.x.sub(2)).and(far.lessThan(250)), () => { const came = (x, z) => water.drift(e.add(vec2(x, z).mul(0.5))), E = came(1, 0).sub(came(-1, 0)).toVar(), N = came(0, 1).sub(came(0, -1)).toVar(); press.assign(vec4(E.x, N.x, E.y, N.y)); press.mulAssign(smoothstep(foam.U.press.x, foam.U.press.y, length(press)).mul(foam.U.press.z).mul(max(water.share(e).oneMinus(), smoothstep(U.film.x, U.film.y, shore.distance(at))))); });
    shear.assign(press);
    swell.assign(vec4(X.y.add(less.x), X.z.add(less.y).negate(), rise, heal));
    return vec3(at.x.add(w.x), U.level.add(S.x).add(X.x).add(w.y).add(froth).sub(far.mul(far).div(2 * 7.43e6)), at.y.add(w.z));   // (the Earth's radius and a sixth: the air bends the light down)
  })();
  const rest = slopeAccount({ wind: { speed: wind } }, chop).rest, tall = Math.sqrt(chop.variance(40)[0]), small = Math.sqrt(chop.variance(40)[1]);
  // (the picture so far and its depth, each copied once: a viewport node of its own for every look would copy the whole picture as many times)
  const depth = viewportDepthTexture(screenUV, null, new THREE.DepthTexture(1, 1, THREE.FloatType)), below = viewportTexture(screenUV, float(0), new THREE.FramebufferTexture());
  const sun = ctx.light.dir, sunFlat = Math.hypot(ctx.light.dir.value.x, ctx.light.dir.value.z);
  m.colorNode = Fn(() => {
    const p = vec3(positionWorld).toVar(), flat = vec2(flat0).toVar(), stands = vec4(0).toVar(), lit = vec2(1).toVar(), veil = vec2(0).toVar(), wall = float(0).toVar(), W = relief.weight(length(flat.sub(cameraPosition.xz))).toVar();
    // (down from over the highest lumps to the foam or the water this line of sight meets first)
    If(W.greaterThan(0), () => {
      const [a, b, before] = relief.at(screenUV).map(q => q.toVar()); veil.assign(before.xy.mul(vec2(length(vec3(p.sub(cameraPosition))).div(length(p.xz.sub(cameraPosition.xz))), W))); If(a.x.greaterThan(0), () => {
        // (the rings stand over the highest lumps, so by their own distance a breaker right before the eye was half painted already where its foam is still a good way off, and paint laid from above hung down its face in upright strips. In a storm what counts is how far off that foam is)
        W.assign(mix(W, max(W, smoothstep(relief.NEAR * 1.02, relief.NEAR * 1.25, a.x)), foam.U.side.mul(step(length(flat.sub(cameraPosition.xz)), relief.NEAR * 2.5)))); W.assign(min(W, smoothstep(44, 38, a.x))); const d = p.sub(cameraPosition).toVar(); p.assign(cameraPosition.add(d.mul(a.x.div(length(d.xz))))); flat.assign(p.xz); stands.assign(vec4(b.xy, a.yz)); lit.assign(mix(vec2(1), vec2(a.w, b.z), W)); W.mulAssign(b.w.oneMinus()); wall.assign(b.w.mul(before.z.mul(0.3).add(0.68))); }).ElseIf(a.x.lessThan(0), () => { W.assign(0); }).ElseIf(p.y.greaterThan(cameraPosition.y.sub(length(p.xz.sub(cameraPosition.xz)).mul(0.02))).and(W.greaterThan(0.5)).or(swell.z.greaterThan(0.02).and(length(p.xz.sub(cameraPosition.xz)).greaterThan(2.2)).and(W.greaterThan(foam.U.side.mul(U.rim)))), () => { wall.assign(-1); });   // (at the horizon and over it only what such a line meets is drawn, not the roof over it; and nowhere the roofs' rim, where they sink to the water: a line that passes over all there is under them meets the water behind. But where the bodies end, 36 to 42 m off, a roof is as good as the water itself and a storm's wave behind it may hide what follows: left out there, it was a black stroke along the crest)
    });
    const E = cameraPosition.sub(p).toVar(), dist = length(E).toVar(), v = E.div(dist).toVar(), g = normalize(v.xz).negate().toVar(), across = dist.mul(U.pixel).toVar();
    const behindAt = uv => { const q = cameraWorldMatrix.mul(cameraProjectionMatrixInverse.mul(vec4(uv.x.mul(2).sub(1), uv.y.oneMinus().mul(2).sub(1), depth.sample(uv).r, 1)).toVar()).toVar(); return q.xyz.div(q.w); };
    const c = vec3(0).toVar(), cover = vec3(0).toVar(), clear = float(0).toVar();
    // (with a depth of its own written, below, the card no longer leaves out what rock hides before it is worked out: so that is asked first)
    // (thin foam before a rock: the rock is seen through it)
    const ground = length(behindAt(screenUV).sub(cameraPosition)).toVar();
    // (what a nearer wave hides: with a depth of its own the card draws it all the same, and it is thrown away afterwards; in a storm that is half of the time. Where bodies stand, both would show the same. Only where a line passes over all of them the nearest is not drawn, and what lies behind it is)
    // (and a point that is not drawn goes the short way too, below: on the card `discard` alone does not end the work on it)
    If(wall.lessThan(0), () => { ground.assign(-1); });
    { const z = relief.at(screenUV), own = length(flat0.sub(cameraPosition.xz)); If(z[2].w.greaterThan(0).and(own.greaterThan(z[2].w.mul(1.004).add(0.05))).and(z[0].x.notEqual(0).or(z[2].w.greaterThan(relief.U.fade.y))), () => { ground.assign(-1); }); }
    If(ground.lessThanEqual(dist), () => { If(ground.lessThan(0).or(veil.y.lessThan(0.02)).or(veil.x.greaterThan(ground)), () => { Discard(); }); c.assign(below.sample(screenUV).rgb); }).Else(() => {
    // the solver's water here: its slope, how deep it is, the foam and the bubbles on it
    const e = north(flat).toVar(), S = water.shape(e).toVar(), base = vec2(S.y, S.z.negate()).add(swell.xy).toVar(), F = water.lies(e).toVar(), held = max(water.share(e), water.wide(e)).toVar(), quiet = sound(mix(float(99), S.w, held)).mul(churned(F.x)).mul(lee(flat)).toVar();
    // (a front leans out over the dry cells beside it, a hand or two. Such foam was met there and then thrown away, for want of water under it, below: where no rock is drawn close behind, a black hole stood in the white water at a rock's edge. .3: as if the front's own water went on there, m, chosen)
    If(foam.U.side.greaterThan(0).and(stands.w.greaterThan(0)).and(S.w.lessThan(0.012)).and(ground.sub(dist).greaterThan(0.4)), () => { S.w.assign(0.3); });
    // (in a storm the thin sheets that run off the rocks are painted, not built: as bodies they were smooth white blocks; wall: relief.js)
    If(foam.U.side.greaterThan(0), () => { If(wall.equal(0), () => { wall.assign(0.8); }); W.mulAssign(mix(float(1), smoothstep(0.12, 0.35, S.w), foam.U.side.mul(water.share(e)).mul(smoothstep(3.1, 2.5, stands.w)))); wall.mulAssign(foam.U.side.mul(water.share(e)).mul(smoothstep(0.6, 1.1, length(S.yz))).mul(smoothstep(0.3, 0.9, S.w))); });
    If(dist.greaterThan(90), () => { base.assign(water.evened(e).mul(held).mul(vec2(1, -1)).add(swell.xy)); });
    // (over dry cells the sheet lies hidden in the rock, but the rock's own shape is finer than a cell and may let it show: where there is no water nothing is drawn; a film's rim thins out)
    // (bare: nothing is drawn behind the water there, no ground, only sky: then the thinnest film of it is deep water. But what runs down a hill nobody drew, a metre and more over the calm sea, is left out, and where the solver has none there is land, drawn or not: no sea stands on it. The solver's ground has the lighthouse in it as a hill, and hills beyond the survey's rim)
    const bare = length(behindAt(screenUV).sub(cameraPosition)).greaterThan(dist.add(150)), thin = mix(float(1), select(bare, step(mix(0.003, length(S.yz).mul(0.3).add(0.15), smoothstep(0.8, 1.4, S.x.sub(water.surge)).mul(water.share(e).oneMinus())), S.w), smoothstep(0.002, 0.012, S.w)), held).toVar(); If(held.lessThan(1), () => { thin.mulAssign(water.land(e).mul(water.share(e).oneMinus()).oneMinus()); });
    // (the last film of it, a few millimetres, is wet.js's: laid on the rock as that is, not on the solver's cells)
    If(water.share(e).greaterThan(0.5).and(dist.lessThan(20)).and(bare.not()).and(S.w.lessThan(0.008)), () => { thin.assign(-1); });
    // (land without a picture, in a gap between the rocks' pieces or beyond the survey: the ground as the solver has it, plain rock in sun and shade, lost in haze where it knows no more. Not round the lighthouse: chosen)
    If(thin.lessThanEqual(0), () => { If(thin.lessThan(0).or(bare.not()).or(p.y.greaterThan(cameraPosition.y.sub(0.2))).or(length(flat.sub(vec2(TOWER[0], TOWER[1]))).lessThan(10)).or(held.lessThan(0.02)), () => { Discard(); });
      const n = normalize(vec3(base.x.negate(), 1, base.y.negate())); c.assign(mix(below.sample(screenUV).rgb, U.ground.mul(U.skylight.mul(shore.sky(flat)).add(U.glare.mul(max(dot(n, sun), 0)).mul(shore.sunlit(flat, p.y)))), held)); }).Else(() => {
    const toSun = vec2(sun.x, sun.z).div(sunFlat).toVar();
    const low = max(v.y.div(max(length(v.xz), 0.05)).sub(dist.div(7.43e6)).add(dot(base, g)), 0.0004).toVar(), near = max(smoothstep(U.shoal, 3, shore.distance(flat)), smoothstep(8, 3, ground.sub(dist))).toVar(), open = float(1).toVar(), day = vec3(U.skylight).toVar(), dim = vec3(1).toVar(), wet = float(1).toVar();
    // (the sun does not get everywhere between the rocks, nor all of the sky; what lies in the shade, the water's own colour and the rock it mirrors, is darker by as much)
    If(near.greaterThan(0), () => { open.assign(shore.sunlit(flat, p.y)); day.mulAssign(shore.sky(flat)); If(W.greaterThan(0), () => { open.mulAssign(lit.x); day.mulAssign(mix(lit.y, 1, select(stands.w.greaterThan(3.1), 0.1, 0.25).mul(U.heavy.oneMinus()).add(U.heavy.mul(U.gloom)))); });
      // (white water in the shade is lit by the sunlit white water beside it too. In 3150 shaded foam far from any sun has 2.6 times as much blue as red, near sunlit foam 1.6 to 1.8, under the sky alone it would have 4. thrown: what rock and sea all round give, and what foam in the sun does when all round is in it, shares of the sun's light)
      // (warm: thrown.x at one's feet, where the rock one stands on throws its light too: the thin foam in the shade by the eye of 3120 has 1.3 times as much blue as red, the thick 2.6; here 2: chosen between)
      If(open.lessThan(0.98).and(max(stands.w, F.x).greaterThan(0.5)).and(dist.lessThan(120)), () => { const near = float(0).toVar(); for (const [a, b] of [[0.7, -0.6], [-0.9, 0.4]]) near.addAssign(shore.sunlit(flat.add(vec2(a, b)), p.y)); day.addAssign(U.glare.mul(mix(U.warm, U.thrown.x, smoothstep(4, 14, dist)).add(U.thrown.y.mul(near.mul(0.5)))).mul(open.oneMinus()).mul(mix(lit.y, 1, 0.3))); }); const full = U.skylight.add(ctx.light.sun.mul(sun.y)); dim.assign(day.add(ctx.light.sun.mul(sun.y).mul(open)).div(full)); });
    // where it runs out on the rock, near by. lap: how much of it is there, 0 to 1. It comes up over the first U.edge.x metres of depth, by the height it stands over the rock that is drawn and by the solver's own depth, whichever is less (a film a finger thick is no
    // pool in every hollow the solver does not know), and its line wanders by U.edge.y of height, in tongues a hand and an arm wide (chosen by photographs 3120, 3130). bead: the line of bubbles along it
    const lap = float(1).toVar(), bead = float(0).toVar(), close = smoothstep(26, 14, dist).mul(held).mul(bare.select(0, 1)).toVar(); If(close.greaterThan(0), () => {
      const t = min(ground.sub(dist).mul(max(v.y, 0.12)), S.w.mul(2)).toVar(); If(t.lessThan(U.edge.x.add(U.edge.y).mul(1.6)), () => {
const look = (size, turn, level) => texture(foam.tile, vec2(flat.x.mul(turn).add(flat.y), flat.y.mul(turn).sub(flat.x)).div(Math.hypot(1, turn) * size)).depth(0).level(level), wide = clamp(look(6.4, 0.3, 6).z.sub(0.28).div(0.39), 0, 1), small = clamp(look(3.1, -0.7, 4.5).z.sub(0.18).div(0.6), 0, 1), n = wide.mul(0.6).add(small.mul(0.4)).toVar();   // (their shapes are the photographed foam's, seen from far)
        lap.assign(mix(float(1), smoothstep(0, U.edge.x, t.sub(n.mul(U.edge.y))), close)); bead.assign(smoothstep(0.02, 0.25, lap).mul(smoothstep(0.8, 0.3, lap)).mul(smoothstep(0.5, 0.9, look(2.3, 1.3, 1).z)).mul(smoothstep(0.3, 1.2, F.x)).mul(smoothstep(2, 4.5, dist)).mul(close));
      });
    });
    const way0 = float(9).toVar(); If(near.greaterThan(0), () => { way0.assign(length(behindAt(screenUV).sub(p))); If(W.greaterThan(0), () => { way0.assign(length(behindAt(screenUV).sub(cameraPosition)).sub(dist)); }); wet.assign(smoothstep(0, 0.012, way0.mul(max(v.y, 0.2)))); });
    // near by foam is lit by its own shape: the side to the sun, as far as its light gets through what stands before it; the sky as far as the hollow is open, and what white foam throws back into its own hollows
    const shaped = () => { const n = vec3(stands.x, sqrt(float(1).sub(dot(stands.xy, stands.xy)).max(0)), stands.y).toVar(); return day.mul(U.fresh.y).mul(mix(n.y.mul(0.35).add(0.65), n.y.mul(n.y).mul(0.12).add(0.82), U.heavy)).mul(select(stands.w.greaterThan(3.1), 1, mix(lit.y, 1, U.heavy.mul(0.65).add(0.15)))).add(U.glare.mul(U.fresh.x).mul(max(dot(n, sun).add(0.35), 0).div(1.35)).mul(open)).add(U.glare.mul(open.mul(lit.y).mul(0.16))); };
    const mass = W.greaterThan(0.999).and(stands.w.greaterThan(3.1)).toVar();
    // (nor under a closed sheet of foam with a body: what follows would be hidden whole)
    const shut = W.greaterThan(0.999).and(stands.z.greaterThan(0.985)).and(lap.greaterThanEqual(1)).and(mass.not()).toVar();
    // (in a front's mass no water's surface is to be seen: white foam, and milky water where it gapes)
    If(mass, () => { c.assign(mix(U.milk.mul(dim), shaped().mul(U.white).mul(0.9), clamp(stands.z, 0, 1).mul(wet))); cover.assign(vec3(1, 1, 0)); }).ElseIf(shut, () => { c.assign(shaped().mul(U.white).mul(clamp(stands.z, 0, 1).mul(wet))); cover.assign(vec3(stands.z, stands.z, 0)); }).Else(() => {
      // (far1: in a storm the far sea is one of long crests: there the shorter waves give way to them. Chosen)
      const away = outer(dist).toVar(), far1 = away.mul(U.storm.w.sub(0.4).max(0).div(0.6)), height = mix(U.tall.x, U.tall.y, away).mul(quiet).mul(U.storm.x).toVar(), steep = mix(U.fine, U.steep, away).mul(mix(0.35, 1, quiet.min(1.6))).mul(U.storm.x).mul(vec3(1, far1.mul(-0.75).add(1), far1.mul(-0.75).add(1))).toVar(), long = mix(U.long.x, U.long.y, smoothstep(U.long.z, U.long.w, dist)).mul(U.storm.y).toVar();
      // the walk: waves whose height is less than a picture point's own are evened out; near by the rings stand in the waves already, and only the long ones' height is left to it
      const s0 = height.mul(tall), sl = s0.mul(long).mul(LONG), calm = s => across.div(U.few.mul(max(s, 1e-4))).pow(2).add(1).inverseSqrt(), c0 = calm(s0).mul(far1.mul(-0.6).add(1)).toVar(), cl = calm(sl).toVar(), up1 = steep.y.mul(calm(steep.y.mul(small))).mul(smoothstep(carried[1][0], carried[1][1], dist)).mul(smoothstep(130, 70, dist)).toVar(), up0 = height.mul(c0).mul(smoothstep(carried[0][0], carried[0][1], dist)).toVar(), upl = height.mul(long).mul(LONG).mul(cl).toVar();
      const uneven = smoothstep(65, 110, dist).toVar(), reach = min(length(vec3(up0.mul(tall), upl.mul(tall), up1.mul(small))).mul(2.3).add(across).div(low), 1500).toVar(), full = smoothstep(U.spare.x, U.spare.y, dist).toVar(), steps = int(mix(mix(float(STEPS[0]).mul(mix(0.5, 1, full)), float(STEPS[1]), smoothstep(60, 130, dist)), U.steps, smoothstep(180, 420, dist)).mul(mix(1, U.under, W.mul(clamp(stands.z, 0, 1))))).toVar();   // (full: nearer than U.spare, m, a picture point covers a few millimetres of water: half the steps and half the lines' mirrors do; chosen, compared picture by picture; under foam with a body, by how much that hides, down to U.under of the steps)
      const faces = low.sub(dot(base, g)).max(0).toVar(), gap = min(across.div(faces.add(U.sift.y)).mul(U.sift.x), U.sift.z).mul(smoothstep(35, 75, dist)).toVar(), slopeAt = (c, q) => texture(chop.textures[c].slope, chop.tsl.uvOf(q, bands[c])).level(0), to = q => vec2(q.x.mul(CS).add(q.y.mul(SN)), q.y.mul(CS).sub(q.x.mul(SN))).div(LONG),
        broadAt = (q, by) => { const side = d => chop.tsl.uvOf(by(d), bands[0]).sub(0.5 / chop.size); return texture(chop.textures[0].slope, chop.tsl.uvOf(by(q), bands[0])).grad(side(vec2(g.y.negate(), g.x).mul(across.mul(U.sift.w).mul(smoothstep(35, 75, dist)))), side(g.mul(gap))); }, CS = 0.76, SN = 0.65;   // (xy the slope, w the height; the long waves are the first band's, turned and LONG times as long)
      // (four lines to a vector: their offsets in the picture point's height, closer together towards its middle and reaching a little into its neighbours, as a lens does, where each ends, the slope there, whether it has ended, how high the water stood over it a step before)
      const fours = Array.from({ length: LINES / 4 }, (_, g) => ({ off: vec4(...[0, 1, 2, 3].map(i => { const u = (4 * g + i + 0.5) / LINES * 2 - 1; return Math.sign(u) * (1 - Math.sqrt(1 - Math.abs(u))); })).mul(across.mul(U.spread)), hit: vec4(reach).toVar(), sx: vec4(0).toVar(), sz: vec4(0).toVar(), found: vec4(0).toVar(), over: vec4(-1000).toVar() })), k0 = reach.negate().toVar(), was = vec2(0).toVar(), begin = max(mix(float(-1.57), float(-1), smoothstep(45, 65, dist)), dist.mul(-0.5).div(reach)).toVar(), k = reach.mul(begin).toVar(), even = reach.mul(begin.oneMinus()).div(float(steps)).toVar();
      Loop({ start: int(0), end: steps, type: 'int', condition: '<=' }, ({ i }) => {
        // (near by the walk begins higher than it ends deep, over nearly every crest: where it began inside one, all the lines met the water at that single place, and its finest ripples stood there as white dots)
        const q = flat.add(g.mul(k)).toVar(), a = broadAt(q, d => d).toVar(), l = broadAt(q, to).toVar();
        const s = a.xy.mul(c0).add(vec2(l.x.mul(CS).sub(l.y.mul(SN)), l.y.mul(CS).add(l.x.mul(SN))).mul(long).mul(cl)).mul(steep.x).toVar(), high = a.w.mul(up0).add(l.w.mul(upl)).add(k.mul(low)).toVar();
        If(up1.greaterThan(0), () => { high.addAssign(slopeAt(1, q).w.mul(up1)); });
        for (const { off, hit, sx, sz, found, over } of fours) {
          const now = vec4(high).sub(off).toVar(), above = step(0, now).toVar(), first = above.mul(found.oneMinus()).toVar(), t = clamp(over.negate().div(max(now.sub(over), 1e-6)), 0, 1).toVar();
          hit.addAssign(mix(vec4(k0), vec4(k), t).sub(hit).mul(first)); sx.addAssign(mix(vec4(was.x), vec4(s.x), t).sub(sx).mul(first)); sz.addAssign(mix(vec4(was.y), vec4(s.y), t).sub(sz).mul(first));
          found.assign(max(found, above)); over.assign(now);
        }
        If(fours.reduce((n, f) => n.add(dot(f.found, vec4(1))), float(0)).greaterThan(LINES - 0.5), () => { Break(); });   // (every line has met the water)
        k0.assign(k); was.assign(s);
        // (far out the walk is hundreds of metres long: in even steps it went past whole waves, and from row to row past others, and foam and water lay in stripes. So there it goes on by as much as it stands over the water, by U.stride of the way to where it would meet a slope of U.brow, and at the least so far that it gets to its end)
        const free = fours.reduce((n, f) => { const c = f.found.mul(1000).sub(f.over).toVar(); return min(n, min(min(c.x, c.y), min(c.z, c.w))); }, float(1000)).max(0);
        k.addAssign(mix(even, max(free.div(low.add(U.brow)), reach.sub(k).div(max(float(steps.sub(i)), 1)).mul(mix(U.stride, 1, float(i).div(float(steps))))), uneven));
      });
      // (a line that met nothing ends where the walk did, on the water it saw last: on level water it mirrored the white sky over the horizon, a white dot)
      for (const f of fours) { f.hit.assign(mix(vec4(k0), f.hit, f.found)); f.sx.assign(mix(vec4(was.x), f.sx, f.found)); f.sz.assign(mix(vec4(was.y), f.sz, f.found)); }
      // the finer bands, each as far as a picture point can tell its waves apart, and what is left to slopes not drawn
      const each = across.div(low.add(0.1)).div(LINES).toVar(), w = [c0.mul(gap.mul(Math.sqrt(bands[0].from * bands[0].to) / (2 * Math.PI)).pow(2).add(1).inverseSqrt()).toVar(), ...bands.slice(1).map((b, i) => smoothstep(Math.PI / Math.sqrt(b.from * b.to), Math.PI / b.to, across).mul(max(each.div(i ? 0.06 : U.mid), 1).pow(U.fall.negate())).toVar())];
      const sd = vec2(rest.up, rest.cross).mul(mix(U.rest.x, U.rest.y, away)).mul(U.storm.x.mul(U.storm.x)).toVar(); share.forEach((v2, c) => sd.addAssign(vec2(v2.up, v2.cross).mul([steep.x, steep.y, steep.z][c].pow(2)).mul(w[c].mul(w[c]).oneMinus()))); sd.assign(max(sd, vec2(1e-5)).sqrt());
      const patch = clamp(slopeAt(0, vec2(flat.x.mul(0.8).add(flat.y.mul(0.6)), flat.y.mul(0.8).sub(flat.x.mul(0.6))).div(5)).w.div(tall), -2, 2).toVar(), rough = exp(patch.mul(U.gust).mul(away.oneMinus())).toVar();
      const light = vec3(0).toVar(), through = float(0).toVar(), sum = float(0).toVar(), turned = away;
      const soft = float(0.03).add(sd.x.mul(2).mul(near)).toVar(), rock = U.rock.mul(dim).toVar();   // (the rock's outline in the mirror is as soft as the slopes too small to draw make it: else it stands on the ripples as thin lines, like a map's; rock mirrored in shaded water is shaded rock)
      const mirror = U.mirror.mul(mix(vec3(1), U.outside.mul(mix(1, U.towards, smoothstep(0, 0.7, dot(g, normalize(sun.xz))))), away)).toVar();
      const lines = Array.from({ length: LINES }, (_, i) => { const { hit, sx, sz } = fours[i >> 2], c = 'xyzw'[i & 3]; return { q: flat.add(g.mul(hit[c])).toVar(), s: vec2(sx[c], sz[c]).add(base).toVar() }; });
      // (sun and shade lie on the waves, not on a level sheet: asked for where the lines of sight end, at the height the water has there. So a shadow's rim is broken by the crests that stand out of it, as in 3118)
      If(near.greaterThan(0).and(dist.greaterThan(12)).and(W.lessThan(0.99)), () => {
        const o = float(0).toVar(); Loop({ start: int(0), end: int(4), type: 'int', condition: '<', name: 'four' }, ({ four }) => { const [hit, off] = ['hit', 'off'].map(k => vec4(fours[0][k].xz, fours[1][k].yw).element(four)), far = float(hit).toVar(); o.addAssign(shore.sunlit(flat.add(g.mul(far)), p.y.add(off.sub(far.mul(low)))).mul(0.25)); });   // (one asked four times, not four beside each other: Safari has little room)
        open.assign(mix(open, o, smoothstep(12, 20, dist).mul(W.oneMinus()))); dim.assign(day.add(ctx.light.sun.mul(sun.y).mul(open)).div(U.skylight.add(ctx.light.sun.mul(sun.y))));
      });
      // (a band is read only where a picture point can tell its waves apart: far out that is dear, for no two points read near each other)
      for (const [b, by] of [[1, steep.y], [2, steep.z]]) If(w[b].greaterThan(0), () => { for (const { q, s } of lines) s.addAssign(slopeAt(b, q).xy.mul(w[b].mul(by)).mul(rough)); });
      const lowFlat = low.sub(dot(base, g).mul(away.oneMinus())).toVar(), leans = (f, by) => { const c = dot(f, g).add(lowFlat); return f.add(g.mul(mix(c.negate().max(0).mul(2), sqrt(c.mul(c).add(U.behind.y.mul(U.behind.y).mul(4))).sub(c).mul(0.5).add(U.behind.x), by))); };
      // the foam where the lines of sight end, on the average: waves hide it and show it as they hide and show one another. Near by, from U.nears on, m, the rings themselves do that, and the walk's end jumps from point to point: there the foam lies on the rings. (How large a picture point is there: across, and along the sight by how steeply it meets the faces)
      const end = flat.add(g.mul(fours.reduce((a, f) => a.add(dot(f.hit, vec4(1 / LINES))), float(0)).mul(smoothstep(U.nears.x, U.nears.y, dist)))).toVar(), faced = max(lines.reduce((a, l) => a.add(dot(l.s, g)), float(0)).div(LINES).add(lowFlat), max(low, 0.03)).toVar(), fine = across.mul(mix(U.crisp.x, U.crisp.y, smoothstep(8, 25, dist))).toVar();
      // (on steep water in a storm what lies there is asked for a step aside, one way or the other by its height too: by its place alone every change in it ran straight down the face, and a breaker far out hung there like a pleated curtain)
      const torn = foam.U.side.mul(smoothstep(0.35, 0.8, length(S.yz))).mul(smoothstep(6, 14, dist)).toVar(), laid = vec2(end).toVar(); If(torn.greaterThan(0), () => { const n = texture(foam.tile, vec2(select(S.y.abs().greaterThan(S.z.abs()), flat.y, flat.x), p.y).div(3.7)).depth(0).level(smoothstep(15, 45, dist).mul(1.5).add(3)).xz.sub(vec2(0.55, 0.45)).toVar(); end.addAssign(vec2(n.x, n.y).mul(torn.mul(3))); torn.mulAssign(n.x.add(n.y)); laid.assign(mix(laid, end, smoothstep(18, 40, dist))); });
      const age = max(water.lies(north(end)).x, swell.w).toVar(); age.assign(clamp(age.add(torn.mul(1.6).mul(smoothstep(0.3, 1.2, age))), 0, 4.2));
      // (whitecaps: a hard wind breaks its own waves, in patches where it blows hardest; not over a hand's depth, where the solver's breakers are)
      If(U.storm.z.greaterThan(0), () => { const gusty = smoothstep(U.storm.z.oneMinus().mul(3).sub(1.6), U.storm.z.oneMinus().mul(3).sub(0.6), patch), z = broadAt(end, q => to(q).div(1.7)).z.mul(smoothstep(520, 160, dist)); age.assign(max(age, smoothstep(U.caps.y, U.caps.z, z).mul(gusty).mul(smoothstep(1.5, 4, mix(float(9), S.w, held))).mul(U.caps.x)));
        // (foam blown out in lines along the wind, some 3 to 6 m apart and ten times as long: from about 10 m/s on)
        const w = vec2(end.x.mul(BLOWS[0]).add(end.y.mul(BLOWS[1])).div(14), end.y.mul(BLOWS[0]).sub(end.x.mul(BLOWS[1])).mul(0.7)); age.assign(max(age, smoothstep(0.7, 2.2, slopeAt(0, w).w.div(tall)).mul(U.storm.z.mul(U.storm.z)).mul(smoothstep(2, 6, mix(float(9), S.w, held))).mul(U.caps.w))); });
      // (right before one's feet foam has no body, and on a steep face its pattern is drawn out like glass: there it is a closed white sheet, as it is farther off)
      If(dist.lessThan(9), () => { age.assign(min(age.add(smoothstep(0.5, 1.1, length(S.yz)).mul(smoothstep(0.6, 1.8, age)).mul(1.8).mul(smoothstep(foam.U.side.mul(0.22).add(0.08), foam.U.side.mul(0.65).add(0.25), S.w)).mul(W.oneMinus())), 4.2)); });
      age.assign(max(age, wall.mul(2.9)));   // (and water that falls steeply is white)
      // (in a storm water less than an arm deep over rock is torn too, not a closed white sheet with a cut edge: it runs off as strokes and nets, and one sees the rock between. Limits chosen)
      If(foam.U.side.greaterThan(0).and(dist.lessThan(40)), () => { age.assign(min(age, mix(float(4.2), mix(float(1.9), 4.2, smoothstep(0.3, 0.9, S.w)), foam.U.side.mul(water.share(e)).mul(smoothstep(40, 30, dist))))); });
      // the lip of a front that runs up the rock (3120 and 3130 laid flat: thin foam ends there in a smooth round bright line 2 to 6 cm wide, with a soft shadow before it, and behind it lies the net). U.lip: its least and largest width, m (read there), and between
      // which speeds of the water towards its edge it comes, m/s; rolls: how steep its sides are, how dark its shadow: chosen. s: how far inside the water's edge, m, by the solver's depth and how fast that grows; the edge wanders by a hand or so
      const shadow = float(0).toVar(), lipped = float(0).toVar(), strong = float(0).toVar(), inside = float(9).toVar(), toLand = vec2(0).toVar(); If(dist.lessThan(9).and(water.share(e).greaterThan(0.5)).and(bare.not()).and(S.w.lessThan(0.16)).and(W.lessThan(0.999)), () => {
        const A = water.A, up = vec2(A.smooth(A.T.shape, e.add(vec2(0.12, 0))).w, A.smooth(A.T.shape, e.add(vec2(0, 0.12))).w).sub(S.w).div(0.12).toVar(), grows = max(length(up), 0.02).toVar(), inward = up.div(grows).toVar(), from = S.w.sub(0.012).div(grows).toVar();
        const flow = q => A.plain(A.T.flow, e.add(inward.mul(q))).toVar(), f1 = flow(0.15), f2 = flow(0.45);
        // (no lip where the water behind stands or carries no foam: nothing more is looked up there)
        If(max(length(f1.xy), length(f2.xy)).greaterThan(U.lip.z).and(max(f1.z, f2.z).greaterThan(0.25)), () => {
          // (and by the rock that is drawn, which stands out of the solver's thin water nearly everywhere: how deep it lies under the surface at four places SPAN round, their mean and how it grows, or every grain of it would bend the lip)
          const SPAN = 0.06, under = (x, z) => { const q = p.add(vec3(x, S.y.mul(x).sub(S.z.mul(z)), z)).toVar(), k = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(q, 1))).toVar(); return length(behindAt(k.xy.div(k.w).mul(vec2(0.5, -0.5)).add(0.5)).sub(cameraPosition)).sub(length(q.sub(cameraPosition))).mul(max(v.y, 0.12)).clamp(-0.2, 0.2); };
          const d = vec4(under(SPAN, 0), under(-SPAN, 0), under(0, -SPAN), under(0, SPAN)).toVar(), way = vec2(d.x.sub(d.y), d.z.sub(d.w)).div(2 * SPAN).toVar(), rises = max(length(way), 0.03).toVar(), by = dot(d, vec4(0.25)).sub(0.003).div(rises).toVar(); If(by.lessThan(from), () => { from.assign(by); inward.assign(way.div(rises)); });
          // (how fast the water behind it comes, straight at the edge or along it: what drains away along its edge has none)
          const go = q => { const c = dot(q.xy, inward).negate().toVar(); return smoothstep(U.lip.z, U.lip.w, c).mul(smoothstep(0.35, 0.7, c.div(max(length(q.xy), 0.1)))); };
          strong.assign(max(go(f1), go(f2)).mul(smoothstep(0.25, 0.8, max(f1.z, f2.z))).mul(smoothstep(0.015, 0.04, A.plain(A.T.shape, e.add(inward.mul(0.45))).w))); lipped.assign(smoothstep(0.3, 0.55, strong).mul(smoothstep(9, 6, dist)));   // (a weak one is thin, not see-through)
          inside.assign(from); toLand.assign(inward);
        });
        // (the solver's foam comes a cell or two behind the water's edge: here the net reaches up to the lip)
        age.assign(max(age, max(f2.z, 1.7).min(2.6).mul(lipped).mul(smoothstep(0.9, 0.3, from))));
        // (what water a finger deep is left with is a net, no closed sheet)
        age.assign(min(age, mix(1.7, 4.2, smoothstep(0.012, 0.05, S.w).max(lipped))));
      });
      // (up a breaker's steep front the froth is laid by height as well, or its lumps would be drawn out into streaks. Not where one looks down on it: there that laid rings round every rise, like agate)
      const climb = p.y.sub(U.level).sub(float(-0.3)).max(0).mul(smoothstep(2.8, 3.6, age)).mul(smoothstep(0.6, 0.3, v.y)).mul(foam.U.side.oneMinus()); If(W.lessThan(1), () => { cover.assign(foam.cover(north(laid.add(g.mul(climb))), age, north(toSun), pressed(north(vec2(g.y.negate(), g.x)).mul(fine)), pressed(north(g).mul(fine.div(faced))), smoothstep(U.film.x, U.film.y, shore.distance(end)), S.yz, p.y)); });
      If(W.greaterThan(0), () => { cover.assign(mix(cover, vec3(stands.z, stands.z, 0), W)); age.assign(mix(age, stands.w, W)); });
      // (the steep white face of a storm's breaker, farther off than bodies are built: a pattern laid from above gave every point of a column the same spot of it, and the face was an evenly bright curtain with upright streaks. So there it is laid from the side, along the face and up it, tumbles down it at U.face.z m/s, and is lit as billows are: brighter towards the sun, dark between them, darker towards the foot, where the green water shows. Fitted to the breakers in photograph 3150: U.face, U.billow)
      const face = foam.U.side.mul(smoothstep(0.35, 0.8, length(S.yz))).mul(smoothstep(30, 42, dist)).mul(smoothstep(160, 110, dist)).mul(smoothstep(1.8, 2.8, age)).mul(W.oneMinus()).mul(U.face.w).toVar(), lamp = vec2(1).toVar(); If(face.greaterThan(0.01), () => {
        const up = p.y.sub(U.level), v = up.add(water.time.mul(U.face.z)), turnTo = smoothstep(0.35, 0.65, S.y.abs().div(max(S.y.abs().add(S.z.abs()), 1e-3))).toVar(), sum = vec3(0).toVar();
        for (const [along, by, w] of [[flat.y, toSun.y, turnTo], [flat.x, toSun.x, turnTo.oneMinus()]]) If(w.greaterThan(0), () => {
          const q = vec2(along, v), look = (q, size, level) => texture(foam.tile, vec2(q.x.mul(0.94).add(q.y.mul(0.34)), q.y.mul(0.94).sub(q.x.mul(0.34))).div(size)).depth(0).level(level.add(smoothstep(45, 130, dist).mul(1.5)));
          sum.addAssign(vec3(look(q, U.face.x, float(2.5)).z, look(q.add(vec2(by.mul(0.35), 0.25)), U.face.x, float(4.5)).z, look(q, U.face.y, float(2.5)).x).mul(w)); });
        const a = sum, n = a.x.mul(0.6).add(a.z.mul(0.4)), foot = smoothstep(1.8, -0.4, up); sum.assign(sum.sub(vec3(0.05, 0.05, 0.58)).div(vec3(0.9, 0.9, 0.36)).clamp(0, 1));
        lamp.assign(mix(vec2(1), vec2(a.x.sub(a.y).mul(U.billow.x).add(n.sub(0.5).mul(U.billow.y)).add(U.billow.z), mix(0.65, 1.1, smoothstep(0.15, 0.7, n))).clamp(0.3, 1.25).mul(mix(1, U.billow.w, foot)), face));
        cover.assign(mix(cover, vec3(smoothstep(-0.12, 0.2, n.sub(foot.mul(0.5))), 1, 0), face));
      });
      // (at the water's edge foam does not end at a line: its thin places go first, and its threads last; and a line of bubbles is left where the edge was)
      If(lap.lessThan(1), () => { cover.x.assign(max(smoothstep(lap.oneMinus().mul(U.edge.z), 1, cover.x), bead.mul(U.bead))); });
      If(lipped.greaterThan(0.01), () => {
        const look = (size, turn, level) => texture(foam.tile, vec2(flat.x.mul(turn).add(flat.y), flat.y.mul(turn).sub(flat.x)).div(Math.hypot(1, turn) * size)).depth(0).level(level).z;
        const a = clamp(look(6.4, 0.3, 6).sub(0.28).div(0.39), 0, 1).toVar(), b = clamp(look(3.1, -0.7, 4).sub(0.2).div(0.5), 0, 1).toVar(), net = texture(foam.tile, vec2(flat.x.mul(0.8).add(flat.y.mul(0.6)), flat.y.mul(0.8).sub(flat.x.mul(0.6))).div(1.6)).depth(1).level(0.5).toVar();
        const s = inside.add(a.sub(0.5).mul(0.12)).add(b.sub(0.5).mul(0.05)).add(net.y.sub(0.5).mul(0.012)).toVar(), wide = mix(U.lip.x, U.lip.y, a.mul(0.35).add(b.mul(0.65))).mul(smoothstep(0.1, 0.9, strong)).toVar(), x = s.div(wide).toVar();
        // (outside it is round, inside it goes over into the net, a thread here and there)
        const body = smoothstep(0, 0.25, x).mul(smoothstep(0.35, 0.75, float(1.55).sub(x.mul(0.62)).add(net.x.sub(0.5).mul(0.9)))).mul(lipped).toVar(), side = float(1).sub(x.mul(1.5)).clamp(-0.6, 1).mul(U.rolls.x).mul(dot(toLand, north(toSun))).toVar();
        shadow.assign(smoothstep(-0.035, 0, s).mul(smoothstep(0.3, 0, x)).mul(lipped)); cover.x.mulAssign(mix(float(1), smoothstep(-0.1, 0.1, x), lipped)); cover.assign(vec3(max(cover.x, body.mul(0.97)), mix(cover.y, net.y.mul(0.35).add(0.85), body), mix(cover.z, side.add(cover.z.mul(0.4)), body.mul(smoothstep(2, 1, x)))));
      });
      If(cover.x.lessThan(0.985), () => {
      // the sun itself in the water: the share of the slopes too small to draw that throw it into the eye (Cox and Munk's sum), about each line's own drawn slope. Not one of the facets above would ever meet so small a disc
      const half = normalize(sun.add(v)).toVar(), toEye = vec2(half.x, half.z).div(half.y).negate().toVar(), sharp = max(sd.mul(U.glint.y), vec2(U.glint.z)).toVar(), glint = ctx.light.sun.mul(U.glint.x.mul(Math.PI / 4 / (2 * Math.PI))).mul(open).mul(fresnel(max(dot(half, v), 0.001))).div(sharp.x.mul(sharp.y).mul(half.y.pow(4))).toVar(), off = vec2(0).toVar(), above = vec3(0).toVar();   // (off, above: one variable each for all the lines; Safari has little room)
      for (let i = 0; i < LINES; i++) {
        const share = i % 2 ? full : float(1), one = () => {
        const { q, s } = lines[i], wall = float(0).toVar();
        if (sunward) { off.assign(toEye.sub(s).div(sharp)); light.addAssign(min(glint.mul(exp(dot(off, off).mul(-0.5))), vec3(U.glint.w)).mul(share).mul(2)); }
        for (const o of [0, 1]) {
          // (near by, a facet that leans away more than the line of sight falls is hidden behind its own crest: what is seen in its place leans the other way)
          const a = (i / LINES + o) * Math.PI + 0.3, r = Math.SQRT2 * ((i + o) % 2 ? 1.25 : 0.66), f = leans(s.add(sd.mul(vec2(Math.cos(a) * r, Math.sin(a) * r))).toVar(), turned), n = normalize(vec3(f.x.negate(), 1, f.y.negate())).toVar(), nv = dot(n, v).toVar(), seen = max(nv, 0.0005).div(n.y).mul(share).toVar();
          const r0 = reflect(v.negate(), n), d = normalize(vec3(r0.x, max(r0.y, 0.004), r0.z)).toVar(), F = fresnel(nv).toVar(); if (!o) wall.assign(shore.blocked(q, d, soft));
          above.assign(sky.mirrored(d)); light.addAssign(mix(mirrors(above, mirror), rock, wall).mul(F).mul(seen)); through.addAssign(F.oneMinus().mul(seen)); sum.addAssign(seen);
        }
        }; if (i % 2) If(full.greaterThan(0), one); else one();
      }
      light.divAssign(sum); through.divAssign(sum);
      // (the water's own colour is daylight that came back out of it: bubbles make it milky. Clear water between rocks in the shade is darker still than the shade makes it, as the photograph has it: chosen)
      const own = mix(mix(mix(mix(U.deep, U.offing, away), U.green, near.mul(smoothstep(1, -0.8, patch))), U.aired, smoothstep(0.2, 1.8, F.x)), U.milk, clamp(F.y.mul(F.y), 0, 1)).mul(dim).mul(mix(dim, vec3(1), clamp(F.y, 0, 1))).toVar(), body = vec3(own).toVar(), brim = float(1).toVar();
      // near the rock: what stands under the surface along four of the lines, bent by the longer waves, and how much water lies between
      If(near.greaterThan(0), () => {
        const found = vec3(0).toVar(), takes = vec3(U.dim).add(F.y.mul(F.y).mul(U.murk)).toVar(), film = mix(float(99), S.w.mul(1.6).add(0.01), held).toVar();   // (film: the solver's surface stands a hand over the true rock in places: light goes no farther through a film than it is deep, or the rock under it is drawn out in streaks)
        brim.assign(mix(float(U.sheen), smoothstep(0, U.brim, way0.mul(max(v.y, 0.2))), lap));   // (where it runs out on the rock the water is a film: the rock's own wet sheen goes over into the water's mirror)
        // (rock under water is as dark as the wet rock beside it: wet.js)
        const soaked = smoothstep(0.9, 1.4, p.y.sub(U.level)).mul(max(lap, water.share(e))).toVar();
        for (const i of [0, 2, 5, 7]) {
          const { sx, sz } = fours[i >> 2], c = 'xyzw'[i & 3], down = refract(v.negate(), normalize(vec3(sx[c].add(base.x).negate(), 1, sz[c].add(base.y).negate())), float(1 / 1.34)), clip = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(p.add(down.mul(min(way0, film).min(1.5))), 1)).toVar()).toVar();
          const to = clip.xy.div(clip.w).mul(vec2(0.5, -0.5)).add(0.5).sub(screenUV).toVar(), bent = screenUV.add(clamp(to, screenUV.mul(-0.5), screenUV.oneMinus().mul(0.5))).toVar(), q = behindAt(bent).toVar(), under = q.y.lessThan(p.y.add(0.02)), uv = select(under, bent, screenUV), far = select(under, length(q.sub(p)), way0).toVar(), way = far.min(select(far.greaterThan(150), float(99), film)).toVar();
          // (bent by half the way to the picture's rim at most: outside it there is nothing to read, and its last row stood there drawn out in stripes)
          // (the light that shows the rock has come down through the water first, and slantwise)
          const deep = p.y.sub(select(under, q.y, p.y.sub(way.mul(v.y)))).max(0).toVar(), bed = below.sample(uv).rgb.mul(mix(float(1), U.bed, smoothstep(0.1, 0.9, deep))).mul(mix(float(1), U.edge.w, soaked)).mul(mix(float(U.soak), 1, lap));
          const left = exp(takes.mul(way.add(deep.mul(1.25))).negate()).toVar(); found.addAssign(mix(own, bed, left)); clear.addAssign(left.y.mul(0.25));
        }
        body.assign(found.mul(0.25));
      });
      c.assign(light.mul(brim).add(body.mul(mix(float(1), through, brim))));
      });
      // the foam rides on the waves, and is rough itself: of both one sees the sides that face one, and those the low sun lights or not; in thick foam the hollows between its lumps see less of the sky
      If(cover.x.greaterThan(0.004), () => {
        // (nor does a lump stand steeper than some 40 degrees, nor a breaker's front, one cell wide in the solver and ragged in truth, turn all its foam one way)
        const calm = smoothstep(0.1, 0.45, length(base)), lie = toSun.mul(calm.mul(smoothstep(110, 180, dist)).mul(U.calms.w).oneMinus()).mul(cover.z.div(sqrt(cover.z.div(0.8).pow(2).add(1)))).sub(base.mul(smoothstep(0.25, 0.9, length(base)).mul(face.mul(U.evens).oneMinus()).mul(0.75))).toVar(), hollow = mix(float(0.95), mix(0.55, 1.05, smoothstep(0.35, 1.1, cover.y)), smoothstep(2.2, 3.2, age).max(face)).toVar(), rough = mix(mix(U.lump.x, U.lump.y, clamp(cover.y, 0, 1)), U.lump.z, smoothstep(3, 4, age)).mul(mix(0.5, 1, smoothstep(8, 50, dist))).toVar(), got = vec3(0).toVar(), sum = float(0).toVar();
        // (wind waves do not run on over a breaker's tumbling front: with their slopes the low sun lit it in ribs, a row of equal white teeth far out; and farther out, where its lumps are smaller than a point, they lean less, or the front was dotted)
        const rides = U.ride.mul(calm.mul(smoothstep(U.calms.x, U.calms.y, dist)).mul(U.calms.z).oneMinus());
        lines.forEach(({ s }, i) => {
          const a = i * 2.4 + 0.4, r = Math.SQRT2 * (i % 2 ? 1.25 : 0.66), f = leans(s.mul(rides).add(lie).add(vec2(Math.cos(a) * r, Math.sin(a) * r).mul(rough)).toVar(), turned).toVar(), n = normalize(vec3(f.x.negate(), 1, f.y.negate())).toVar(), seen = max(dot(n, v), 0.0005).div(n.y).toVar();
          got.addAssign(day.mul(mix(n.y.mul(0.5).add(0.5), n.y.mul(n.y).mul(0.55).add(0.5), U.heavy)).mul(mix(hollow, hollow.mul(hollow.mul(0.6).add(0.45)), U.heavy).mul(lamp.y)).add(U.glare.mul(max(dot(n, sun).add(U.wrap), 0).div(U.wrap.add(1))).mul(open.mul(lamp.x))).mul(seen)); sum.addAssign(seen);
        });
        got.divAssign(sum);
        If(W.greaterThan(0), () => { got.assign(mix(got, shaped(), W)); });
        c.assign(mix(c, got.mul(U.white), clamp(cover.x, 0, 1).mul(wet)));
      });
      c.mulAssign(float(1).sub(shadow.mul(U.rolls.y)));
    });
    If(thin.lessThan(1), () => { c.assign(mix(below.sample(screenUV).rgb, c, thin)); clear.assign(mix(1, clear, thin)); });
    }); });
    If(veil.y.greaterThan(0), () => { const q = cameraPosition.sub(v.mul(veil.x)).toVar(); c.assign(mix(c, U.skylight.mul(shore.sky(q.xz)).mul(U.fresh.y).mul(0.85).add(U.glare.mul(U.fresh.x).mul(shore.sunlit(q.xz, q.y)).mul(0.7)).mul(U.white), veil.y)); });
    return vec4(mix(sky.blurred(normalize(vec3(v.x.negate(), 0.01, v.z.negate())), float(2)), c, exp(dist.div(U.haze).negate())), select(cover.x.greaterThanEqual(0.5), 0.98, clear.mul(cover.x.oneMinus()).clamp(0, 1).mul(0.2).add(0.5)));   // (for shell/app.js: .5 to .7 is water, the more the clearer; .98 foam, which FXAA may smooth)
  })();
  // (near by the depth is that of what is met, not of the rings over it: drops fly behind a lump and before it)
  m.depthNode = Fn(() => { const q = vec3(positionWorld).toVar(); If(relief.weight(length(flat0.sub(cameraPosition.xz))).greaterThan(0), () => { const [a, , b] = relief.at(screenUV), r = select(b.y.greaterThan(0.02), b.x, a.x).toVar(); If(r.greaterThan(0), () => { const d = q.sub(cameraPosition).toVar(); q.assign(cameraPosition.add(d.mul(r.div(length(d.xz))))); }); }); const c = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(q, 1))).toVar(); return c.z.div(c.w); })();
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 30; scene.add(mesh);
  // (the rings alone, once before the picture: how far off the nearest of them is at every picture point)
  const plain = new THREE.MeshBasicNodeMaterial({ blending: THREE.NoBlending }), ahead = new THREE.Scene(), front = new THREE.Mesh(g, plain); plain.positionNode = m.positionNode; plain.colorNode = vec4(length(flat0.sub(cameraPosition.xz)), 0, 0, 1); front.frustumCulled = false; ahead.add(front); ahead.background = new THREE.Color(0);
  relief.first = size => { const t = relief.nearest, was = renderer.getRenderTarget(), mrt = renderer.getMRT(); if (t.width !== size.x || t.height !== size.y) t.setSize(size.x, size.y); renderer.setRenderTarget(t); renderer.setMRT(null); renderer.render(ahead, camera); renderer.setRenderTarget(was); renderer.setMRT(mrt); };
  const wet = createWet(ctx, water, foam, sky, shore, U, depth); mesh.add(wet.mesh);   // (goes and comes with the sea)
  // (a drop or a clump of them in the air: the sky from all round, the sun on the side that is lit, as far as one sees that side; the rock's shade reaches up a few metres)
  const splash = water.M.splash ? createSplash(ctx, water, foam, at => { const v = normalize(cameraPosition.sub(at)), open = shore.sunlit(at.xz, at.y); return U.skylight.add(U.glare.mul(dot(v, sun).mul(0.25).add(0.7)).mul(open)).add(U.glare.mul(U.thrown.x.add(U.thrown.y.mul(0.3))).mul(open.oneMinus())).mul(U.white); }, relief) : null;
  const storm = createStorm({ water, foam, U, splash, relief, wind });
  const D = new THREE.Vector3(), size = new THREE.Vector2(), along = s => { storm.step(s); foam.update(s); splash?.update(s); }, back = () => { foam.again(); splash?.again(); }; let t = 2.5; let held = null; const from = params.has('shot') && !params.has('first') ? t = 0 : t; water.begin(); foam.warm();   // (t: also the instant the start's still is drawn at, tools/first.mjs. The page opens so many seconds after the recorded start: until then the surge comes in as separate cushions of foam, from then on it is one breaker; chosen from a picture every quarter second. A page that is to be photographed, ?shot, begins at 0 and is told its instant)
  if (params.get('ahead') !== '0') chop.step(0);   // (the waves' programs are built now, beside the pictures' loading, not at the first picture; at 0, for their whitecaps remember the first moment they were asked for)
  // (at once: the sea at k as it is when it has blown so for LEAD seconds: from the start of the page on, so that the same k gives the same sea, picture for picture. That morning's has its own beginning and needs none)
  let lead = 0, busy = null;
  const begun = from && !params.has('sea') ? water.to(water.M.start + from, along) : null;   // (the sea goes on to where the page opens, beside the loading; the first picture waits for it)
  const settle = async k => { while (busy) await busy; let done; busy = new Promise(q => { done = q; }); storm.force(k); lead = Math.abs(storm.goal - 0.4) < 1e-4 ? 0 : LEAD; back(); water.again(); foam.warm(); storm.fill(8); await water.to(water.M.start + (lead || from), along); held = null; busy = null; done(); };
  if (params.has('sea')) await settle(params.get('sea'));
  onFrame(async dt => {
    if (!mesh.visible || busy) return; t += dt; if (window.__page?.ready) foam.near();
    // (ctx.stop: the sea so many seconds after the page's start, held there for stills)
    if (ctx.stop == null) { const s = water.step(dt); if (s) along(s); held = null; } else if (held !== ctx.stop) { held = ctx.stop; if (water.M.start + lead + held < water.now - 1e-6) { back(); water.again(); foam.warm(); } await water.to(water.M.start + lead + held, along); }
    chop.step(ctx.stop ?? t); U.centre.value.set(camera.position.x, camera.position.z);
    renderer.getDrawingBufferSize(size); U.pixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / size.y; if (splash) splash.U.pixel.value = U.pixel.value;
    // the slices in view: where the picture's rim looks, unless that takes in the ground under the feet
    let least = Infinity, most = -Infinity, down = false; camera.getWorldDirection(D); const mid = Math.atan2(D.z, D.x);
    for (const [x, y] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]) { D.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize(); if (D.y < -0.9) down = true; const a = Math.atan2(Math.sin(Math.atan2(D.z, D.x) - mid), Math.cos(Math.atan2(D.z, D.x) - mid)); least = Math.min(least, a); most = Math.max(most, a); }
    const u = SEGS / (2 * Math.PI), a = Math.floor((mid + least) * u) - 3, n = Math.ceil((most - least) * u) + 7, all = down || most - least > 4 || n >= SEGS;
    first.value = all ? 0 : ((a % SEGS) + SEGS) % SEGS; g.instanceCount = all ? SEGS : n;
    // (with the ground under the feet in view the whole round is in it, but the map of the foam's body begins relief.NEAR off, and what one sees beyond that is seldom more than a part of the round. Laid over all of it the map was four to ten times as coarse as the picture, on phones, which have half its points, foam a few metres off lay in blocks)
    const round = down || most - least > 4; if (round) { const steep = (camera.position.y - ctx.place.sea + 1.5) / relief.NEAR; least = Infinity; most = -Infinity;   // (1.5: a trough so deep, m)
      for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) { D.set(i / 10 - 1, j / 10 - 1, 0.5).unproject(camera).sub(camera.position); if (-D.y > steep * Math.hypot(D.x, D.z)) continue; const a = Math.atan2(D.z, D.x) - mid, b = Math.atan2(Math.sin(a), Math.cos(a)); least = Math.min(least, b); most = Math.max(most, b); }
      if (!(most > least && most - least < 5)) { least = -Math.PI; most = Math.PI; } else { least -= 0.08; most += 0.08; } }
    relief.update(camera, size, mid + (least + most) / 2, round && most - least > 6 ? 7 : most - least + 0.04);
  });
  /** storm(k): how stormy the sea is to be, 0 calm, .4 that morning's, 1 storm; it follows as a sea does; with { now: true } at once, wind, swell, foam and spray in balance (a promise, some seconds of work). stormy(): what is in force, for the height of the eyes. weather: both by hand. */
  return { mesh, begun, copies: { depth, below }, chop, water, foam, relief, splash, wet, U, storm: (k, o) => o?.now ? settle(k) : storm.set(k), stormy: () => storm.now, weather: storm };
}
/** sea/shore.bin as nodes: distance(xz), metres to dry rock (25 and more: far); blocked(xz, dir, soft), 0 to 1, whether land stands where dir looks from there, its outline soft by so much of dir's height;
 *  sky(xz), the share of the sky seen from there; sunlit(xz, y), 0 to 1, whether the sun gets there at that height. */
const TOWER = [1.93, 5.21];   // (lighthouse.json's axis, x and z)
function shoreMaps(M, B) {
  const n = M.nx * M.nz, S = new THREE.Data3DTexture(B.slice(n, n * (M.directions + 1)), M.nx, M.nz, M.directions);
  S.format = THREE.RedFormat; S.type = THREE.UnsignedByteType; S.wrapR = THREE.RepeatWrapping;
  // (how much of the sky a level face sees over that skyline: 1 less the mean square of its height's sine)
  const V = new Uint8Array(2 * n); for (let i = 0; i < n; i++) { let q = 0; for (let k = 1; k <= M.directions; k++) q += Math.sin(B[k * n + i] / 255 * Math.PI / 2) ** 2; V[2 * i] = B[i]; V[2 * i + 1] = Math.round(255 * (1 - q / M.directions)); }
  const Q = M.sun, D = new THREE.DataTexture(V, M.nx, M.nz, THREE.RGFormat, THREE.UnsignedByteType), L = new THREE.DataTexture(B.slice(n * (M.directions + 1)), Q.nx, Q.nz, THREE.RedFormat, THREE.UnsignedByteType);
  for (const t of [D, S, L]) { t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; }
  const over = (xz, m) => xz.sub(vec2(m.x0 - m.step / 2, m.z0 - m.step / 2)).div(vec2(m.nx, m.nz).mul(m.step)), at = xz => over(xz, M), inside = uv => smoothstep(0, 0.02, min(min(uv.x, uv.y), min(uv.x.oneMinus(), uv.y.oneMinus())));
  return {
    distance: xz => { const uv = at(xz); return mix(float(25.5), texture(D, uv).level(0).r.mul(255 * M.metres), inside(uv)); },
    sky: xz => { const uv = at(xz); return mix(float(1), texture(D, uv).level(0).g, inside(uv)); },
    sunlit: (xz, y) => {
      const uv = over(xz, Q), look = q => smoothstep(-0.1, 0.1, y.sub(texture(L, over(q, Q)).level(0).r.mul(255 * Q.rise).add(Q.low)));
      // (the lighthouse's shadow lies fifty to sixty metres from what throws it: there the sun's half degree makes its rim half a metre wide, and one and a half along it. Elsewhere what throws the shade is near, and the map's own softness is enough)
      const sx = 0.2804, sz = 0.9599, d = xz.sub(vec2(TOWER[0], TOWER[1])).toVar(), down = d.x.mul(-sx).sub(d.y.mul(sz)).toVar(), beside = d.x.mul(sz).sub(d.y.mul(sx)).abs(), shade = float(0).toVar();
      If(down.greaterThan(22).and(beside.lessThan(5)), () => { const r = down.mul(1.067 * 0.00465).toVar(); for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * 2 - 1, b = Math.sqrt(1 - a * a) * [0.5, -0.8, 0.1, 0.8, -0.5, -0.1, 0.65, -0.3][k] / 0.349; shade.addAssign(look(xz.add(vec2(sz * a - sx * b, -sx * a - sz * b).mul(r))).div(8)); } }).Else(() => { shade.assign(look(xz)); });
      return mix(float(1), shade, inside(uv));
    },
    blocked: (xz, d, soft = float(0.03)) => { const uv = at(xz), h = texture3D(S, vec3(uv, atan(d.x, d.z.negate()).div(2 * Math.PI).add(0.5 / M.directions))).level(0).r.mul(Math.PI / 2); return smoothstep(soft.negate(), soft, sin(h).sub(d.y)).mul(inside(uv)).mul(h.greaterThan(0.01).select(1, 0)); },
  };
}
