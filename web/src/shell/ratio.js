// The page's resolution follows the time its pictures take (all numbers here are chosen). The aim is 60 a second, 30 the floor.
//   Late: pictures that take more than 18 ms on average for a second, and the card the reason: the pixel ratio goes down to what firstRatio() gives, in one step.
//   Slow: more than 30 ms for half a second, and the card not known to be done early (then a smaller picture would not help): down by as many eighths as their time asks for, to 0.75 at least.
//   Back up toward `most`, an eighth at a time, by trying: after 5 s of pictures faster than 19 ms, not within 10 s of going down. A try that fails (within 15 s) costs a second of slower pictures; the next one waits four times as long
//     (40 s, then 160), until one has walked on. The card's time says nothing here: a card with little to do slows itself down (measured: 13.5 ms a picture at .75, at .875 and at 1 alike)
//   createRatio({ most, on, idle: () -> whether the page is computing its way over a cut, or holding its last picture }) -> R
//   R.picture(ms, ratio) -> the ratio from here on. ms: the time since the picture before, which counts only if the page was idle at neither end of it: how long
//     a computed skip or a wait takes says nothing of what a picture costs
//   R.card(ms, ratio)    how long the card was at work on a picture drawn at that ratio (createClock below)
//   R.moved()            one stands elsewhere: tries may begin afresh
//   R.drawn()            after each picture: a skip that began in it leaves the next one's time out
//   R.begin(ratio)       the page has loaded: counts from here, from nothing (while it loads R.on is false: how long pictures take then says little)
//   R.busy() -> how long the card is at a picture of today's size, ms: the middle of the last forty, null before there are twenty
//   R.on, R.ema (ms, smoothed), R.slow, R.late, R.fast (ms so far over and under), R.most, R.least
//   createClock(done: () -> a promise, kept when the card has done all it was given; now) -> { begin(), end(say) }     round every picture: say(ms), the time the card was at it. A picture that
//     waited for the one before counts from that one's end on
//   firstRatio([{ ratio, ms, steps }, ...], { most, least }) -> ratio     pictures measured. Two sizes with one step of the sea, and the smaller with two (steps: 2; left out: a second step costs
//     nothing). So a picture is a fixed part, a part by the pixel and a part by the step; the most eighths at which it keeps within 95 % of a sixtieth of a second, else, two steps then falling to
//     each picture, of the 28 ms a slow one is brought down to, else the least. One size measured: a fifth of it is taken as fixed
export const STEP = 0.125, EASY = 28, FIXED = 0.2, WAIT = 10000, TRIED = 15000;
export function firstRatio(seen, { most, least = 0.75, share = 0.95 }) {
  const one = seen.filter(x => x.steps !== 2).sort((x, y) => x.ratio - y.ratio), a = one[0], b = one.at(-1), two = seen.find(x => x.steps === 2);
  const per = b.ratio > a.ratio ? Math.max(0, (b.ms - a.ms) / (b.ratio ** 2 - a.ratio ** 2)) : a.ms * (1 - FIXED) / a.ratio ** 2, fixed = Math.max(0, a.ms - per * a.ratio ** 2), step = two ? Math.max(0, two.ms - a.ms) : 0;
  for (const left of [1000 / 60 * share - fixed, EASY * share - fixed - step]) {
    const r = left <= 0 ? 0 : per > 0 ? Math.floor(Math.sqrt(left / per) / STEP + 1e-6) * STEP : most;
    if (r >= least) return Math.min(most, r);
  }
  return Math.min(most, least);
}
export function createClock(done, now = () => performance.now()) {
  let from = 0, before = 0;
  return { begin() { from = now(); }, end(say) { const t = from; done().then(() => { const e = now(); say(e - Math.max(t, before)); before = e; }, () => {}); } };
}
export function createRatio({ most, on = true, idle = () => false, least = 0.75 }) {
  let was = false, since = Infinity, risen = Infinity, wait = WAIT, took = [], at = 0;
  const middle = () => (took.length < 20 ? null : [...took].sort((a, b) => a - b)[took.length >> 1]), fits = (ratio, share) => { const ms = middle(); return ms === null ? null : firstRatio([{ ratio, ms }], { most: R.most, least, share }); };
  const down = r => { wait = risen < TRIED ? Math.min(wait * 4, 160000) : WAIT; R.slow = R.late = R.fast = 0; since = 0; risen = Infinity; took = []; return r; };
  const R = {
    on, ema: 16.7, slow: 0, late: 0, fast: 0, most, least, busy: middle,
    card(ms, ratio) { if (ratio !== at) { at = ratio; took = []; } took.push(ms); if (took.length > 40) took.shift(); },
    picture(ms, ratio) {
      const out = was || !!idle(); was = false;
      if (!R.on || out) return ratio;
      ms = Math.min(ms, 100);   // (one long pause, a tab that was hidden or pictures put on the card, is no slow machine: only pictures that stay slow count)
      R.ema += (ms - R.ema) * 0.1; since += ms; risen += ms;
      R.slow = R.ema > 30 ? R.slow + ms : 0; R.late = R.ema > 18 ? R.late + ms : 0; R.fast = R.ema < 19 ? R.fast + ms : 0;
      if (R.late > 1000 && risen < TRIED && ratio > least) { R.ema = 16.7; return down(ratio - STEP); }   // (a try that failed: back to where it held)
      if (R.late > 1000 && ratio > least && at === ratio) { const r = fits(ratio, 0.95), busy = middle(); if (r !== null && busy > 14 && r < ratio) { R.ema = 16.7; return down(r); } }   // (14: a card that is done sooner is not why they are late)
      // (a picture's time goes at the most by its pixels: as many eighths as would bring it to EASY if it all did, one at least. The mean then starts from there)
      if (R.slow > 500 && ratio > least && !(at === ratio && middle() !== null && middle() <= 14)) { const r = Math.max(least, Math.min(ratio - STEP, Math.ceil(ratio * Math.sqrt(EASY / R.ema) / STEP - 1e-6) * STEP)); R.ema = Math.max(EASY, R.ema * (r / ratio) ** 2); return down(r); }
      if (R.fast > 5000 && since > wait && ratio < R.most) { R.fast = 0; risen = 0; return Math.min(R.most, ratio + STEP); }
      return ratio;
    },
    moved() { wait = WAIT; },
    drawn() { was = !!idle(); },
    begin(ratio) { Object.assign(R, { on, ema: 16.7, slow: 0, late: 0, fast: 0 }); since = risen = Infinity; wait = WAIT; took = []; was = true; return ratio; },
  };
  return R;
}
