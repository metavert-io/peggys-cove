// node tools/walks.mjs [webkit|chromium]: looking round and walking, tried on the page itself as a visitor would: the gentle start, the mouse, the keys, the wheel, a finger, the buttons; then a walk to every side
//   step by step without pictures. For each: did it do what it should, and by how much was it off. Exit code 1 when one didn't. (The way to the lighthouse: tolight.mjs; the whole land: roam.mjs, edge.mjs.)
//   (Until 29 December 2026 steep rock kept one off; now one goes over it: the eyes may be higher than 1.45 m there, never lower than 1 m, and rise by up to 5 cm between two pictures instead of 3.)
import { open } from './browser.mjs';
const engine = process.argv[2] ?? 'chromium', { page, version, close } = await open('?scale=1', { width: 1280, height: 720, engine }); let failed = 0;
const say = (ok, what, how) => { if (!ok) failed++; console.log(ok ? 'ok   ' : 'FAIL ', what, `(${how})`); }, wait = ms => page.waitForTimeout(ms), deg = 180 / Math.PI;
const now = () => page.evaluate(() => { const { ctx, app } = window.__page, { walker, heightAt } = ctx.viewer, p = walker.position, s = ctx.place.spot, d = app.camera.getWorldDirection(new window.__page.THREE.Vector3()); return { x: p.x, y: p.y, z: p.z, away: Math.hypot(p.x - s.x, p.z - s.z), over: p.y - heightAt(p.x, p.z), bearing: (Math.atan2(d.x, -d.z) * 180 / Math.PI + 360) % 360, pitch: Math.asin(d.y) * 180 / Math.PI }; });
const turn = (a, b) => ((b - a + 540) % 360) - 180, f = x => x.toFixed(2);
try {
  const place = await page.evaluate(() => window.__page.ctx.place), { spot, looks } = place; await wait(5400);
  let a = await now(); say(a.away < 0.03 && Math.abs(turn(a.bearing, looks.start.bearing)) < 1 && Math.abs(a.pitch - looks.start.pitch) < 1, 'the start ends at the spot, on the opening view', `${f(a.away)} m away, bearing ${f(a.bearing)}, pitch ${f(a.pitch)}`);
  say(Math.abs(a.over - spot.eye) < 0.06, 'the eyes are as high over the rock as they should be', `${f(a.over)} m, wanted ${spot.eye}`);
  await page.mouse.move(640, 360); await page.mouse.down(); await page.mouse.move(840, 360, { steps: 8 }); await page.mouse.up(); await wait(700); let b = await now(); say(Math.abs(turn(a.bearing, b.bearing)) > 20 && b.away < 0.05, 'the mouse turns the view', `200 points across: ${f(turn(a.bearing, b.bearing))} degrees`);
  await page.mouse.move(640, 360); await page.mouse.down(); await page.mouse.move(640, 260, { steps: 6 }); await page.mouse.up(); await wait(700); a = await now(); say(Math.abs(a.pitch - b.pitch) > 8, 'and tilts it', `100 points: ${f(a.pitch - b.pitch)} degrees`);
  await page.click('button[data-look=lighthouse]'); await wait(2600); a = await now(); await page.keyboard.down('KeyW'); await wait(1500); await page.keyboard.up('KeyW'); await wait(300); b = await now(); say(b.away > 1.6 && b.away < 3, 'the W key walks', `${f(b.away)} m in 1.5 s, eyes ${f(b.over)} m over the rock`);
  await page.keyboard.down('KeyS'); await wait(1200); await page.keyboard.up('KeyS'); await wait(300); a = await now(); say(a.away < b.away - 0.5, 'the S key walks back', `${f(a.away)} m from the spot`);
  a = await now(); await page.keyboard.down('ArrowLeft'); await wait(500); await page.keyboard.up('ArrowLeft'); await wait(400); b = await now(); say(Math.abs(turn(a.bearing, b.bearing)) > 15, 'the arrow keys turn', `${f(turn(a.bearing, b.bearing))} degrees in half a second`);
  await page.evaluate(() => { window.__wheels = 0; addEventListener('wheel', () => { window.__wheels++; }, { capture: true, passive: true }); }); await page.mouse.move(640, 300);
  a = await now(); for (let i = 0; i < 2; i++) { await page.mouse.wheel(0, -100); await wait(400); } b = await now(); say(Math.hypot(b.x - a.x, b.z - a.z) > 0.15, 'the wheel steps', `${f(Math.hypot(b.x - a.x, b.z - a.z))} m, ${await page.evaluate(() => window.__wheels)} turns of the wheel heard, facing ${f(a.bearing)}`);
  if (engine === 'chromium') {
    const c = await page.context().newCDPSession(page), touch = (type, P) => c.send('Input.dispatchTouchEvent', { type, touchPoints: P.map(([x, y], id) => ({ x, y, id })) }); await c.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
    a = await now(); await touch('touchStart', [[700, 300]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[700 - 20 * i, 300]]); await touch('touchEnd', []); await wait(700); b = await now(); say(Math.abs(turn(a.bearing, b.bearing)) > 15, 'a finger turns the view', `160 points: ${f(turn(a.bearing, b.bearing))} degrees`);
    a = await now(); await touch('touchStart', [[600, 360], [680, 360]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[600 + 3 * i, 360], [680 - 3 * i, 360]]); await touch('touchEnd', []); await wait(600); b = await now(); say(Math.hypot(b.x - a.x, b.z - a.z) > 0.15, 'two fingers step', `${f(Math.hypot(b.x - a.x, b.z - a.z))} m`);
  }
  // a click on the rock: one walks there, and only there; a finger's tap too; then the way back
  const reach = async (label, press) => { const p = await page.evaluate(([x, y]) => { const v = window.__page.ctx.viewer, g = v.ground(x, y); return g && { g, room: v.edge(...g), d: Math.hypot(g[0] - v.walker.position.x, g[1] - v.walker.position.z) }; }, [760, 640]); if (!p) return say(false, label, 'no rock under that point'); await press(760, 640); await wait(750 * p.d + 1500); b = await now(); const left = Math.hypot(b.x - p.g[0], b.z - p.g[1]), room = await page.evaluate(() => { const { walker, edge } = window.__page.ctx.viewer; return edge(walker.position.x, walker.position.z); });
    if (p.room > 0.1) say(left < 0.2, label, `${f(p.d)} m off, ends ${f(left)} m from it`); else say(left < p.d - 0.3 && room > 0 && room < 0.3, `${label}, as far as one may`, `the point is ${f(p.d)} m off and outside the map; ends ${f(left)} m from it, ${f(room)} m from the edge`); };
  const again = async () => { await page.evaluate(() => window.__page.ctx.viewer.home()); await wait(900); await page.click('button[data-look=boulders]'); await wait(2600); };
  await again();
  // (the first click ends at the edge, where the waves begin: from there the view is turned to the first bearing that has rock to walk to under the same point of the picture)
  const onward = async () => { await page.evaluate(async () => { const v = window.__page.ctx.viewer, w = v.walker, p = { ...w.position }; for (let i = 0; i < 36; i++) { const a = (-60 - 10 * i) * Math.PI / 180, c = Math.cos(-0.16); w.set([p.x, p.y, p.z], [p.x + Math.sin(a) * c * 10, p.y + Math.sin(-0.16) * 10, p.z - Math.cos(a) * c * 10]); await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); const g = v.ground(760, 640); if (g && v.edge(...g) > 0.3 && Math.hypot(g[0] - p.x, g[1] - p.z) > 2) return; } }); await wait(300); };
  const click = (x, y) => page.mouse.click(x, y); await reach('a click on the rock walks there', click); await onward(); await reach('a second click walks on', click); await again();
  if (engine === 'chromium') { const c = await page.context().newCDPSession(page); await reach('a tap walks there', async (x, y) => { await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }] }); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }); }
  await page.evaluate(() => window.__page.ctx.viewer.home()); await wait(900); a = await now(); say(a.away < 0.03, 'and back at the start', `${f(a.away)} m away`);
  for (const k of ['gully', 'boulders', 'lighthouse']) { await page.click(`button[data-look=${k}]`); await wait(2600); a = await now(); say(Math.abs(turn(a.bearing, looks[k].bearing)) < 1 && Math.abs(a.pitch - looks[k].pitch) < 1, `the button ${k} turns there`, `bearing ${f(a.bearing)}, pitch ${f(a.pitch)}`); }
  // every side: 24 ways out from the spot as far as it goes, then a third of the way round; the walker alone, a sixtieth of a second a step
  const r = await page.evaluate(() => {
    const { ctx } = window.__page, { walker, heightAt, canStand } = ctx.viewer, s = ctx.place.spot, out = { far: 0, near: 9, over: [9, -9], hop: 0, outside: 0, stuck: 0, steps: 0 }; let last = null;
    const look = () => { const p = walker.position, d = Math.hypot(p.x - s.x, p.z - s.z), o = p.y - heightAt(p.x, p.z); out.far = Math.max(out.far, d); out.over = [Math.min(out.over[0], o), Math.max(out.over[1], o)]; if (!canStand(p.x, p.z)) out.outside++; if (last) out.hop = Math.max(out.hop, Math.abs(p.y - last)); last = p.y; out.steps++; return d; };
    for (let k = 0; k < 24; k++) {
      const b = k * Math.PI / 12, y = heightAt(s.x, s.z) + s.eye; walker.set([s.x, y, s.z], [s.x + Math.sin(b) * 5, y, s.z - Math.cos(b) * 5]); last = null; walker.drive({ forward: 1 }); let d = 0; for (let i = 0; i < 480; i++) { walker.update(1 / 60); d = look(); } out.near = Math.min(out.near, d); if (d < 0.4) out.stuck++;
      walker.drive({ side: 1 }); for (let i = 0; i < 150; i++) { walker.update(1 / 60); look(); } walker.drive({});
    }
    walker.set([s.x, heightAt(s.x, s.z) + s.eye, s.z], [s.x - 5, 4, s.z - 1]); return out;
  });
  say(!r.outside, 'never outside what is allowed', `${r.steps} steps, farthest ${f(r.far)} m, ${r.outside} outside`); say(!r.stuck, 'every way out leads somewhere', `the shortest ${f(r.near)} m`);
  say(r.over[0] > 1 && r.hop < 0.05, 'the eyes ride evenly over the rock', `${f(r.over[0])} to ${f(r.over[1])} m over it, at most ${(1000 * r.hop).toFixed(0)} mm between two pictures`);
} catch (e) { failed++; console.log('FAIL ', String(e.message).slice(0, 500)); } finally { await close(); }
console.log(`${engine} ${version}: ${failed ? `${failed} failed` : 'all hold'}`); process.exit(failed ? 1 : 0);
