// node tools/first.mjs <out.webp> [quality, 0.8]: the opening view as the page draws it at its first live picture, 2560 x 1374, 62 degrees high (enough for every window up to 2.4 times as wide as high).
//   Beside it goes opening.json: what it was drawn from (tools/stale.mjs) and the instant of its waves, at which the page begins too.
//   The page shows it (data/first/opening.webp) from the first moment until its own picture is there: the same place, the same light, the same waves. To be made again whenever the rock or the light changes.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { open } from './browser.mjs';
import { drawnFrom, begins } from './stale.mjs';
const root = fileURLToPath(new URL('..', import.meta.url)), time = begins(root); if (!(time >= 0)) throw new Error('at which instant do the waves begin? (place/sea.js, let t = ...)');
const [out, quality = '0.8'] = process.argv.slice(2), { page, close } = await open('?shot&first&scale=1', { width: 2560, height: 1374 });
try {
  await page.evaluate(t => { window.__page.ctx.stop = t; }, time); await page.waitForTimeout(700);
  const png = (await page.locator('canvas').first().screenshot()).toString('base64');
  const webp = await page.evaluate(async ([png, q]) => {
    const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob()), c = new OffscreenCanvas(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0);
    const a = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: q })).arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s);
  }, [png, +quality]);
  mkdirSync(dirname(out), { recursive: true }); const b = Buffer.from(webp, 'base64'); writeFileSync(out, b); writeFileSync(out.replace(/\.webp$/, '.json'), JSON.stringify({ time, bytes: b.length, ...drawnFrom(root) }, null, 1)); console.log(out, `${(b.length / 1e3).toFixed(0)} KB`);
  if (process.argv[4]) writeFileSync(process.argv[4], Buffer.from(png, 'base64'));
} finally { await close(); }
