// node tools/sight.mjs parts | first [chromium|webkit ...]: is all that shows in the opening view there at the first live picture? (BASE: which page)
//   parts   which pieces show in it at all: each left out by itself, the sea standing still, at 1600 x 900, 2160 x 900 and 390 x 844; how many points change by more than 5, and where. SIGHT in main.js is chosen after this
//   first   the page as a visitor opens it, the files of the first sight held back by .5 s and by 5 s: the still has to stay until all of it is in the scene. And it must not wait for ever: files that never come (?patience=3) and files that are not there. OUT: a folder for a picture of each, 1 s after ready
import { mkdirSync, writeFileSync } from 'node:fs'; import { open } from './browser.mjs';
const [what = 'first', ...engines] = process.argv.slice(2), out = process.env.OUT; if (out) mkdirSync(out, { recursive: true }); let failed = 0;
if (what === 'parts') for (const [width, height] of [[1600, 900], [2160, 900], [390, 844]]) {
  const { page, close } = await open('?shot&scale=1', { width, height, quiet: true });
  console.log(width, 'x', height, '\n ' + await page.evaluate(async () => {
    const { app, ctx } = window.__page, R = app.renderer, D = R.domElement, s = new OffscreenCanvas(D.width, D.height), g = s.getContext('2d', { willReadFrequently: true }); app.fixed = true; R.setAnimationLoop(null); ctx.stop = 0;
    // (a picture of the card's lasts only until the next pause: it is read at once)
    const pic = async () => { for (let i = 0; i < 2; i++) { R._nodes.nodeFrame.update(); await app.frame(performance.now(), 0); if (!i) await new Promise(q => setTimeout(q, 40)); } g.drawImage(D, 0, 0); const r = g.getImageData(0, 0, D.width, D.height).data; if (!r[4000]) throw new Error('an empty picture'); return r; };
    const P = Object.fromEntries(Object.entries(ctx.parts).filter(([k]) => !['land', 'rock', 'sky', 'far', 'sea', 'bank'].includes(k))); for (const b of ctx.banks) P[b.group.name] = [b.group];
    const diff = (a, b) => { let n = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 5) { n++; const x = i / 4 % D.width, y = Math.floor(i / 4 / D.width); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return n ? `${n} points, x ${x0} to ${x1}, y ${y0} to ${y1}` : '0'; };
    await pic(); const base = await pic(), said = ['nothing left out: ' + diff(base, await pic())]; for (const [k, v] of Object.entries(P)) { const was = v.map(o => o.visible); v.forEach(o => { o.visible = false; }); said.push(`${k}: ${diff(base, await pic())}`); v.forEach((o, i) => { o.visible = was[i]; }); } return said.join('\n  '); })); await close();
} else for (const engine of engines.length ? engines : ['chromium', 'webkit']) for (const [name, hold, o, query = ''] of [['plain', null, {}], ['again', null, {}], ['late .5 s', 500, {}], ['late 5 s', 5000, {}], ['wide', 3000, { width: 2160 }], ['telephone', 3000, { width: 390, height: 844, dpr: 2, touch: true }], ['never', Infinity, {}, '?patience=3'], ['not there', -1, {}]]) {
  let b = null; try {
    b = await open(query, { width: 1600, height: 900, engine, quiet: true, ...o, before: async p => { if (hold !== null) await p.route(/\/data\/(slab\/slab|b5\/b5|b2\/b2|rim\/rim|beyond\/beyond)\.bin/, async r => { if (hold < 0) return r.fulfill({ status: 404, body: '' }); if (hold === Infinity) return; await new Promise(q => setTimeout(q, hold)); await r.continue(); }); } });
    // (open() comes back when the page is ready: what stands there then?)
    const a = await b.page.evaluate(() => { const { ctx, sight, steps, error } = window.__page, has = [...ctx.banks.map(b => b.group.name), ...['rim', 'beyond'].filter(k => ctx[k])]; return { after: steps.at(-1)[1] / 1000, sight, missing: sight.filter(k => !has.includes(k)), error }; }), whole = hold === null || (hold >= 0 && hold < Infinity), ok = !a.error && (!whole || !a.missing.length) && a.after < 60; if (!ok) failed++;
    console.log(`${ok ? 'ok   ' : 'FAIL '} ${engine}, ${name}: live after ${a.after.toFixed(1)} s, first sight ${a.sight.join(' ')}${a.missing.length ? ', without ' + a.missing.join(' ') : ', all there'}${a.error ? ', ' + a.error : ''}`);
    if (out) { await b.page.waitForTimeout(1000); writeFileSync(`${out}/${engine}-${name.replace(/[ .]+/g, '-')}.jpg`, await b.page.screenshot({ type: 'jpeg', quality: 85 })); }
  } catch (e) { failed++; console.log(`FAIL  ${engine}, ${name}: ${String(e.message ?? e).slice(0, 300)}`); } finally { await b?.close(); }
}
process.exit(failed ? 1 : 0);
