// node tools/above.mjs <out folder> [west east south north, default all the walkable land]: the finished ground from straight above, as the page draws it, a picture of 16 by 12 m at a time from 30 m up (1 cm a point), with nothing but the ground: no sea, houses, stones' far stand-ins or blades.
//   Writes <out>/above.json { step, tiles: [{ file, at: [east, north] of the middle }] } and the pictures; for tools/borders.py. HIDE: what else to leave out; QUERY: more for the address. BASE: which page
import { mkdirSync, writeFileSync } from 'node:fs'; import { open } from './browser.mjs';
const [out, ...box] = process.argv.slice(2), W = 1600, H = 1200, STEP = 0.01, UP = 30, own = box.length === 4 ? box.map(Number) : null, limit = Date.now() + 1000 * (process.env.SECS ?? 1e6), from = +(process.env.FROM ?? 0); mkdirSync(out, { recursive: true });
const { page, close } = await open(`?shot&scale=1&exposure=0&lift=0&curve=0&local=0&hide=${process.env.HIDE ?? 'sea,lighthouse'}${process.env.QUERY ?? ''}`, { width: W, height: H, quiet: true });
const tiles = await page.evaluate(async ([own, w, h, fov]) => {
  const { app, ctx: { viewer } } = window.__page, R = app.renderer; app.fixed = true; R.setAnimationLoop(null); await viewer.more(); viewer.walker.update = () => {}; app.camera.fov = fov; app.camera.updateProjectionMatrix(); const T = [], [w0, e0, s0, n0] = own ?? [-62, 102, -54, 120];
  for (let n = s0 + h / 2; n < n0 + h / 2; n += h * 0.9) for (let e = w0 + w / 2; e < e0 + w / 2; e += w * 0.9) { let on = !!own; for (let y = -h / 2; y <= h / 2 && !on; y += 0.5) for (let x = -w / 2; x <= w / 2 && !on; x += 0.5) on = viewer.canStand(e + x, -(n + y)); if (on) T.push([e, n]); } return T;
}, [own, W * STEP, H * STEP, 2 * Math.atan(H * STEP / 2 / UP) * 180 / Math.PI]), done = [];
for (const [i, [e, n]] of tiles.entries()) {
  const file = `above-${String(i).padStart(3, '0')}.webp`; done.push({ file, at: [e, n] }); if (i < from) continue; if (Date.now() > limit) { console.log(`time is up before ${i}`); break; }
  const s = await page.evaluate(async ([e, n, up]) => {
    const { app, ctx: { viewer } } = window.__page, R = app.renderer, D = R.domElement, c = app.camera, y = viewer.heightAt(e, -n) + up; c.up.set(0, 0, -1); c.position.set(e, y, -n); c.lookAt(e, y - 10, -n); c.updateMatrixWorld();
    // (a picture of the card's lasts only until the next pause: it is read at once)
    for (let i = 0; i < 2; i++) { R._nodes.nodeFrame.update(); await app.frame(performance.now(), 0); if (!i) await new Promise(q => setTimeout(q, 60)); } const o = new OffscreenCanvas(D.width, D.height); o.getContext('2d').drawImage(D, 0, 0); const b = new Uint8Array(await (await o.convertToBlob({ type: 'image/webp', quality: 0.95 })).arrayBuffer()); let t = ''; for (let k = 0; k < b.length; k += 32768) t += String.fromCharCode(...b.subarray(k, k + 32768)); return btoa(t);
  }, [e, n, UP]); writeFileSync(`${out}/${file}`, Buffer.from(s, 'base64'));
}
writeFileSync(`${out}/above.json`, JSON.stringify({ step: STEP, up: UP, size: [W, H], tiles: done })); console.log(`${done.length} of ${tiles.length} pictures`); await close();
