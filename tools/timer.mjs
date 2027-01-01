// The graphics card's own clock, put into the page: await page.evaluate(timer) -> window.__timer = { burst(n), turns(kinds, rounds, n) }.
//   burst(n)   n whole pictures one after the other without a pause (four before them don't count) -> { all, draw, compute, wall, draws, copies }, ms a picture. all: how long the card was at work, its
//              passes laid on one line of time and overlaps counted once; wall: the same by the wall clock, never less than all, and near it when the card and not the processor sets the pace.
//   turns(kinds, rounds, n)   kinds: { name: () => put it so }; they take turns, a burst each -> { name: { the same; middle } }: the lower quarter of the rounds, for others use the card too; middle: the middle one of
//              all, which says how much the card was disturbed.
// Four traps, all cured here. three.js r0.187 draws a pass once in an animation frame (so every picture begins a frame of its own); a copy of the picture taken in the middle of a pass begins the pass anew and writes the new
// beginning over the old one (so only the first is written); its sum of the passes counts one that waits for another at full length (so they are laid on one line of time). And a card that idles between two
// pictures slows its clock down (so there is no pause).
export function timer() {
  const { app } = window.__page, R = app.renderer, B = R.backend, dev = B.device, copy = B.copyFramebufferToTexture, types = ['render', 'compute']; let copies = 0;
  if (!B.trackTimestamp) throw new Error('this browser gives no timers of the card');
  R.setAnimationLoop(null);
  B.copyFramebufferToTexture = function (texture, context, ...more) {
    const d = this.get(context).descriptor, w = d?.timestampWrites; if (w) d.timestampWrites = { querySet: w.querySet, endOfPassWriteIndex: w.endOfPassWriteIndex };
    copies++; return copy.call(this, texture, context, ...more);
  };
  const pool = t => B.timestampQueryPool[t], read = async (t, from) => {
    const p = pool(t), n = p?.currentQueryIndex ?? 0; if (n <= from) return [];
    const e = dev.createCommandEncoder(); e.resolveQuerySet(p.querySet, 0, n, p.resolveBuffer, 0); e.copyBufferToBuffer(p.resolveBuffer, 0, p.resultBuffer, 0, n * 8); dev.queue.submit([e.finish()]); p.currentQueryIndex = 0; p.queryOffsets.clear();
    await p.resultBuffer.mapAsync(GPUMapMode.READ, 0, n * 8); const x = new BigUint64Array(p.resultBuffer.getMappedRange(0, n * 8)), list = []; for (let i = from; i < n; i += 2) list.push([x[i], x[i + 1]]); p.resultBuffer.unmap(); return list;
  };
  const busy = list => { let sum = 0n, end = 0n; for (const [a, b] of [...list].sort((x, y) => (x[0] < y[0] ? -1 : 1))) if (b > end) { sum += b - (a > end ? a : end); end = b; } return Number(sum) / 1e6; };
  const burst = async (n = 8, before = 4) => {
    const under = [], from = {}; let t0 = 0, draws = 0; for (const t of types) if (pool(t)) { pool(t).currentQueryIndex = 0; pool(t).queryOffsets.clear(); }
    for (let i = -before; i < n; i++) {
      if (i === 0) { while (under.length) await under.shift(); for (const t of types) from[t] = pool(t)?.currentQueryIndex ?? 0; copies = 0; t0 = performance.now(); }
      R._nodes.nodeFrame.update(); R.info.reset(); await app.frame(performance.now(), 1 / 60); draws = R.info.render.drawCalls; under.push(dev.queue.onSubmittedWorkDone()); if (under.length > 2) await under.shift();
    }
    while (under.length) await under.shift(); const wall = (performance.now() - t0) / n, r = await read('render', from.render), c = await read('compute', from.compute);
    return { all: busy([...r, ...c]) / n, draw: busy(r) / n, compute: busy(c) / n, wall, draws, copies: copies / n };
  };
  const turns = async (kinds, rounds = 10, n = 8) => {
    const names = Object.keys(kinds), took = Object.fromEntries(names.map(k => [k, []])), at = (a, q) => [...a].sort((x, y) => x - y)[Math.floor(q * (a.length - 1))];
    for (const k of names) { kinds[k](); await burst(1, 2); }
    for (let r = 0; r < rounds; r++) for (const k of names) { kinds[k](); took[k].push(await burst(n)); }
    kinds[names[0]](); return Object.fromEntries(names.map(k => { const low = x => at(took[k].map(t => t[x]), 0.25); return [k, { all: low('all'), middle: at(took[k].map(t => t.all), 0.5), draw: low('draw'), compute: low('compute'), wall: low('wall'), draws: took[k][0].draws, copies: took[k][0].copies }]; }));
  };
  window.__timer = { burst, turns };
}
