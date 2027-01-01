// What the rocks look like from the moment the page is alive until everything is there: BASE=<serve address> MBIT=<megabits a second> [EVERY=<s>] node tools/come.mjs <out folder>
//   On a line slowed by the browser itself, the memory empty; again and again the view is turned to the opening view, left, behind and right, each time a picture <seconds since alive>-<view>.jpg; every picture of the page that took more
//   than 34 ms; and when each file was there. come.json holds it all; tools/come.py lays the pictures out and measures how much of the pattern each one holds.
//   OFF=1: instead one walks off to the lighthouse at once, a picture every EVERY s on the way (<seconds>-w.jpg), and when everything is there one is taken from each of the same places again (<seconds>-f.jpg)
//   SIZE=<width>x<height>: the window (1280x720)   STILL=1: no pictures, only the page's own pace
import { writeFileSync, mkdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const tmp = fileURLToPath(new URL('../local/tmp/', import.meta.url)); mkdirSync(tmp, { recursive: true }); process.env.TMPDIR = tmp; const { chromium } = await import('playwright');
const out = process.argv[2], [width, height] = (process.env.SIZE ?? '1280x720').split('x').map(Number); mkdirSync(out, { recursive: true }); const MBIT = +(process.env.MBIT ?? 50), EVERY = +(process.env.EVERY ?? 1) * 1000, LONG = +(process.env.LONG ?? 150) * 1000, VIEWS = (process.env.VIEWS ?? '283.6,-8 193,-14 103,-10 15,-12').split(' ').map(s => s.split(',').map(Number));
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] }), page = await b.newPage({ viewport: { width, height } }), c = await page.context().newCDPSession(page);
page.on('pageerror', e => console.log('[page error]', String(e).slice(0, 300)));
await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true }); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 80, downloadThroughput: MBIT * 125000, uploadThroughput: MBIT * 125000 });
await page.addInitScript(() => { let last = 0; const slow = window.__slow = []; const f = t => { const P = window.__page; if (P?.ready) { P.aliveAt ??= t; if (last && t - last > 34) slow.push([+t.toFixed(0), +(t - last).toFixed(0)]); last = t; } requestAnimationFrame(f); }; requestAnimationFrame(f); });
await page.goto(process.env.BASE, { waitUntil: 'commit' }); await page.waitForFunction(() => window.__page?.aliveAt || window.__page?.error, null, { timeout: 60000 });
const off = process.env.OFF === '1', still = off || process.env.STILL === '1';
const now = () => page.evaluate(() => [performance.now() - window.__page.aliveAt, !!window.__page.whole]); let end = false, next = 0; const shots = [];
if (off) {
  const pose = () => page.evaluate(() => { const { camera: c } = window.__page.ctx.app, e = c.matrixWorld.elements, v = window.__page.ctx.viewer; return { at: (performance.now() - window.__page.aliveAt) / 1000, eye: v.eye(), to: [-e[8], -e[9], -e[10]], led: !!v.leading() }; });
  const take = f => page.screenshot({ path: `${out}/${f}`, type: 'jpeg', quality: 88 }); await page.click('#lead');
  for (;;) { await page.waitForTimeout(EVERY); const p = await pose(), f = p.at.toFixed(1).padStart(5, '0'); await take(`${f}-w.jpg`); shots.push([+p.at.toFixed(2), 'w', `${f}-w.jpg`, p]); if (!p.led || (await now())[1]) break; }
  await page.waitForFunction(() => window.__page.whole, null, { timeout: LONG }); await page.keyboard.press('KeyS'); await page.waitForTimeout(1500);
  for (const [, , f, p] of [...shots]) { await page.evaluate(p => new Promise(ok => { const { viewer: v } = window.__page.ctx; v.walker.set(p.eye, p.eye.map((x, i) => x + p.to[i] * 10)); let n = 0; const g = () => (++n > 3 ? ok() : requestAnimationFrame(g)); g(); }), p); await take(f.replace('-w', '-f')); }
}
while (true) {
  const [t, whole] = await now(); if (t > LONG) break; if (whole) end = true;
  if (!still) for (const [i, [bearing, pitch]] of VIEWS.entries()) {
    const at = await page.evaluate(([b, q]) => new Promise(ok => { const { viewer: v } = window.__page.ctx, p = v.eye(), r = Math.PI / 180; v.walker.set(p, [p[0] + Math.sin(b * r) * Math.cos(q * r) * 10, p[1] + Math.sin(q * r) * 10, p[2] - Math.cos(b * r) * Math.cos(q * r) * 10]); requestAnimationFrame(() => requestAnimationFrame(() => ok((performance.now() - window.__page.aliveAt) / 1000))); }), [bearing, pitch]);
    const f = `${at.toFixed(1).padStart(5, '0')}-${i}.jpg`; await page.screenshot({ path: `${out}/${f}`, type: 'jpeg', quality: 88 }); shots.push([+at.toFixed(2), i, f]);
  }
  if (end) break; next += EVERY; const [t2] = await now(); if (t2 < next) await page.waitForTimeout(next - t2); else next = t2;
}
const r = await page.evaluate(() => ({ alive: window.__page.aliveAt, slow: window.__slow, marks: window.__page.marks, pictures: window.__page.pictures, put: window.__page.put, error: window.__page.error })); await b.close();
writeFileSync(`${out}/come.json`, JSON.stringify({ MBIT, shots, ...r }, null, 1)); const s = t => ((t - r.alive) / 1000).toFixed(1);
console.log(`${MBIT} Mbit/s: alive after ${(r.alive / 1000).toFixed(1)} s, whole ${end ? '' : 'NOT '}seen; ${shots.length} pictures`); console.log('there, s after alive:', (r.put ?? r.pictures.map(p => [p[0], p[2]])).filter(p => p[1] > r.alive).map(p => `${p[0].replace('.ktx2', '')} ${s(p[1])}`).join(', '));
console.log('pictures of the page over 34 ms (s after alive: ms):', r.slow.map(x => `${s(x[0])}: ${x[1]}`).join('  ')); process.exit(r.error ? 1 : 0);
