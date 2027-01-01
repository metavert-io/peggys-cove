// What is known of rain, in numbers and without a picture: for the page (place/weather.js and what follows from it), its tools and its tests.
//   goals(k)      the weather the slider asks for: 0 the clear morning of the photographs, HALF overcast without rain, 1 heavy rain -> { clouds, thick, rate, wet, pond } (place/weather.js says what each is)
//   rateOf(k)     rain, mm an hour: nothing up to HALF, then as the square of the rest of the way, so that a drizzle has room; MOST at 1 (both chosen; 25 mm an hour is heavy rain that lasts, not a cloudburst)
//   spread(R)     how large the drops are: { much, slope }, drops a cubic metre and a millimetre of width = much e^(-slope D), D in mm (Marshall and Palmer 1948)
//   speedOf(D)    how fast a drop so wide falls in still air, m/s (Atlas, Srivastava and Sekhon 1973, after Gunn and Kinzer's measurements of 1949; good from .6 to 5.8 mm)
//   strikes(R, D) how many drops wider than D strike a level square metre in a second
//   dims(R)       what the rain takes from the light on its way, a metre: twice the breadth of all drops together, as drops are much wider than light's waves; from the same spread of sizes, so .37 R^.63 a kilometre
export const HALF = 0.5, MOST = 25;
const part = (k, a, b) => Math.min(1, Math.max(0, (k - a) / (b - a)));
export const rateOf = k => MOST * part(k, HALF, 1) ** 2;
export const goals = k => { const over = part(k, HALF, 1); return { clouds: part(k, 0, HALF), thick: over, rate: rateOf(k), wet: part(over, 0, 0.12), pond: part(over, 0, 0.5) }; };
export const spread = R => ({ much: 8000, slope: 4.1 * Math.max(R, 1e-3) ** -0.21 });
export const speedOf = D => Math.max(0, 9.65 - 10.3 * Math.exp(-0.6 * D));
export const strikes = (R, D = 0.2) => { if (!(R > 0)) return 0; const { much, slope: s } = spread(R); return much * Math.max(0, 9.65 * Math.exp(-s * D) / s - 10.3 * Math.exp(-(s + 0.6) * D) / (s + 0.6)); };
export const dims = R => (R > 0 ? Math.PI / 2 * spread(R).much * 2 / spread(R).slope ** 3 * 1e-6 : 0);

/** How the weather follows the slider: createLaw() -> { step(dt, k), force(k), clear, and the five numbers of goals() as they are now }. In nature clouds take hours and a puddle a night; here all of it takes seconds (every time below is chosen), but in the order of nature:
 *  it rains only out of a closed deck, rock is dark within seconds of heavy rain and later in a drizzle, hollows fill after that, and when the rain ends the drops go first, then the clouds, and the rock dries while the puddles still stand. */
export const TIMES = { clouds: [2.5, 5], thick: [3.5, 3.5], rate: [2.5, 1.5], wet: [2.5, 22], pond: [9, 40] }, CLOSED = 0.96, SHUT = 1, LAST = 0.1;   // (s: coming, going; CLOSED: from so much cloud on it rains: turned from clear to heavy rain at once, the first drops fall after 5.6 s; in full only from SHUT on, when no gap is left; LAST: the least the clouds close by, 1/s, or the last gaps would stay open under heavy rain)
export function createLaw() {
  const now = goals(0), toward = (key, goal, dt, faster = 1, least = 0) => { const [up, down] = TIMES[key], more = goal > now[key], by = (goal - now[key]) * (1 - Math.exp(-dt * faster / (more ? up : down))), v = more ? Math.min(goal, now[key] + Math.max(by, least * dt)) : now[key] + by; now[key] = Math.abs(goal - v) < 1e-3 * (key === 'rate' ? MOST : 1) ? goal : v; };
  Object.assign(now, {
    step(dt, k) {
      const to = goals(k), hard = Math.sqrt(now.rate / MOST);
      toward('clouds', to.clouds, dt, 1, LAST); toward('thick', to.thick, dt);
      const shut = part(now.clouds, CLOSED, SHUT); toward('rate', to.rate * shut * shut * (3 - 2 * shut), dt);
      // (what falls makes wet and fills, a drizzle slowly, and as long as it falls nothing dries; when nothing falls nothing gets wetter)
      toward('wet', now.rate > 0 ? Math.max(to.wet, now.wet) : Math.min(to.wet, now.wet), dt, now.rate > 0 ? Math.max(0.15, hard) : 1);
      toward('pond', now.rate > 0 ? Math.max(to.pond, now.pond) : Math.min(to.pond, now.pond), dt, now.rate > 0 ? Math.max(0.1, hard) : 1);
    },
    force(k) { Object.assign(now, goals(k)); },
  });
  /** That morning's weather, and nothing left of any other. */
  return Object.defineProperty(now, 'clear', { get: () => !(now.clouds || now.thick || now.rate || now.wet || now.pond) });
}
