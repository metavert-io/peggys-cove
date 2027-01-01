// node tools/opening.mjs <out folder>: does the page begin where its still stands? For four shapes of window the still as the page lays it out and the live picture of the same instant, as <shape>-still.png and <shape>-live.png
//   (tools to compare them: any; they should lie on each other to a point), and a drag made before the page is alive: how far the view then turned, let go in time or still held.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { open } from './browser.mjs';
import { begins } from './stale.mjs';
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const { page, close } = await open('?shot&scale=1', { width: 1600, height: 900, before: p => { p.on('response', r => { if (r.status() >= 400) console.log(r.status(), r.url()); }); } });
try {
  await page.evaluate(from => {
    const { ctx } = window.__page, w = ctx.viewer.walker; ctx.stop = from; ctx.viewer.start(); const p = { ...w.position }, a = [w.yaw, w.pitch]; w.set(p, [p.x - Math.sin(a[0]) * Math.cos(a[1]) * 10, p.y + Math.sin(a[1]) * 10, p.z - Math.cos(a[0]) * Math.cos(a[1]) * 10]);
    const i = document.createElement('img'); i.id = 'first'; i.src = './data/first/opening.webp'; i.style.cssText = 'transition:none;opacity:0;z-index:9'; document.getElementById('first')?.remove(); window.__still = i; document.body.append(i); return i.decode();
  }, begins(fileURLToPath(new URL('..', import.meta.url))));
  for (const [name, width, height] of [['16x9', 1600, 900], ['4x3', 1200, 900], ['21x9', 2100, 900], ['phone', 430, 932]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${name}-live.png` });
    await page.evaluate(() => { const i = window.__still; if (!i.isConnected) document.body.append(i); i.style.opacity = 1; }); await page.waitForTimeout(80); await page.screenshot({ path: `${out}/${name}-still.png` }); await page.evaluate(() => { window.__still.style.opacity = 0; });
  }
} finally { await close(); }
for (const [name, held] of [['let go in time', false], ['still held', true]]) {
  let done; const b = await open('?scale=1', { width: 1280, height: 720, before: p => { p.once('framenavigated', () => { done = (async () => { await p.waitForFunction(() => window.__held); await p.mouse.move(640, 400); await p.mouse.down(); await p.mouse.move(540, 390, { steps: 4 }); if (!held) await p.mouse.up(); return p.evaluate(() => !!window.__page?.ready); })(); }); } });
  try {
    const late = await done; await b.page.waitForTimeout(1500); const turned = () => b.page.evaluate(() => { const w = window.__page.ctx.viewer.walker, d = 180 / Math.PI; return [(-w.yaw * d + 720) % 360, w.pitch * d].map(x => +x.toFixed(2)); }), one = await turned(); let two = null; if (held) { await b.page.mouse.move(440, 390, { steps: 4 }); await b.page.waitForTimeout(900); two = await turned(); await b.page.mouse.up(); }
    console.log(`a drag of 100 points before the page is alive${late ? ' (IT WAS ALIVE ALREADY)' : ''}, ${name}: bearing ${one[0]}, pitch ${one[1]}${two ? `; 100 more afterwards: ${two[0]}, ${two[1]}` : ''}`);
  } finally { await b.close(); }
}
