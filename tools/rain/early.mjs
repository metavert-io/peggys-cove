// Rain before its programs are there: node tools/rain/early.mjs <times> [picture]     each time in a new browser: the page, and weather.force(1) as soon as it runs. Is the ground wet, or black? exit code 1 when a picture ended with an error or could not be copied
//   LINK=1: the page opened with ?rain=1 instead, as a reload in the rain does it (it waits for the programs before its first picture)
//   HOLD=<ms>: the card takes so much longer for every program that reckons (6000: the rings of the rain are asked for long before they are there; so the rock went black on 31 December 2026). BASE: see tools/browser.mjs. picture: <picture>-<n>.png
import { open } from '../browser.mjs';
const [times = '3', picture] = process.argv.slice(2), hold = +(process.env.HOLD ?? 0), link = !!process.env.LINK; let bad = 0;
for (let i = 1; i <= +times; i++) {
  const heard = {}, hear = t => { const k = t.replace(/\d+/g, '#').slice(0, 160); heard[k] = (heard[k] ?? 0) + 1; }; let b = null;
  try {
    b = await open(`?scale=1${link ? '&rain=1' : ''}&eye=27.2,5.297,-31.6&at=21.5761,3.5949,-23.5083&fov=60`, { width: 1440, height: 900, quiet: true, before: async p => {
      p.on('console', m => { if (m.type() === 'error') hear(m.text()); }); p.on('pageerror', e => hear(String(e)));
      if (hold) await p.addInitScript(ms => { const build = GPUDevice.prototype.createComputePipelineAsync; GPUDevice.prototype.createComputePipelineAsync = async function (...a) { const p = await build.apply(this, a); await new Promise(ok => setTimeout(ok, ms)); return p; }; }, hold);
    } });
    if (!link) await b.page.evaluate(() => window.__page.ctx.weather.force(1)); await b.page.waitForFunction(() => window.__page.ctx.weather.warm && window.__page.ctx.soaked?.mesh.visible, null, { timeout: 40000, polling: 100 }); await b.page.waitForTimeout(2500); if (picture) await b.page.screenshot({ path: `${picture}-${i}.png` });
  } catch (e) { hear(String(e.message)); } finally { await b?.close(); }
  const said = Object.entries(heard); if (said.length) bad++; console.log(said.length ? 'FAIL ' : 'ok   ', `${link ? 'opened in the rain' : 'rain at once'}, ${i}`, said.length ? said.map(([t, n]) => `\n       ${n} x ${t}`).join('') : '(no picture broken, every copy made)');
}
process.exit(bad ? 1 : 0);
