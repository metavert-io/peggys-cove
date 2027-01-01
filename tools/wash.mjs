// node tools/wash.mjs <out> [seconds]: how high the waves get. The page's own water, run on for ten minutes without pictures, and the highest it stood at every place: 25 cm on the rocks, 1 m farther out
//   -> <out>-inner.f32, <out>-outer.f32 (the water's height over the calm sea of place.json, metres; -99 where there was never more than 5 cm; rows from south to north) and <out>.json (their sizes and places): WASH=<out>.json for tools/walk.py,
//   which keeps the eyes over it.
import { writeFileSync } from 'node:fs'; import { open } from './browser.mjs';
const out = process.argv[2], secs = +(process.argv[3] ?? 600), { page, close } = await open('?shot&scale=1&hide=lighthouse,restaurant,deck,house,village', { width: 320, height: 200 });
const r = await page.evaluate(async secs => {
  const { ctx } = window.__page, w = ctx.sea.water, R = ctx.app.renderer, T = await import(performance.getEntriesByType('resource').map(e => e.name).find(n => /three_tsl/.test(n))); ctx.sea.mesh.visible = false; ctx.app.renderer.setAnimationLoop(null); await new Promise(q => setTimeout(q, 500));
  const keep = ['inner', 'outer'].map(k => { const { nx, nz } = w.M[k], top = T.instancedArray(nx * nz, 'float'); return { k, top, run: T.Fn(() => { const i = T.instanceIndex; top.element(i).assign(T.max(top.element(i), w[k].watA.element(i).x)); })().compute(nx * nz) }; });
  w.again(); const at = performance.now(); let i = 0; for (; i < secs * 60 && performance.now() - at < 150000; i++) { w.outer.step(1 / 60, 1); w.inner.step(1 / 60, 4); for (const q of keep) R.compute(q.run); if (i % 20 === 19) await R.backend.device.queue.onSubmittedWorkDone(); }
  const got = { ran: i / 60 }; for (const { k, top } of keep) { const m = w.M[k], bed = w.bed[k], d = new Float32Array(await R.getArrayBufferAsync(top.value)); got[k] = { nx: m.nx, nz: m.nz, e0: m.origin[0], n0: m.origin[1], st: m.dx, high: Array.from(d, (h, q) => (h > 0.05 ? +(h + bed[q]).toFixed(3) : -99)) }; }
  return got;
}, secs); await close();
const { ran, ...grids } = r; for (const [k, g] of Object.entries(grids)) { writeFileSync(`${out}-${k}.f32`, Buffer.from(new Float32Array(g.high).buffer)); const wet = g.high.filter(h => h > -99); console.log(`${k}: ${(wet.length * g.st ** 2).toFixed(0)} m2 stood under more than 5 cm at some moment, highest ${wet.reduce((a, b) => Math.max(a, b), -99).toFixed(2)} m`); delete g.high; }
writeFileSync(`${out}.json`, JSON.stringify({ ran, ...grids })); console.log(`${ran.toFixed(0)} s of water`);
