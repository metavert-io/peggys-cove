// node tools/starts.mjs [webkit|chromium ...] (default both): the page starts in Chrome's and in Safari's engine. For each: the first picture is drawn, no error of a shader or of the card, and how much room
//   the largest shader programs take for their module-wide variables. WebGPU allows 8,192 bytes in one program; Chrome lets more pass, Safari does not.
//   QUERY: what to open (the opening view by itself); OUT: a folder for a picture from each. Exit code 1 when one doesn't start.
import { mkdirSync } from 'node:fs';
import { open } from './browser.mjs';
import { LIMIT, listen, largest } from './programs.mjs';
const engines = process.argv.slice(2), out = process.env.OUT; let failed = 0; if (out) mkdirSync(out, { recursive: true });
for (const engine of engines.length ? engines : ['chromium', 'webkit']) {
  const at = Date.now(); let b = null, page = null; const heard = [];
  try {
    b = await open(`?shot&scale=1&${process.env.QUERY ?? ''}`, { width: 1600, height: 900, engine, quiet: true, before: async p => { page = p; p.on('console', m => { if (m.type() === 'error') heard.push(m.text().slice(0, 400)); }); p.on('pageerror', e => heard.push(String(e).slice(0, 400))); await p.addInitScript(listen); await p.addInitScript(() => performance.setResourceTimingBufferSize(3000)); } });
    await b.page.waitForTimeout(1500); if (out) await b.page.locator('canvas').first().screenshot({ path: `${out}/starts-${engine}.png` });
    const r = await b.page.evaluate(() => ({ programs: window.__programs, said: window.__said, steps: window.__page.steps, got: performance.getEntriesByType('resource').filter(e => e.name.includes('/data/')).map(e => [e.responseEnd, e.encodedBodySize]) })), sizes = largest(r.programs), over = sizes.filter(s => s.bytes > LIMIT), wrong = [...new Set([...r.said, ...heard])];
    const ok = !wrong.length && !over.length; if (!ok) failed++;
    console.log(`${ok ? 'ok   ' : 'FAIL '} ${engine} ${b.version ?? ''}: whole after ${((Date.now() - at) / 1000 - 1.5).toFixed(1)} s, the browser's own start included; ${sizes.length} programs, module-wide variables at most ${sizes.slice(0, 5).map(s => `${s.bytes} (${s.label || 'no name'})`).join(', ')} of ${LIMIT} bytes`);
    const by = x => (r.steps.find(([k]) => k >= x)?.[1] ?? NaN) / 1000, f = (a, b) => (by(b) - by(a)).toFixed(1); console.log(`       from opening the page: the renderer ${by(0.1).toFixed(1)} s, land and rock ${f(0.1, 0.4)}, sky, far shore and sea ${f(0.4, 0.7)}, the programs and the first picture ${f(0.7, 0.95)}; so the first picture after ${by(0.95).toFixed(1)} s, and all the rest (full pictures, lighthouse) after ${by(1).toFixed(1)}`);
    const mb = until => (r.got.reduce((a, [end, n]) => a + (end / 1000 <= until ? n : 0), 0) / 1e6).toFixed(1); console.log(`       data fetched before the first picture ${mb(by(0.95))} MB, with all the rest ${mb(Infinity)}`);
    for (const w of wrong.slice(0, 12)) console.log('      ', w);
  } catch (e) { failed++; console.log(`FAIL  ${engine}: ${String(e.message).slice(0, 600)}`); for (const w of [...new Set(heard)].slice(0, 12)) console.log('      ', w); } finally { await b?.close(); }
}
process.exit(failed ? 1 : 0);
