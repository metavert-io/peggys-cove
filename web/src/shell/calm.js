// How the eyes' opening moves (place/exposure.js): numbers only, for the tests too. Everything in here is the logarithm of a factor.
/** What the picture asks for when its middle is so bright. */
export const asks = (centre, E) => (E.strength ? Math.log(Math.min(E.most, Math.max(E.least, (centre / E.centre) ** (-E.power * E.strength)))) : 0);
/** The rule: createCalm(E) -> { step(ask, dt, turning) -> the factor now, still(ask) -> the factor at rest, moving }. What is asked is taken as a mean over the last moment (LAG, s: opening waits a little, closing hardly). As long as that lies within
 *  `still` of what one has nothing moves; then all goes with it, in about `opens` or `closes` seconds, until it is reached or what is asked turns round. Near the start's own brightness it comes to rest at exactly 1.
 *  walk: while one walks (null: one stands), what the whole picture asks for (asksAll). Eyes that walk do not follow every rock that passes: they stay between E.walk.least and most, take what is asked as a mean over `lag` seconds, move only when it is `band`
 *  away (`back` times that to turn round, all logarithms) and then slowly and evenly, `pace` a second. Who sets off with eyes open wider comes back into that range in some seconds. (Chosen so that on the way to the lighthouse they turn round at most
 *  four times, never twice within 5 s, and move by at most .08 in any 2 s: tests, on a recorded way.)
 *  drift: how fast the land gets lighter just now for another reason, as one walks (the lift by place, app.U.land), a second: where both go the same way the eyes give way to it, so that the two together keep to `pace`.
 *  turning: how quickly one's look turns, degrees a second. In the middle of a sweep the eyes hardly open (at SWEEP half as quickly): what one only looks past is no reason to. */
const LAG = { up: 0.35, down: 0.08 }, SWEEP = 25;
export const asksAll = (bright, E) => (E.strength ? Math.log(bright / E.walk.centre) * -E.power * E.strength : 0);
export function createCalm(E) {
  const near = Math.log(1 + E.still), rest = a => (Math.abs(a) < near / 2 ? 0 : a), up = E.opens / 5.4, down = E.closes / 3.6; let now = 0, mean = 0, way = 0, all = null, pace = 0, goes = 0, last = 0; const W = E.walk;
  const stride = (ask, dt, drift) => {
    const lo = Math.log(W.least), hi = Math.log(W.most), a = Math.min(hi, Math.max(lo, ask)); if (all === null) { all = Math.min(hi, Math.max(lo, now)); pace = goes = last = 0; } all += (a - all) * (1 - Math.exp(-dt / W.lag)); mean = now; way = 0;
    const edge = Math.min(hi, Math.max(lo, now)); if (Math.abs(now - edge) > 0.02) { now += (edge - now) * (1 - Math.exp(-dt / W.home)); return Math.exp(now); }
    const d = all - now, to = Math.sign(d); if (Math.abs(d) > W.band * (last && to !== last ? W.back : 1)) { goes = 1; last = to; } else if (Math.abs(d) < 0.012) goes = 0;
    pace += ((goes ? to * Math.min(Math.max(0, W.pace - Math.max(0, to * drift)), Math.abs(d) / 0.8) : 0) - pace) * (1 - Math.exp(-dt / 0.4)); now += pace * dt; return Math.exp(now);
  };
  const C = {
    get moving() { return all === null ? way !== 0 : goes !== 0; },
    step(ask, dt, turning = 0, walk = null, drift = 0) {
      if (walk !== null && W) return stride(walk, dt, drift); all = null;
      const slow = dt / (1 + (turning / SWEEP) ** 2); mean += (ask - mean) * (1 - Math.exp(-(ask > mean ? slow / LAG.up : dt / LAG.down))); const to = rest(mean);
      if (Math.abs(to - now) > near) way = Math.sign(to - now); else if (way * (to - now) < 0) way = 0;
      if (way) { now += (to - now) * (1 - Math.exp(-(way > 0 ? slow / up : dt / down))); if (Math.abs(to - now) < 0.01 && Math.abs(ask - mean) < 0.03) { way = 0; if (!to) now = 0; } } return Math.exp(now);
    },
    still(ask) { now = mean = Math.abs(ask) < near ? 0 : ask; way = 0; all = null; return Math.exp(now); },
  }; return C;
}
/** How far it may close: E.least, and down to E.sun with the sun in the picture. sun: how far in, 0 to 1. The limit moves within about 1.5 s, so that nothing jumps when the sun comes in. -> { step(sun, dt), still(sun) }: the E to ask with. */
export function createLimit(E) {
  const to = sun => Math.log(E.least) + Math.log(Math.min(1, (E.sun ?? E.least) / E.least)) * sun, out = () => ({ ...E, least: Math.exp(low) }); let low = Math.log(E.least);
  return { step(sun, dt) { low += (to(sun) - low) * (1 - Math.exp(-dt / 0.5)); return out(); }, still(sun) { low = to(sun); return out(); } };
}
/** How far a point of the picture (x, y: -1 to 1 across it) is in it: 1 inside, 0 from an eighth outside its edge. */
export const within = (x, y) => Math.min(1, Math.max(0, (1.125 - Math.max(Math.abs(x), Math.abs(y))) / 0.125));
