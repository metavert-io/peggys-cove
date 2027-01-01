// One headless browser with the graphics card, for the tools: open(url path and query, or a whole address, { width, height, dpr }) -> { page (Playwright's), close() }, once the page says it is ready.
//   engine: 'chromium' or 'webkit' (Safari's); touch: as on a phone or a tablet, by finger; before(page): what is to be done to the page before it loads
// BASE: another server than the development one; the browser's temporary files go to local/tmp. WEBKIT: a WebKit of Playwright's in another place than this version of it expects (its pw_run.sh)
// MBIT: a line of so many megabits a second with 40 ms on the way, as a visitor far away has it (Chrome's engine only)
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
export const BASE = process.env.BASE ?? 'http://127.0.0.1:4905/';
export async function open(path, { width = 1600, height = 900, dpr = 1, quiet = false, touch = false, args = [], engine = 'chromium', before = null } = {}) {
  const tmp = fileURLToPath(new URL('../local/tmp/', import.meta.url)); mkdirSync(tmp, { recursive: true }); process.env.TMPDIR = tmp;
  const kits = await import('playwright'), b = await kits[engine].launch({ headless: true, ...(engine === 'webkit' ? { executablePath: process.env.WEBKIT } : { args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', ...args] }) });
  try {
    const page = await b.newPage({ viewport: { width, height }, deviceScaleFactor: dpr, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
    // (each complaint once: a broken shader says the same thing in every picture)
    const said = new Set();
    page.on('console', m => { const t = m.text().slice(0, 700), k = t.replace(/\d+/g, '#').slice(0, 160); if (!quiet && (m.type() === 'error' || m.type() === 'warning') && !said.has(k)) { said.add(k); console.log(`[${m.type()}]`, t); } });
    page.on('pageerror', e => console.log('[page error]', String(e).slice(0, 900)));
    await before?.(page);
    if (process.env.MBIT && engine === 'chromium') await (await page.context().newCDPSession(page)).send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: +process.env.MBIT * 125000, uploadThroughput: +process.env.MBIT * 125000 });
    await page.goto(/^https?:/.test(path) ? path : BASE + path);
    await page.waitForFunction(() => window.__page && (window.__page.ready || window.__page.error), null, { timeout: +(process.env.READY ?? 50000) });
    const error = await page.evaluate(() => window.__page.error); if (error) throw new Error(`the page: ${error}`);
    return { page, version: b.version(), close: () => b.close() };
  } catch (e) { await b.close(); throw e; }
}
