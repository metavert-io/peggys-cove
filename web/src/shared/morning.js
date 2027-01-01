// What is left of that morning's light in the photographed colours of rock and grass, and how it goes when clouds come.
// The colours were found by dividing each photograph by the light worked out for it. Under that same light the division comes undone and the photograph stands there again; under a grey sky what it had missed shows: rock that lay in the shade is dark and blue
// (red .87 of blue on the headland across the channel), rock in the sun bright and golden (2.1 of it, on each of the pictures): MEASURED. How much sun the light's own picture has at a place does not tell which it was, for the smallest facets the sun had caught are missing there: a factor for each picture's
// sunlit and shaded part made some places right and others worse. The colour itself tells it. So under clouds each place is moved towards one granite by its own colour read WIDE points broad: that is light, or the stone's own at large; crystals, joints and stains are finer than that and stay as they are.
// A facet in the sun is brighter AND warmer than the rock round it: read NEAR points broad against ROUND, it loses LEFT of what it is brighter by (3 to 4 % of a picture's points; chosen).
//   evened(L, read, c, wet, much) -> { wide, fine }, vec3 nodes      times the colour, both exactly 1 while L.grey is 0. read(points) -> the colour there, so many points of the picture broad; c: the place's own; wet: 0 to 1, how far it is wet or lies within the
//       tide's band by that morning's own account: that is dark for another reason and keeps its brightness. fine: what the place itself still has beside one granite, blue dents, orange specks, and the small knobs the low sun had picked out
//   tidal(sea, y) -> node             1 where the tide keeps the rock dark, 0 above it
//   broad(size, seen, points) -> vec2 node, vec2 node     how to read it: the slopes to give the picture's sample; size: its points, seen: how many of them a point of the screen covers
//   meadow(L, c, keep, usual, hue) -> vec3 node   the same for dry grass of the colour c: it was golden in that sun. keep: how much of c's own light and dark stays, as an exponent: half where c is read a hand broad (what is finer stays whole), more where c is the point itself;
//       usual: how bright such grass is on the picture c comes from; hue: how far of the way to the hue below. Green stays greener than straw, and straw than rust
//   straw(c) -> node                  1 where a photographed place is grass by its own colour, 0 where it is stone
import { float, vec2, vec3, dot, exp, log, max, mix, smoothstep } from 'three/tsl';

const GRANITE = [0.36, 0.317, 0.27], WIDE = 24, HUE = 0.92, BRIGHT = 0.78, NEAR = 8, ROUND = 400, LEFT = 0.6, FINE = 0.75, KNOBS = 0.4, MOST = 1.1, Y = [0.2126, 0.7152, 0.0722], lum = a => a.reduce((s, v, i) => s + v * Y[i], 0), OWN = 0.93 * lum(GRANITE);
// (GRANITE: the made ground's colour beside it. HUE, BRIGHT: how far towards it goes what is broad: level rock is to come out at 135 to 150 of 255 and slopes at 95 to 115, whether that morning's sun lay on it or not, as in 8009, 141 to 147 and 96 to 109, MEASURED;
//  with half of the way in brightness there was still twice as much light on the one as on the other. FINE: the same for the place's own hue; MOST: farther off than that from the granite's it is no light but grass, weed or rust, and what is more stays.
//  KNOBS: so much of the grain's contrast goes: 44 of 255 on the page, 15 to 30 there. All chosen beside those numbers)
// Dry grass under a closed deck, MEASURED on 8009 to 8012, thirteen places: 84 77 58 at the middle (red 74 to 95), logarithm of red to blue .31 to .45, middle .39, of red to green .05 to .13, single points from -.03, green, to .28, rust; light and dark spread by 24 to 38, middle 31.
// On the page's ground that morning's colours hold .73 and .31 (as light, not as codes) and are twice as bright as they are to be. HAY: the hue of the middle, MEADOW: its brightness; the ways there chosen
const HAY = [0.17, 0.142, 0.08].map((v, _, a) => v / lum(a)), MEADOW = 0.105, KEEP = 0.5, USUAL = 0.2, TOWARDS = 0.5;
// (GOLDEN: rock in that sun has up to 2.1 of red to one of blue, 1.6 times the granite's; from so many times on, as a logarithm, it is grass, wholly at the second)
const GOLDEN = [0.95, 1.35];
const light = c => dot(c, vec3(...Y)), least = c => max(c, vec3(0.004)).toVar(), beside = c => log(c.div(light(c)).div(vec3(...GRANITE.map((v, _, a) => v / lum(a)))));
const hay = (b, much = 1, keep = KEEP, usual = USUAL, hue = TOWARDS) => { const y = light(b).toVar(); return log(b.div(y).div(vec3(...HAY))).mul(hue).add(log(y.div(MEADOW * much))).sub(log(y.div(usual)).mul(keep)); };   // (as a logarithm: what is to go)
export const tidal = (sea, y) => smoothstep(sea + 0.1, sea + 0.9, y).oneMinus();
/** (much: how much brighter than the granite the colours have to be, where a surface's own numbers for the sky's light are lower than the photographs') */
export const evened = (L, read, c, wet = float(0), much = 1) => {
  const b = least(read(WIDE)), y = light(b).toVar(), a = least(read(NEAR)), r = least(read(ROUND)), own = least(c), over = log(light(a).div(light(r))).toVar(), warm = log(a.r.div(a.b).div(r.r.div(r.b))), hue = beside(b).clamp(-MOST, MOST).mul(HUE).toVar(), knob = log(light(own).div(y)).toVar();
  const facet = smoothstep(0.2, 0.8, over).mul(smoothstep(0.1, 0.35, warm)).mul(over.clamp(0, 2)).mul(LEFT), dry = float(wet).oneMinus().clamp(0, 1);
  const grass = smoothstep(...GOLDEN, log(b.r.div(b.b).div(GRANITE[0] / GRANITE[2]))).toVar();
  const wide = mix(hue.add(log(max(y, 0.03).div(OWN * much)).mul(BRIGHT).mul(dry)).add(facet), hay(b, much), grass), fine = beside(own).sub(hue).clamp(-MOST, MOST).mul(FINE).add(knob.mul(exp(knob.mul(knob).negate())).mul(KNOBS)).mul(grass.oneMinus());
  return { wide: exp(wide.negate()).sub(1).mul(L.grey).add(1).toVar(), fine: exp(fine.negate()).sub(1).mul(L.grey).add(1).toVar() };
};
export const broad = (size, seen, points) => { const w = max(seen, points); return [vec2(w.div(size.x), 0), vec2(0, w.div(size.y))]; };
export const meadow = (L, c, keep = KEEP, usual = USUAL, hue = TOWARDS) => exp(hay(least(c), 1, keep, usual, hue).negate()).sub(1).mul(L.grey).add(1);
export const straw = c => { const a = least(c).toVar(); return smoothstep(0.15, 0.5, log(a.r.div(a.b)).sub(log(light(a).div(USUAL)).mul(0.35))); };   // (MEASURED on the laid pictures: grass has .47 to .85 there, stone .11 to .5; what is dark and blue among the straw is its shade, what is pale is stone)
