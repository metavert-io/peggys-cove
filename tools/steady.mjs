// node tools/steady.mjs [<seconds>] (60): does it keep sixty pictures a second? The page as a visitor has it, watched while one turns all round, walks, uses the buttons and stands still.
//   Counted at every chance the browser gives for a picture: whether the page drew one, how long after the one before, and how long the card took until it was done with it. A picture is late when
//   more than one and a half sixtieths have passed since the last one. The latest are listed with the moment and the way one looked. Exit code 1 when a picture in a hundred or more is late.
//   W, H, SCALE: the window (1600 x 900) and the pixel ratio (1). QUERY: more for the page's address.
import { open } from './browser.mjs';
const seconds = +(process.argv[2] ?? 60), W = +(process.env.W ?? 1600), H = +(process.env.H ?? 900), { page, close } = await open(`?scale=${process.env.SCALE ?? 1}&${process.env.QUERY ?? ''}`, { width: W, height: H }); let bad = false;
try {
  await page.waitForFunction(() => window.__page.whole, null, { timeout: 40000 }); await page.waitForTimeout(1500);
  const r = await page.evaluate(async seconds => {
    const { app, ctx } = window.__page, { viewer, place } = ctx, { walker } = viewer, queue = app.renderer.backend.device.queue, draw = app.draw, at = [], card = [], chances = [];
    app.draw = function () { draw.call(app); const t = performance.now(), d = app.camera.getWorldDirection(new window.__page.THREE.Vector3()); at.push([t, Math.round((Math.atan2(d.x, -d.z) * 180 / Math.PI + 360) % 360)]); queue.onSubmittedWorkDone().then(() => card.push(performance.now() - t)); };
    // (a third turning once all round, a fifth walking out, sideways and back, a fifth on the buttons, the rest standing on the opening view)
    const part = [[0.34, t => walker.drive({ turn: 2 * Math.PI / (0.34 * seconds) / 1.3 })], [0.4, () => walker.drive({ forward: 1 })], [0.47, () => walker.drive({ side: 1 })], [0.54, () => walker.drive({ forward: -1 })], ...['gully', 'boulders', 'lighthouse', 'start'].map((k, i) => [0.6 + 0.06 * i, () => { walker.drive({}); viewer.look(k); }]), [1.01, null]]; let now = -1; const t0 = performance.now();
    await new Promise(end => { const tick = t => { chances.push(t); const s = (performance.now() - t0) / 1000 / seconds, k = part.findIndex(([until]) => s < until); if (k !== now) { now = k; part[k]?.[1]?.(); } s < 1 ? requestAnimationFrame(tick) : end(); }; requestAnimationFrame(tick); });
    walker.drive({}); app.draw = draw; await queue.onSubmittedWorkDone(); return { at: at.map(([t, b]) => [t - t0, b]), card, chances: chances.length, size: [app.renderer.domElement.width, app.renderer.domElement.height], spot: place.spot };
  }, seconds);
  const gaps = r.at.slice(1).map(([t, b], i) => ({ ms: t - r.at[i][0], at: t / 1000, bearing: b })), late = gaps.filter(g => g.ms > 25), sorted = [...r.card].sort((a, b) => a - b), q = p => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]; bad = late.length >= gaps.length / 100;
  console.log(`${bad ? 'FAIL ' : 'ok   '} ${r.size.join(' x ')}, ${seconds} s: ${r.at.length} pictures, ${(gaps.length / (r.at.at(-1)[0] - r.at[0][0]) * 1000).toFixed(2)} a second (${r.chances} chances); late ${late.length}; the longest wait ${Math.max(...gaps.map(g => g.ms)).toFixed(1)} ms; from handing a picture to the card until it is done ${q(0.5).toFixed(1)} ms in the middle, ${q(0.99).toFixed(1)} at the 99th of a hundred`);
  for (const g of late.sort((a, b) => b.ms - a.ms).slice(0, 8)) console.log(`       ${g.ms.toFixed(1)} ms at ${g.at.toFixed(1)} s, looking to ${g.bearing} degrees`);
} finally { await close(); }
process.exit(bad ? 1 : 0);
