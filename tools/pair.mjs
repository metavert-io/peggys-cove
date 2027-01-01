// node tools/pair.mjs <places.json>: what one switch on the page costs the graphics card, in pairs: pictures with it and without it take turns over ROUNDS rounds (12), at each place.
//   places.json: { query, off, on: what to run in the page, places: [{ name, run }] }. W, H: the picture's size (1600 x 900). The clock: timer.mjs.
import { readFileSync } from 'node:fs';
import { open } from './browser.mjs';
import { timer } from './timer.mjs';
const { query = '', off, on, places } = JSON.parse(readFileSync(process.argv[2])), W = +(process.env.W ?? 1600), H = +(process.env.H ?? 900), rounds = +(process.env.ROUNDS ?? 12), f = x => (x == null ? '-' : x.toFixed(2));
const { page, close } = await open(`?shot&scale=1&gputime&${query}`, { width: W, height: H, args: ['--enable-dawn-features=allow_unsafe_apis', '--disable-dawn-features=timestamp_quantization'] });
try {
  await page.waitForFunction(() => window.__page.whole, null, { timeout: 40000 }); await page.evaluate(timer);
  for (const { name, run } of places) {
    const r = await page.evaluate(async ({ run, off, on, rounds }) => { await (0, eval)(run); const go = s => () => (0, eval)(s); return window.__timer.turns({ off: go(off), on: go(on) }, rounds); }, { run, off, on, rounds });
    console.log(`${name.padEnd(12)} without ${f(r.off.all)} ms, with ${f(r.on.all)} ms: ${f(r.on.all - r.off.all)} ms (the middle ones ${f(r.off.middle)}, ${f(r.on.middle)}: ${f(r.on.middle - r.off.middle)})`);
  }
} finally { await close(); }
