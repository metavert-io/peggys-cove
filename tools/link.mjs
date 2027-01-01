// node tools/link.mjs [chromium|webkit ...]: our own sticker on the lighthouse's wall (place/sticker.js) and the link over it (shell/link.js), in the page as a visitor has it. OUT: a folder for the pictures; BASE: which page
//   link      a press on it follows the right address (caught here, nothing is opened), a drag of 40 points that begins on it turns the view and follows nothing, a press 5 cm beside it walks; by finger too; not there behind the tower, nor from 8 m, nor when one looks away
//   pictures  from 1 m at 1600 x 900, from .7 m on a telephone, and from where the way to the lighthouse ends: for tools/link.py, which reads the code in them
import { mkdirSync, writeFileSync } from 'node:fs'; import { open } from './browser.mjs';
const engines = process.argv.slice(2), out = process.env.OUT ?? 'local/link'; mkdirSync(out, { recursive: true }); let failed = 0;
const say = (ok, t) => { if (!ok) failed++; console.log(ok ? 'ok   ' : 'FAIL ', t); };
for (const engine of engines.length ? engines : ['chromium', 'webkit']) for (const [name, o, metres] of [['wide', { width: 1600, height: 900 }, 1], ['telephone', { width: 390, height: 844, dpr: 3, touch: true }, 0.7]]) {
  let b = null; try {
    b = await open('', { engine, quiet: true, ...o }); const { page } = b, tag = `${engine}, ${name}:`;
    await page.evaluate(() => { window.__clicks = []; addEventListener('click', e => { const a = e.target.closest?.('a'); if (a) { window.__clicks.push([a.href, e.defaultPrevented]); e.preventDefault(); } }); });
    // stand so many metres before it, looking at it (off: metres beside it along the wall)
    const stand = (m, wait = true) => page.evaluate(async ([m, wait]) => {
      const { ctx, page: _ } = window.__page, { walker } = ctx.viewer, sleep = t => new Promise(q => setTimeout(q, t)), M = await fetch('data/sticker/sticker.json').then(r => r.json()), at = M.at, n = M.normal; ctx.viewer.stop();
      walker.set([at[0] + n[0] * m, at[1] + n[1] * m, at[2] + n[2] * m], at); for (let i = 0; i < 400 && !(ctx.sticker?.meta() && (!wait || (ctx.close?.state() === (ctx.lean > 1 ? 'middle' : 'fine') && !ctx.close.busy()))); i++) { walker.set([at[0] + n[0] * m, at[1] + n[1] * m, at[2] + n[2] * m], at); await sleep(100); }
      walker.set([at[0] + n[0] * m, at[1] + n[1] * m, at[2] + n[2] * m], at); await sleep(1800); const a = document.getElementById('link'), r = a.getBoundingClientRect(); return { there: !a.hidden, box: [r.x, r.y, r.width, r.height], href: a.href, title: a.title, eye: ctx.viewer.eye(), yaw: walker.yaw, close: ctx.close?.state() };
    }, [m, wait]);
    const now = () => page.evaluate(() => ({ yaw: window.__page.ctx.viewer.walker.yaw, eye: window.__page.ctx.viewer.eye(), clicks: window.__clicks.splice(0), there: !document.getElementById('link').hidden }));
    const s = await stand(metres); say(s.there && s.href === 'https://github.com/metavert-io/daedala' && s.title === 'Daedala on GitHub', `${tag} the link is there from ${metres} m (${s.box.map(x => Math.round(x)).join(' ')}; walls ${s.close})`);
    writeFileSync(`${out}/${engine}-${name}.png`, await page.screenshot()); const [x, y, w, h] = s.box, cx = x + w / 2, cy = y + h / 2, tap = (x, y) => (o.touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    await tap(cx, cy); await page.waitForTimeout(700); let r = await now(); say(r.clicks.length === 1 && r.clicks[0][0] === s.href && !r.clicks[0][1] && Math.hypot(r.eye[0] - s.eye[0], r.eye[2] - s.eye[2]) < 0.02, `${tag} a press on it follows the address, ${r.clicks.length} time, and nobody walks`);
    if (!o.touch) {
      await page.mouse.move(cx, cy); await page.mouse.down(); for (let i = 1; i <= 8; i++) { await page.mouse.move(cx + 5 * i, cy); await page.waitForTimeout(25); } await page.mouse.up(); await page.waitForTimeout(700); r = await now(); const turned = Math.abs(r.yaw - s.yaw) * 180 / Math.PI;
      say(turned > 1 && !r.clicks.some(c => !c[1]) && Math.hypot(r.eye[0] - s.eye[0], r.eye[2] - s.eye[2]) < 0.02, `${tag} a drag of 40 points turns the view by ${turned.toFixed(1)} degrees and follows nothing (${r.clicks.length} clicks)`);
      await page.keyboard.press('Tab'); await page.evaluate(() => document.getElementById('link').focus()); await page.keyboard.press('Enter'); r = await now(); say(r.clicks.length === 1, `${tag} the keyboard reaches it`);
    }
    const t = await stand(2.2); await tap(t.box[0] + t.box[2] * (1 + 0.05 / 0.145), t.box[1] + t.box[3] / 2); await page.waitForTimeout(2200); r = await now(); const went = Math.hypot(r.eye[0] - t.eye[0], r.eye[2] - t.eye[2]); say(t.there && !r.clicks.length && went > 0.1, `${tag} a press 5 cm beside it walks (${went.toFixed(2)} m) and follows nothing`);
    const f = await stand(8, false); say(!f.there, `${tag} not there from 8 m`);
    const away = await page.evaluate(async () => { const { ctx } = window.__page, { walker } = ctx.viewer, out = []; for (const [p, q] of [[[-1.5, 12.5, 8.5], [3.7, 12.5, 3.7]], [[0.2, 12.5, 1.2], [3.7, 12.5, 3.7]], [[5.2, 12.5, 3.2], [9, 12.5, 1]]]) { walker.set(p, q); await new Promise(k => setTimeout(k, 700)); out.push(!document.getElementById('link').hidden); } return out; }); say(!away.some(Boolean), `${tag} not there behind the tower, at its side, nor when one looks away (${away.join(' ')})`);
    if (!o.touch) {   // (where the led way ends: from 3 m before its end, for the way takes a minute)
      await page.evaluate(() => { const { ctx } = window.__page; ctx.viewer.walker.set([8.6, ctx.viewer.eyesAt(8.6, 3.8), 3.8], [5, 12, 3.6]); ctx.viewer.lead('lighthouse'); }); await page.waitForFunction(() => !window.__page.ctx.viewer.leading(), null, { timeout: 25000 }); await page.waitForTimeout(5000);
      const e = await now(); writeFileSync(`${out}/${engine}-end.png`, await page.screenshot());
      await page.evaluate(() => { const { viewer } = window.__page.ctx, p = viewer.eye(), a = 236 * Math.PI / 180; viewer.walker.set(p, [p[0] + Math.sin(a), p[1] + 0.02, p[2] - Math.cos(a)]); }); await page.waitForTimeout(3000); writeFileSync(`${out}/${engine}-turned-end.png`, await page.screenshot());   // (and turned to the right by 32 degrees)
      console.log(`      where the way ends: eyes at ${e.eye.map(x => x.toFixed(2)).join(' ')}, the link is ${e.there ? '' : 'not '}there`);
    }
  } catch (e) { failed++; console.log(`FAIL  ${engine}, ${name}: ${String(e.message ?? e).slice(0, 400)}`); } finally { await b?.close(); }
}
process.exit(failed ? 1 : 0);
