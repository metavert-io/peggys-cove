// The land's own share of brightness, by the place one stands at: numbers only, for the tests too. The telephone lifts dark land and holds sky and white water back, and it did so more the farther out on the slabs the photographs were taken (3169, 3170: the
// land there is about a doubling brighter than the page's under the same sky). That much is not to be had honestly; this is a part of it, CHOSEN after those photographs, and small enough that nobody sees it come.
//   place.lift: { slope: how much at most a metre of way changes it, most (both in doublings), none: [[east, north, within so many metres it is 0], ...], round: how softly one rule passes into the next }
// It depends on the place alone, not on the look, the time or the way one came. shell/app.js multiplies with it what lies on the ground: rock, grass, boulders, steps, and the bottom of water as far as one sees it. Not sky, sea, foam, mirrors, houses or the white wall.
/** The smaller of two, passing softly from one to the other: never steeper than the steeper of them. */
const lesser = (a, b, w) => { const h = Math.max(0, 1 - Math.abs(a - b) / w); return Math.min(a, b) - w * h * h / 4; };
/** Never below 0, leaving it softly. */
const above = (x, w) => (x <= -w ? 0 : x >= w ? x : (x + w) ** 2 / (4 * w));
/** In doublings, at so many metres east and north. */
export const lift = (east, north, L) => above(L.none.reduce((m, [e, n, r]) => lesser(m, L.slope * (Math.hypot(east - e, north - n) - r), L.round), L.most), L.round / 5);
