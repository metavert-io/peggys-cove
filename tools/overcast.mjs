// node tools/overcast.mjs [<query> ...]: what clouds, their light and the rain's haze cost the graphics card, ms a picture, against the clear morning in the same browser; the timer: timer.mjs. W, H, ROUNDS as in time.mjs.
//   clear: no weather; half, full: the weather's number at .5 and 1; bare: 1 without what is drawn anew (the seen clouds and the haze), so that what is left are the sky's small pictures and the light's numbers
import { open } from './browser.mjs';
import { timer } from './timer.mjs';
const queries = process.argv.slice(2), W = +(process.env.W ?? 1600), H = +(process.env.H ?? 900), ROUNDS = +(process.env.ROUNDS ?? 8);
for (const q of queries.length ? queries : ['', 'look=lighthouse']) {
  const { page, close } = await open(`?shot&scale=1&gputime&${q}`, { width: W, height: H, args: ['--enable-dawn-features=allow_unsafe_apis', '--disable-dawn-features=timestamp_quantization'] });
  try {
    await page.evaluate(timer); const r = await page.evaluate(async rounds => {
      const { app, ctx } = window.__page, W = ctx.weather; await W.ready(); const veil = app.scene.getObjectByName('haze'), deck = app.scene.getObjectByName('clouds'), put = (k, all = true) => () => { W.force(k); veil?.layers.set(all ? 0 : 1); deck?.layers.set(all ? 0 : 1); };
      return window.__timer.turns({ clear: put(0), half: put(0.5), full: put(1), bare: put(1, false) }, rounds);
    }, ROUNDS);
    console.log(q || 'start', `${W} x ${H}`, Object.entries(r).map(([k, v]) => `${k} ${v.all.toFixed(2)} (middle ${v.middle.toFixed(2)})`).join(', '), `| half costs ${(r.half.all - r.clear.all).toFixed(2)}, full ${(r.full.all - r.clear.all).toFixed(2)}, of that not drawn ${(r.bare.all - r.clear.all).toFixed(2)}`);
  } finally { await close(); }
}
