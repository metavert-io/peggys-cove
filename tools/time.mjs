// node tools/time.mjs [<query> ...]: the graphics card's own time for a picture, whole and part by part, and what the page holds (triangles, pictures, bytes loaded).
//   The parts are what the page lists in __page.ctx.parts. The sea's cost is the whole picture less the one without it; every other part's cost is taken with the sea hidden, for a part left out uncovers the
//   dear sea behind it. The clock and its traps: timer.mjs. Pictures with and without a part take turns over ROUNDS rounds (10).
//   W, H: the picture's size (1600 x 900). JSON=1: the numbers alone.
//   Default queries: the opening view and the three buttons'.
import { open } from './browser.mjs';
import { timer } from './timer.mjs';
import { count } from './memory.mjs';
const queries = process.argv.slice(2), W = +(process.env.W ?? 1600), H = +(process.env.H ?? 900), ROUNDS = +(process.env.ROUNDS ?? 10), out = [], f = x => (x == null ? '-' : x.toFixed(2));
for (const q of queries.length ? queries : ['', 'look=gully', 'look=boulders', 'look=lighthouse']) {
  const { page, close } = await open(`?shot&scale=1&gputime&${q}`, { width: W, height: H, args: ['--enable-dawn-features=allow_unsafe_apis', '--disable-dawn-features=timestamp_quantization'], before: async p => { await p.addInitScript(count); await p.addInitScript(() => performance.setResourceTimingBufferSize(3000)); } });
  try {
    await page.evaluate(timer);
    const r = await page.evaluate(async rounds => {
      const { app, ctx } = window.__page, R = app.renderer, parts = ctx.parts ?? {}, others = Object.keys(parts).filter(k => k !== 'sea'), was = new Map(Object.values(parts).flat().map(o => [o, o.visible]));
      const without = (...names) => () => { for (const [k, list] of Object.entries(parts)) for (const o of list) o.visible = was.get(o) && !names.includes(k); };
      const took = await window.__timer.turns({ whole: without(), dry: without('sea'), ...Object.fromEntries(others.map(k => [k, without('sea', k)])) }, rounds), cost = { sea: took.whole.all - took.dry.all, ...Object.fromEntries(others.map(k => [k, took.dry.all - took[k].all])) }, triangles = {};
      for (const k of Object.keys(parts)) { let n = 0; for (const o of parts[k]) o.traverse(m => { const g = m.geometry; if (g) n += (g.drawRange.count < Infinity ? g.drawRange.count : g.index ? g.index.count : g.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : g.instanceCount !== undefined && g.instanceCount !== Infinity ? g.instanceCount : 1); }); triangles[k] = Math.round(n); }
      const res = performance.getEntriesByType('resource').filter(e => /\/data\//.test(e.name));
      return { whole: took.whole, cost, triangles, loadedMB: res.reduce((s, e) => s + (e.encodedBodySize || e.decodedBodySize), 0) / 1e6, card: window.__card(), size: [R.domElement.width, R.domElement.height] };
    }, ROUNDS), w = r.whole;
    out.push({ query: q || 'start', ...r }); if (process.env.JSON) continue;
    console.log(`${(q || 'start').padEnd(18)} ${r.size.join(' x ')}: ${f(w.all)} ms (drawing ${f(w.draw)}, computing ${f(w.compute)}; the middle one ${f(w.middle)}; by the wall clock ${f(w.wall)}) | ${Object.entries(r.cost).map(([k, v]) => `${k} ${f(v)}`).join(', ')}`);
    console.log(`${''.padEnd(18)} ${w.draws} draws, ${w.copies} copies of the picture, triangles ${Object.entries(r.triangles).map(([k, v]) => `${k} ${(v / 1000).toFixed(0)}k`).join(', ')} | on the card ${r.card.textures} pictures, ${r.card.texturesMB.toFixed(0)} MB, and ${r.card.buffersMB.toFixed(0)} MB of buffers | loaded ${f(r.loadedMB)} MB`);
  } finally { await close(); }
}
if (process.env.JSON) console.log(JSON.stringify(out, null, 1));
