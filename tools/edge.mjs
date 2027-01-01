// node --import ./tools/register.mjs tools/edge.mjs [the folder with walk/, default the page's data]: along everything that stops one, the sea, the walls and the survey's rim, with the page's own walker, a sixtieth of a second a step and no pictures.
//   (Until 29 December 2026 this proved the old map, 301 m2 with steep rock kept a metre off, and that the eyes rise at most 3 cm between two pictures. Now one goes everywhere, over steep rock too, so that limit is the 5 cm of the new rule; all else is asked as before.)
//   One leans on the edge by 25 degrees and goes round it; from places all along it one also walks straight at it, from both sides askew, and then turns back. It must hold: never outside, always a way on and a way back,
//   no shaking (the feet never swing back and forth, the eyes never hop). ONLY=<m>: no farther from the spot than that (default: the whole map). Exit code 1 when something doesn't hold.
import { ctx, made } from './alone.mjs';
if (process.argv[2]) ctx.data = process.argv[2]; const limit = +(process.env.ONLY ?? 1e3);
const v = await made('place/walk.js', 'createViewer', ctx); await v.more(); const { walker, edge, eyesAt, canStand } = v, s = ctx.place.spot, DT = 1 / 60;
const LEAN = 90 + +(process.env.LEAN ?? 25); let failed = 0; const say = (ok, what, how) => { if (!ok) failed++; console.log(ok ? 'ok   ' : 'FAIL ', what, `(${how})`); }, f = (x, n = 2) => x.toFixed(n), at = p => `E ${f(p.x)} N ${f(-p.z)}`;
// (how much room there is, the circle about the spot counted too, and which way it grows)
const room = (x, z) => Math.min(edge(x, z), limit - Math.hypot(x - s.x, z - s.z)), grow = (x, z) => { const e = 0.12, a = room(x + e, z) - room(x - e, z), b = room(x, z + e) - room(x, z - e), l = Math.hypot(a, b); return l > 1e-6 ? [a / l, b / l] : [0, 0]; };
const cells = new Map(), K = (i, j) => i * 8192 + j, G = 0.1; for (let i = -620; i <= 1020; i++) for (let j = -1200; j <= 540; j++) { const x = i * G, z = j * G, r = room(x, z); if (r > 0.02 && r < 0.13 && canStand(x, z)) cells.set(K(i + 2000, j + 2000), { x, z, seen: false }); }
const face = (x, z, dx, dz) => { const y = eyesAt(x, z); walker.set([x, y, z], [x + dx * 5, y, z + dz * 5]); }, turn = ([a, b], w) => [a * Math.cos(w) - b * Math.sin(w), a * Math.sin(w) + b * Math.cos(w)];
const go = ([a, b]) => { const y = walker.yaw; walker.drive({ forward: -(a * Math.sin(y) + b * Math.cos(y)), side: a * Math.cos(y) - b * Math.sin(y) }); };   // (heading that way, wherever one looks)
const st = { nudge: 0, nudges: [], steps: 0, outside: 0, hop: 0, hopAt: null, swing: 0, swingAt: null, slow: [], walks: 0, way: 0 }; let p0, v0;
const start = () => { p0 = { x: walker.position.x, y: walker.position.y, z: walker.position.z }; v0 = null; };
const step = () => {
  walker.update(DT); st.steps++; const p = walker.position, dx = p.x - p0.x, dz = p.z - p0.z, h = Math.abs(p.y - p0.y); if (!canStand(p.x, p.z)) st.outside++; if (h > st.hop) { st.hop = h; st.hopAt = at(p); }
  if (v0 && dx * v0[0] + dz * v0[1] < -1e-7) { st.swing++; st.swingAt = at(p); } if (Math.hypot(dx, dz) > 1e-5) v0 = [dx, dz]; const d = Math.hypot(dx, dz); st.way += d; p0 = { x: p.x, y: p.y, z: p.z }; return d;
};
// 1. all round, the edge at one's left hand, then at one's right
for (const side of [1, -1]) { for (const c of cells.values()) c.seen = false;
  for (const c of cells.values()) { if (c.seen) continue; st.walks++; let g = grow(c.x, c.z); if (!g[0] && !g[1]) { c.seen = true; continue; } let h = turn(g, side * LEAN / 180 * Math.PI); face(c.x, c.z, ...h); go(h); start(); let idle = 0, fresh = 0, aside = 0, tried = 0;
    for (let n = 0; n < 40000 && fresh < 900; n++) {   // (until 15 s brought nothing new)
      const p = walker.position; const again = n % 6 === 0; if (aside > 0) aside--; else if (again) { g = grow(p.x, p.z); if (g[0] || g[1]) h = turn(g, side * LEAN / 180 * Math.PI); go(h); v0 = null; } const d = step(); idle = d < 0.002 ? idle + 1 : 0; if (d >= 0.002 && !aside) tried = 0; fresh++;
      if (idle === 20) { idle = 0; st.nudge++; st.nudges.push(at(p)); if (++tried > 8) { st.slow.push(at(p)); break; } h = turn(h, -side * Math.PI / 4); go(h); v0 = null; aside = 30; }   // (in a corner: one turns by 45 degrees away from the edge for half a second, as anybody would)
     
      const i = Math.round(p.x / G) + 2000, j = Math.round(p.z / G) + 2000; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const o = cells.get(K(i + a, j + b)); if (o && !o.seen) { o.seen = true; fresh = 0; } } }
    c.seen = true; walker.drive({}); } }
say(!st.slow.length, 'along the whole edge, both ways round, it always goes on', `${cells.size} places of ${G} m at the edge, ${f(st.way, 0)} m walked in ${st.walks} pieces, ${st.nudge} corners in which one has to turn${st.slow.length ? '; no way on ' + st.slow.length + ' times: ' + [...new Set(st.slow)].slice(0, 8).join(', ') : ''}`);
// 2. straight at the edge and askew, 1.5 s, and back
let tries = 0, held = []; const list = [...cells.values()]; for (let k = 0; k < list.length; k += 3) { const c = list[k], g = grow(c.x, c.z); if (!g[0] && !g[1]) continue;
  for (const w of [180, 140, 220]) { const h = turn(g, w / 180 * Math.PI); face(c.x, c.z, ...h); start(); walker.drive({ forward: 1 }); for (let n = 0; n < 90; n++) step(); let best = 0; const q = { ...p0 };
    for (const b of [0, 45, -45, 90, -90, 135, -135]) { const u = turn(grow(q.x, q.z), b / 180 * Math.PI); face(q.x, q.z, ...u); start(); walker.drive({ forward: 1 }); for (let n = 0; n < 60; n++) step(); best = Math.max(best, Math.hypot(p0.x - q.x, p0.z - q.z)); if (best > 0.5) break; } tries++; if (best < 0.5) held.push(`${at(q)} (${f(best)} m)`); walker.drive({}); } }
say(!held.length, 'from everywhere at the edge there is a way back', `${tries} times against it${held.length ? '; held ' + held.length + ' times: ' + [...new Set(held)].slice(0, 8).join(', ') : ''}`);
say(!st.outside, 'never outside the map', `${st.steps} steps`); say(!st.swing, 'the feet never swing back', st.swing ? `${st.swing} times, last at ${st.swingAt}` : 'not once'); say(st.hop < 0.05, 'the eyes never hop', `at most ${f(st.hop * 1000, 0)} mm between two pictures, at ${st.hopAt}`);
console.log(failed ? `${failed} failed` : 'all hold'); process.exit(failed ? 1 : 0);
