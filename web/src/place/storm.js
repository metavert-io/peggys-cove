// How stormy the sea is: one number k, from 0 (calm) over 0.4 (the sea of that morning, exactly as measured and matched to the photographs) to 1 (storm), turned while one looks.
//   const storm = createStorm({ water, U, splash }) -> { set(k), force(k), step(dt), now (the k in force for the eyes' height), wind, swell }
// All numbers but those at 0.4 are chosen, by the rules of real seas: the swell's height and period go together (Pierson and Moskowitz 1964: the taller, the longer), each wave of the morning's list grows or shrinks as the
// spectrum of that height and period asks at its own frequency (so no wave jumps, and none is new); the wind roughens the water as Cox and Munk (1954) measured, its slopes' square growing with the wind; whitecaps cover the share that
// Monahan and O'Muircheartaigh (1980) give for the wind, from about 8 m/s on. Foam, bodies and splashes have no dial of their own: they follow from what breaks.
const TODAY = 0.4, G = 9.81;
/** Through three points at 0, TODAY and 1. */
const through = (a, b, c) => k => { const s = (b - a) / TODAY, t = (c - b) / (1 - TODAY); return a + s * k + (t - s) * k * (k - TODAY); };
export const swellOf = (Hs, Tp, [H0, T0, H1, T1]) => ({ height: through(H0, Hs, H1), period: through(T0, Tp, T1) });

/** How much of a storm is still to be seen: it goes up with the swell, but when the swell falls it stays as high as the swell was at any time in the last HOLD seconds, for so long tall waves that are under way still
 *  run in, and only then goes down, by a share of 1 / FALL a second. The eyes' height and all that a storm needs to be drawn well (drops, foam on steep water, bodies) go by it; what makes the sea does not. No water in it: a test may run it alone. */
export const HOLD = 22, FALL = 6;
export const seenLaw = (at = TODAY, hold = HOLD, fall = FALL) => {
  let now = at, t = 0, past = [[0, at]];   // (the swell of the last `hold` seconds, as far as nothing later was as high: the first is the highest)
  return {
    step(dt, goal, swell) {
      t += dt; while (past.length && past[past.length - 1][1] <= swell) past.pop(); past.push([t, swell]); while (past[0][0] < t - hold) past.shift();
      const top = past[0][1]; now = top >= now ? top : top + (now - top) * Math.exp(-dt / fall); if (top === goal && now - goal < 5e-4) now = goal; return now;
    },
    force(k) { now = k; t = 0; past = [[0, k]]; }, get now() { return now; },
  };
};

const U_ = w => ({ uneven: w.U.uneven.value.y, stay: w.U.stay.value.clone() });

export function createStorm({ water, foam, U, splash, relief, sower = [water.A.sower, water.B.sower], range = [0.3, 6, 4.5, 13], rise = 0.8, wind: W = 6.5, winds = [2, 15] }) {
  const list = water.M.waves, buf = water.waves.value, Hs = 4 * Math.sqrt(list.reduce((s, w) => s + w[0] ** 2 / 2, 0));
  // (the period at the peak from the mean one: Tp = Tm / .86, between a young sea and swell; the list's own peak lies at 9.4 s)
  const m0 = list.reduce((s, w) => s + w[0] ** 2, 0), m1 = list.reduce((s, w) => s + w[0] ** 2 * w[3], 0), Tp = 2 * Math.PI * m0 / m1 / 0.86, sea = swellOf(Hs, Tp, range), blow = through(winds[0], W, winds[1]);
  /** Every wave's height at k, m. */
  const heights = k => {
    if (Math.abs(k - TODAY) < 1e-4) return list.map(w => w[0]);
    const p = (2 * Math.PI / sea.period(k)) ** 4, p0 = (2 * Math.PI / Tp) ** 4, a = list.map(w => w[0] * Math.exp(-0.625 * (p - p0) / w[3] ** 4)), h = 4 * Math.sqrt(a.reduce((s, v) => s + v * v / 2, 0));
    return a.map(v => v * sea.height(k) / h);
  };
  // A storm's swell comes from the south-west and west-south-west, not from the south as that morning's: that one stays as it is, and over .4 GALE waves more are laid over it, so high that both together are as high as k asks. (Chosen, all of
  // it. From the south the headland under the lighthouse keeps most of the swell from the rocks before the start: of 3.9 m outside 1.5 were left there, though the water is 5 m deep.) Big waves come in sets: three narrow bands of
  // periods, 1/SET apart, are in step every SET seconds; each band is a dozen waves a little apart in direction, half of them in period as well, so no two sets are alike.
  const SET = 36, FROM = 236, AT = [10, 36], deepAt = 15.5, GALE = water.GALE, gale = [], rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(4711);
  for (let i = 0; i < GALE; i++) {
    const band = i % 3, f = 1 / range[3] + (band - 1) / SET + (i % 12 < 6 ? 0 : (rnd() - 0.5) * 0.006), o = 2 * Math.PI * f, dir = (FROM + (rnd() + rnd() + rnd() - 1.5) * 26) * Math.PI / 180; let k = o * o / G; for (let q = 0; q < 60; q++) k = 0.5 * k + 0.5 * o * o / (G * Math.tanh(k * deepAt));
    const x = -Math.sin(dir), y = -Math.cos(dir), a = Math.sqrt([0.2, 0.5, 0.3][band]) * (0.7 + 0.6 * rnd()); gale.push({ a, o, k, x, y, late: (rnd() - 0.5) * 1.5 });
  }
  // (in step as they are they are higher than their squares' sum: their height is taken from ten minutes of them)
  { let q = 0; for (let t = 0; t < 600; t += 0.5) q += gale.reduce((s, w) => s + w.a * Math.cos(w.o * t + w.late), 0) ** 2 / 1200; for (const w of gale) w.a /= 4 * Math.sqrt(q); }
  let first = 0;
  /** The sets begin anew: a big one is at the rocks at `when`, s of the water's clock. */
  const begin = when => { first = when; gale.forEach((w, i) => buf.array.set([0, w.k * w.x, w.k * w.y, w.o, w.o * when - w.k * (w.x * AT[0] + w.y * AT[1]) + w.late, w.o / w.k * w.x, w.o / w.k * w.y, 0], (list.length + i) * 8)); };
  const blown = splash?.U.wind.value.clone(), TALL = relief?.V.tall.value, steep = u => Math.sqrt((0.003 + 0.00512 * u) / (0.003 + 0.00512 * W)), old = {}, keep = (o, n) => { old[n] ??= o[n].value.clone?.() ?? o[n].value; return old[n]; };
  let goal = TODAY, wind = TODAY, swell = TODAY, tide = TODAY, wrote = -1, open = 0; const own = U_(water), seen = seenLaw();
  function apply(anew = false) {
    if (Math.abs(swell - wrote) > 2e-4 || (swell === goal && wrote !== swell)) {
      heights(Math.min(swell, TODAY)).forEach((a, i) => { buf.array[i * 8] = a; }); const more = swell > TODAY ? Math.sqrt(Math.max(0, sea.height(swell) ** 2 - Hs ** 2)) : 0; gale.forEach((w, i) => { buf.array[(list.length + i) * 8] = w.a * more; });
      water.WAVES.value = list.length + (more > 0 ? GALE : 0); buf.needsUpdate = true; wrote = swell; }
    // (a storm piles the sea up on the coast, and blows best at high tide: chosen, nothing up to .4, .3 m at .7, `rise` at 1)
    const t = Math.max(0, (tide - TODAY) / (1 - TODAY)); water.surge.value = water.outer.U.seaLevel.value = water.inner.U.seaLevel.value = rise * (0.5 * t + 0.5 * t ** 2.2);
    // (in the calm less of the foam is drawn together, and what there is goes sooner: chosen)
    const low = Math.max(0, 1 - swell / TODAY); water.U.uneven.value.y = own.uneven + 1.6 * low; water.U.stay.value.z = own.stay.z * (1 - 0.55 * low); water.U.stay.value.w = own.stay.w * (1 - 0.55 * low); water.push.value = open > 0 ? 0.03 : 0;
    U.froth.value = 0.1 + 0.1 * t; U.top.value = 0.3 + 0.6 * t;   // (a storm's crests are torn, by .3 to .6 m along them: chosen)
    const u = blow(wind); U.storm.value.set(steep(u), wind < TODAY ? 0.25 + 0.75 * wind / TODAY : 1 + 1.5 * (wind - TODAY) / (1 - TODAY), Math.min(1, 3.84e-6 * u ** 3.41 * smooth((u - 6.6) / 2.4) / 0.0393), wind);
    const more = swell < TODAY ? (swell / TODAY) ** 1.5 : 1 + 2 * (swell - TODAY) / (1 - TODAY); for (const s of sower) s.rate = more;   // (old foam drifting in: as much more as more breaks out there)
    const late = Math.max(0, (seen.now - TODAY) / (1 - TODAY)); if (relief) relief.V.tall.value = TALL + 3.5 * late;   // (what is drawn, not what the sea is: held while the last tall waves run in, or they came in as that morning's sea is drawn, with white discs for drops and drawn-out foam)
    const side = foam.U.side.value = smooth((seen.now - TODAY) / 0.15); if (water.U?.shears) water.U.shears.value.z = 30 * side; if (foam.U.press) foam.U.press.value.z = side; if (relief) relief.lives(1.2 - 0.7 * side, 12 + 24 * side, anew);
    if (splash) { splash.U.storm.value = late; splash.U.wind.value.copy(blown).multiplyScalar(Math.max(1, blow(wind) / W)); }
  }
  const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }, hold = k => Math.min(1, Math.max(0, +k || 0));
  return {
    heights, sea, blow, Tp, Hs,
    set(k) { const g = hold(k); if (g === goal) return; if (g > TODAY && swell <= TODAY + 1e-3) begin(water.now + 24); if (Math.abs(g - swell) > 0.02) open = 9; goal = g; },
    /** The swell is let in over the deep water for so many seconds more. */
    fill(s) { if (Math.abs(goal - TODAY) > 1e-4) open = s; apply(); },
    /** At once, without the time it takes in nature (tests, stills). */
    force(k) { goal = wind = swell = tide = hold(k); seen.force(goal); begin(water.M.start + 62); open = 0; apply(true); },
    /** (the wind's waves follow within some 5 s; the swell changes at the solved water's rims within some 6 s and comes in from there as waves do) */
    step(dt) {
      if (open > 0) { open -= dt; if (open <= 0) water.push.value = 0; }
      if (wind === goal && swell === goal && seen.now === goal && tide === goal) { seen.force(goal); return; }
      const go = (v, s) => { const n = v + (goal - v) * (1 - Math.exp(-dt / s)); return Math.abs(goal - n) < 5e-4 ? goal : n; };
      wind = go(wind, 1.2); swell = go(swell, 2.2); tide = go(tide, goal > tide ? 9 : 7); seen.step(dt, goal, swell); apply();
    },
    /** Another height and period for 1 (to try). */
    reach(H, T) { Object.assign(sea, swellOf(Hs, Tp, [range[0], range[1], H, T])); wrote = -1; },
    get now() { return seen.now; }, get goal() { return goal; }, get wind() { return wind; }, get swell() { return swell; },
  };
}
