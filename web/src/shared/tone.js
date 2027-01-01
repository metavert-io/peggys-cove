// The page's one tone curve: scene light (linear, sRGB primaries, 1 = a white surface facing that morning's sun under open sky) to what the screen shows (linear, 0 to 1; the
// plain sRGB encoding comes after), one channel at a time.
//   u = (s x)^a,   y = C u / sqrt(1 + u^2),   C = sqrt(1 + W^2) / W with W = (s w)^a,   x over w held at w
// It can be undone exactly: the rock's colour is baked from photographs through the inverse and drawn through the forward curve, so dry rock in that light gives the photograph back.
// The constants, and pairs to prove another version of the curve with, are in tone.json (written by tools/tone.mjs); tools/tone.py is the same curve for numpy.
//   forward(x), inverse(y)            numbers, linear on both sides
//   encode(l), decode(v)              linear <-> sRGB-encoded, 0 to 1
//   toScreen(x), fromScreen(v)        scene light <-> encoded value
import T from './tone.json' with { type: 'json' };

export const { a, s, w } = T.curve;
const W = (s * w) ** a, C = Math.sqrt(1 + W * W) / W;
export const curve = { a, s, w, C };
export const forward = x => { const u = (s * Math.min(Math.max(x, 0), w)) ** a; return Math.min(1, C * u / Math.sqrt(1 + u * u)); };
export const inverse = y => { const q = Math.min(Math.max(y, 0), 1) / C; return Math.min(w, (q / Math.sqrt(1 - q * q)) ** (1 / a) / s); };
/** The picture's contrast, before the curve, one channel at a time: light x is moved away from the middle K.middle, `more` of its distance (a logarithm); above the middle that comes to an end at K.end, so that white water and white paint keep their form.
 *  Only for what the page shows: the painters' way back from a photograph to light (inverse) stays without it. place.json, contrast; K.more 0: none. */
export const contrast = (x, K) => { const l = Math.log(Math.max(x, 1e-6) / K.middle); return x * Math.exp(K.more * (l > 0 ? K.end * (1 - Math.exp(-l / K.end)) : l)); };
export const encode = l => (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055);
export const decode = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const toScreen = x => encode(forward(x));
export const fromScreen = v => inverse(decode(v));
