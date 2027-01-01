// Clouds and the light under them, in numbers and without a picture: for the page (place/clouds.js, place/daylight.js), its tools and its tests.
//   pattern(seed)            a tile of N x N points that goes on without a seam, four independent fields side by side, each of mean 0 and spread 1 -> Float32Array(N * N * 4); made here, nothing is fetched
//   thicknessAt(tile, d, t)  how thick the deck is in the direction d (x east, y up, z south) at the weather's time t, in spreads: the same sum of LUMPS the shader adds up (place/clouds.js), so that the page knows what stands before the sun
//   edge(c), covers(n, c)    from which thickness on there is cloud when c of the sky is to be covered; how much a cloud so thick hides, 0 to 1 (1 everywhere at c = 1)
//   sunshine(tile, sun, c, t) how much of the sun's own light still comes, 0 to 1: exactly 1 at c = 0, exactly 0 at 1
//   daylight(place, w, S)    what lies on the land: { sun, from (nine numbers), sky, bounce, day }; w { clouds, thick }, S the sunshine. At clouds 0 and S 1 it gives back that morning's very numbers
// MEASURED on four photographs of 19 November 2024, 14:42, whose cameras are solved (bearings 242 to 277, up to 17 degrees over the horizon), in the page's own units, back through its tone curve. Height over the horizon: middle brightness, spread of its logarithm:
//   1 to 2 degrees .31, .09;  3 to 5 .37, .17;  5 to 7 .42, .24;  7 to 9 .41, .24;  9 to 11 .47, .27;  11 to 13 .35, .22;  13 to 16 .31, .19.   Red, green and blue of the dark parts .81 1 1.35, of the bright ones .85 1 1.21. A twentieth is darker than .73 times
//   the middle, a twentieth brighter than 1.7 times. The bands' half likeness across: .41 km on a deck 1.2 km up, at 8 degrees as at 12 (the narrow streaks in them count there; the page's clouds are calmer). The far hills there: .05 .08 .13.
// So these are the numbers as that telephone took them: it had opened 3.1 times as far (1.6 stops; MEASURED from both days' exposures) as on the clear morning at the start. That share of the eyes' opening lies in the light's numbers here and not in app.U.open, or the start's own look, which is held at 1, would stay dark.
export const N = 256, HIGH = 1.2, LOW = 0.45, EARTH = 6371;   // (HIGH, LOW: how high the deck and the torn scraps under it hang, km; HIGH chosen, the bands' size measured with it)
// (each: which field, its tile's width in km across and along the clouds' own rolls, which lie from north to south as on those photographs, its share, how it is turned, how much faster than the deck it goes, so that the clouds change as they drift.
//  LUMPS: single clouds and the light deck, rounded bellies with light gaps between them, on the screen some three times as wide as high as in 8009; ROLLS: the rain cloud's broad fields. All chosen beside the photographs; the lumps' brightness and spread by height then come out as measured)
const layers = list => { const all = Math.hypot(...list.map(l => l[3])); return list.map(([k, wide, long, share, turn, pace]) => ({ k, wide, long, share: share / all, cos: Math.cos(turn), sin: Math.sin(turn), pace })); };
export const LUMPS = layers([[0, 9, 13, 0.42, 0.05, 1], [1, 4.4, 6.6, 0.74, 0.35, 1.12], [2, 2.3, 3.1, 0.46, -0.35, 0.9], [3, 1.1, 1.3, 0.2, 0.6, 1.25]]), ROLLS = layers([[0, 14, 28, 0.62, 0.05, 1], [1, 8, 15, 0.62, 0.3, 1.12], [2, 4.2, 6.6, 0.36, -0.25, 0.9], [3, 1.9, 2.6, 0.12, 0.6, 1.25]]);
export const WIND = [0.0167, 0.0067];   // (km a second, east and south: 18 m/s up there; chosen)

/** (in some twenty pieces of 3 ms: each step of the walk through `pieces` is one; the page takes a picture between two of them) */
export const pattern = seed => { for (const p = pieces(seed);;) { const { value, done } = p.next(); if (done) return value; } };
export function* pieces(seed = 5) {
  const out = new Float32Array(N * N * 4); let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  for (let k = 0; k < 4; k++) {
    for (let f = 4, much = 1; f <= 64; f *= 2, much *= 0.46) {
      const g = new Float32Array(f * f * 2); for (let i = 0; i < f * f; i++) { const a = rnd() * 2 * Math.PI; g[2 * i] = Math.cos(a); g[2 * i + 1] = Math.sin(a); }
      const dot = (i, j, x, y) => { const q = 2 * ((j % f) * f + i % f); return g[q] * x + g[q + 1] * y; };
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x * f / N, v = y * f / N, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = fade(a), q = fade(b), top = dot(i, j, a, b) * (1 - p) + dot(i + 1, j, a - 1, b) * p, low = dot(i, j + 1, a, b - 1) * (1 - p) + dot(i + 1, j + 1, a - 1, b - 1) * p; out[(y * N + x) * 4 + k] += much * (top * (1 - q) + low * q); }
      yield;
    }
    let m = 0, q = 0; for (let i = k; i < out.length; i += 4) { m += out[i]; q += out[i] ** 2; } m /= N * N; const by = 1 / Math.sqrt(q / (N * N) - m * m); for (let i = k; i < out.length; i += 4) out[i] = (out[i] - m) * by;
  }
  return out;
}
const read = (tile, k, u, v) => { const x = (u - Math.floor(u)) * N - 0.5, y = (v - Math.floor(v)) * N - 0.5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, at = (i, j) => tile[(((j + N) % N) * N + (i + N) % N) * 4 + k]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
/** (THICK: a deck is not a painted ceiling: its lumps hang down, and seen flat they are not drawn out without end. On the photographs a lump is 8 times as wide as high at 2 degrees, 5 to 6 times at 5 to 12: MEASURED; so the pattern goes by HIGH / (sine + THICK), the rain cloud's by THIN: chosen) */
export const THICK = 0.09, THIN = 0.05;
/** How far off a line of sight that rises by its sine `up` meets a shell `high` km over the round Earth, km. */
export const reach = (up, high) => { const r = EARTH * up, q = 2 * EARTH * high + high * high; return q / (r + Math.sqrt(r * r + q)); };
export const thicknessAt = (tile, [x, y, z], t) => { const far = HIGH / (Math.max(y, 0) + THICK); return LUMPS.reduce((s, { k, wide, long, share, cos, sin, pace }) => { const e = x * far - WIND[0] * t * pace, n = z * far - WIND[1] * t * pace; return s + share * read(tile, k, (e * cos + n * sin) / wide, (n * cos - e * sin) / long); }, 0); };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const edge = c => 3.2 * (1 - 2 * c), DENSE = 1.9, RIM = 0.45, CLOSES = 0.85;   // (at half cover half of the sky; DENSE, RIM: how soon a cloud hides what is behind it, and how thick its thin rim is that still lets the blue through; from CLOSES on the last gaps go; chosen)
export const covers = (n, c) => { if (c <= 0) return 0; const x = Math.max(0, n - edge(c)); return Math.max(1 - Math.exp(-DENSE * x * x / (x + RIM)), smooth(CLOSES, 1, c)); };
/** (asked over a disc 5 degrees wide round the sun, or every rim of a cloud would switch the light; and only half by what stands there, half by the cover alone, so that sliding always goes one way: chosen) */
export const sunshine = (tile, sun, c, t) => {
  if (c <= 0) return 1; if (c >= 1) return 0; let s = 0; const flat = Math.hypot(sun[0], sun[2]), side = [-sun[2] / flat, 0, sun[0] / flat], up = [-sun[0] * sun[1] / flat, flat, -sun[2] * sun[1] / flat];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const d = sun.map((v, k) => v + side[k] * i * 0.044 + up[k] * j * 0.044), l = Math.hypot(...d); s += (1 - covers(thicknessAt(tile, d.map(v => v / l), t), c)) / 25; }
  return (0.5 + 0.5 * s) * (1 - smooth(0, 1, c));
};
// The light under a closed deck, what a level face has of it (page units). OVERCAST: so that the rock and the tower of 8009 come out as they are there; RAIN: chosen, a heavy deck lets through a third to a half of that, of which the eyes take back the most.
// A face's bearing: a sky that is 1 + 2 sin(height) times as bright as at the horizon (the CIE's overcast sky) gives an upright face .396 of what a level one has, over the half of the sky it sees .79 of it, and one that looks down .43: .79 + .285 y - .075 y^2.
// (WHITE: of that, what white water gets: the rock's own colours were taken out of the photographs with a light chosen too strong for them, place.json, paint)
export const OVERCAST = [0.67, 0.74, 0.84], RAIN = [0.51, 0.56, 0.62], WHITE = 0.68, CIE = [0.79, 0, 0.285, 0, 0, 0, 0, 0, -0.075];
export function daylight(place, { clouds: c, thick: th }, S) {
  const L = place.light, mix = (a, b, t) => (t <= 0 ? a : a + (b - a) * t), under = OVERCAST.map((v, i) => mix(v, RAIN[i], th)), y = place.sun.dir[1];
  const level = L.from[0].map((v, i) => L.sun[i] * y + L.from.reduce((s, k, j) => s + k[i] * [1, 0, 1, 0, 0, 0, 0, 0, 1][j], 0)), was = L.bounce;
  const bounce = under.map((v, i) => was[i] / level[i] * v);   // (the ground throws back the same share of what falls on it)
  return { sun: L.sun.map(v => v * S), from: L.from.map((k, j) => k.map((v, i) => mix(v, under[i] * CIE[j], c))), sky: L.sky.map((v, i) => mix(v, under[i], c)), bounce: was.map((v, i) => mix(v, bounce[i], c)), under, level, day: under.map((v, i) => mix(1, v / level[i], c)) };
}
