// node tools/still.mjs <out folder> <spec.json | json text>: pictures of the page, several from one browser.
//   spec: [{ name, query: 'review=3150' or 'eye=..&at=..&fov=..', w, h, dpr, modes: ['page', 'photo', 'diff'], wait: ms, run: 'js run in the page first', then: [{ name, run, modes, wait, w, h }] }]
//   then: more pictures from the same page, each after its own js (settings tried one after another), in a window of another size if it asks for one
//   a review view writes <name>-<mode>.png for each mode, others <name>.png. Pictures with a photograph in them stay in local/ or outside the repository.
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { open } from './browser.mjs';
import { listen, largest } from './programs.mjs';
const [out, arg] = process.argv.slice(2), spec = JSON.parse(existsSync(arg) ? readFileSync(arg, 'utf8') : arg); mkdirSync(out, { recursive: true });
for (const s of spec) {
  const at = Date.now(), { page, close } = await open(`?shot&scale=${s.scale ?? 1}&${s.query ?? ''}`, { width: s.w ?? 1600, height: s.h ?? 1200, dpr: s.dpr ?? 1, before: p => p.addInitScript(listen) });
  try {
    const c = page.locator('canvas').first();
    for (const v of [s, ...(s.then ?? [])]) {
      if (v !== s && v.w) { await page.setViewportSize({ width: v.w, height: v.h }); await page.waitForTimeout(200); }
      if (v.run) await page.evaluate(v.run); await page.waitForTimeout(v.wait ?? 600);
      for (const m of v.modes ?? [null]) { if (m) { await page.evaluate(m => window.__page.review.mode(m), m); await page.waitForTimeout(250); } await c.screenshot({ path: `${out}/${v.name}${m ? '-' + m : ''}.png` }); }
    }
    const big = largest(await page.evaluate(() => window.__programs))[0], said = await page.evaluate(() => [...new Set(window.__said)]); for (const e of said.slice(0, 2)) console.log('  ', e.slice(0, 400));
    console.log(s.name, `${((Date.now() - at) / 1000).toFixed(1)} s, module-wide variables at most ${big?.bytes} bytes (${big?.label})`);
  } finally { await close(); }
}
