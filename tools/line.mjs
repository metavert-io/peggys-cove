// What a visitor on a slower line waits for: BASE=<tools/serve.mjs's address> MBIT=<megabits a second> [DELAY=<ms there and back, 80>] node tools/line.mjs [out.json]
//   The opening page, nothing in the browser's memory, on a line slowed by Chrome itself: seconds and bytes as sent (compressed, heads included) until the still shows, until the page is alive (it moves and can be turned),
//   until the full detail is there; then the files by size, each with when it was asked for and when it was there. LONG: how many seconds to wait at most (170).
import { writeFileSync, mkdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const tmp = fileURLToPath(new URL('../local/tmp/', import.meta.url)); mkdirSync(tmp, { recursive: true }); process.env.TMPDIR = tmp; const { chromium } = await import('playwright');
const MBIT = +(process.env.MBIT ?? 50), DELAY = +(process.env.DELAY ?? 80), LONG = +(process.env.LONG ?? 170) * 1000, b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 1600, height: 900 } }), c = await page.context().newCDPSession(page), files = new Map(), flow = []; let zero = 0;
page.on('pageerror', e => console.log('[page error]', String(e).slice(0, 300)));
await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true }); await c.send('Network.emulateNetworkConditions', { offline: false, latency: DELAY, downloadThroughput: MBIT * 125000, uploadThroughput: MBIT * 125000 });
c.on('Network.requestWillBeSent', e => { zero ||= e.timestamp; files.set(e.requestId, { url: e.request.url.replace(/^https?:\/\/[^/]*\//, '').split('?')[0] || 'index.html', asked: e.timestamp - zero, bytes: 0, first: null }); });
c.on('Network.responseReceived', e => { const f = files.get(e.requestId); if (f) f.first = e.timestamp - zero; });
c.on('Network.dataReceived', e => { flow.push([e.timestamp - zero, e.encodedDataLength]); });
c.on('Network.loadingFinished', e => { const f = files.get(e.requestId); if (f) { f.there = e.timestamp - zero; f.bytes = e.encodedDataLength; } });
await page.addInitScript(() => { const at = window.__at = {}, look = () => { const i = document.getElementById('first'); if (!at.still && document.body?.classList.contains('still') && i?.complete) at.still = performance.now(); if (!at.alive && window.__page?.ready) at.alive = performance.now(); if (!at.whole && window.__page?.whole) at.whole = performance.now(); if (!at.whole) requestAnimationFrame(look); }; look(); });
await page.goto(process.env.BASE ?? 'http://127.0.0.1:4906/', { waitUntil: 'commit' }); let late = ''; await page.waitForFunction(() => window.__at?.whole || window.__page?.error, null, { timeout: LONG }).catch(() => { late = ` (not whole after ${LONG / 1000} s)`; });
const at = await page.evaluate(() => ({ ...window.__at, error: window.__page?.error, steps: window.__page?.steps, marks: window.__page?.marks })); await b.close(); const list = [...files.values()], until = s => list.reduce((a, f) => a + ((f.there ?? 1e9) <= s ? f.bytes : 0), 0) / 1e6;
if (at.error) console.log('the page says:', at.error); console.log(`${MBIT} Mbit/s, ${DELAY} ms${late}`);
for (const [k, t] of at.marks ?? []) at[k] ??= t;
for (const [k, say] of [['still', 'the still shows'], ['alive', 'alive'], ['buildings', 'every building'], ['rock whole', 'the photographed rock in full'], ['whole', 'the full detail']]) if (at[k]) console.log(`  ${say.padEnd(30)} after ${(at[k] / 1000).toFixed(1).padStart(6)} s, ${until(at[k] / 1000).toFixed(2).padStart(6)} MB in whole files`);
console.log(`  steps ${at.steps?.map(([a, t]) => `${a.toFixed(2)}: ${(t / 1000).toFixed(1)}`).filter((x, i, l) => i % 3 === 0 || i > l.length - 3).join('  ')}`); console.log(`  ${list.length} files, ${until(1e8).toFixed(2)} MB`);
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ MBIT, DELAY, at, files: list }, null, 1)); process.exit(at.error || late ? 1 : 0);
