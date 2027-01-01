// node --import ./tools/register.mjs tools/roam.mjs [walks, 2000] [seconds each, 30]: people let loose on the land, with the page's own walker, a sixtieth of a second a step and no pictures (some two minutes).
//   Everywhere there is ground to stand on they begin, head somewhere, turn now and then, push against whatever comes, and walk back to the start at the end. It must hold: nobody is ever caught, everybody gets back; the eyes never move more than
//   5 cm between two pictures at walking pace, and are never nearer than .25 m to any triangle the page draws, rock or building, and never under it. Then the same with Shift, for the numbers of the quicker pace (the 5 cm are the slower one's).
//   SEED=<n>: other walks. Exit code 1 when something doesn't hold.
import { ctx, bodies, data, made, rim, surfaces, slabs } from './alone.mjs'; import { existsSync, readFileSync } from 'node:fs';
import { way, clear } from '../web/src/place/way.js';
const [walks = 2000, secs = 30] = process.argv.slice(2).map(Number), v = await made('place/walk.js', 'createViewer', ctx); await v.more(); const { walker, edge, canStand } = v, s = ctx.place.spot, DT = 1 / 60, f = (x, n = 2) => x.toFixed(n), at = p => `E ${f(p[0])} N ${f(-p[2])}`;
let failed = 0; const say = (ok, what, how) => { if (!ok) failed++; console.log(ok ? 'ok   ' : 'FAIL ', what, `(${how})`); }, t0 = Date.now(); let seed = +(process.env.SEED ?? 1); const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
// every triangle the page draws near the ground, in squares of half a metre
ctx.granite = await made('place/granite.js', 'createGranite', ctx, { onProgress() {} }); ctx.rock = await made('place/rock.js', 'createRock', ctx, { under: ctx.granite.under, onProgress() {} });
// (the rim first: it takes the granite's own ground away; its loose stones stop one, so they are looked at like rock)
const shores = await rim(), parts = [...shores.flatMap(b => [b.group, ...b.stones].flatMap(surfaces)), ...surfaces(ctx.granite.group), ...surfaces(ctx.rock.group), ...(await bodies()).flatMap(b => surfaces(b.group)), ...await slabs()], rocks = parts.length;
for (const name of ctx.place.buildings) { const d = `${data}/${name}/`; if (!existsSync(`${d}${name}.json`)) continue; const m = JSON.parse(readFileSync(`${d}${name}.json`)), b = readFileSync(d + m.file), all = b.buffer.slice(b.byteOffset, b.byteOffset + b.length); for (const M of Object.values(m.meshes)) parts.push({ X: new Float32Array(all, M.position, M.vertices * 3), I: new Uint32Array(all, M.index, M.triangles * 3) }); }
const Q = 0.5, NEAR = 0.6, W = -64, S = -56, nx = 336, nz = 356, bins = Array.from({ length: nx * nz }, () => []), T = []; let faces = 0, ground = 0;   // (the first `ground` numbers: rock; then buildings)
for (const [k, { X, I }] of parts.entries()) for (let i = 0; i < I.length; i += 3) {
  const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], x0 = Math.min(X[a], X[b], X[c]), x1 = Math.max(X[a], X[b], X[c]), n0 = -Math.max(X[a + 2], X[b + 2], X[c + 2]), n1 = -Math.min(X[a + 2], X[b + 2], X[c + 2]); if (x1 < W || x0 > W + nx * Q || n1 < S || n0 > S + nz * Q) continue;
  if (k < rocks) ground = T.length + 9; const o = T.length; T.push(X[a], X[a + 1], X[a + 2], X[b], X[b + 1], X[b + 2], X[c], X[c + 1], X[c + 2]); faces++; const g = (x, l, m) => Math.min(Math.max(Math.floor((x - l) / Q), 0), m - 1);
  for (let j = g(n0 - NEAR, S, nz); j <= g(n1 + NEAR, S, nz); j++) for (let q = g(x0 - NEAR, W, nx); q <= g(x1 + NEAR, W, nx); q++) bins[j * nx + q].push(o);
}
const V = new Float32Array(T);
/** how far (x, y, z) is from the nearest triangle, at most NEAR; and how much rock lies straight over it (a roof may) */
const nearest = (x, y, z) => {
  let best = NEAR * NEAR, over = 0; const bin = bins[Math.floor((-z - S) / Q) * nx + Math.floor((x - W) / Q)]; if (!bin) return [NEAR, 0];
  for (const o of bin) {
    const ax = V[o], ay = V[o + 1], az = V[o + 2], bx = V[o + 3], by = V[o + 4], bz = V[o + 5], cx = V[o + 6], cy = V[o + 7], cz = V[o + 8], hi = Math.max(ay, by, cy); if (hi < y - NEAR) continue;
    if (Math.min(ay, by, cy) > y + NEAR && hi > y + 3) continue;
    // (the nearest point of a triangle: Ericson 2005)
    const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = x - ax, apy = y - ay, apz = z - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; let u, w; const bpx = x - bx, bpy = y - by, bpz = z - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz, cpx = x - cx, cpy = y - cy, cpz = z - cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz, vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (d1 <= 0 && d2 <= 0) { u = 0; w = 0; } else if (d3 >= 0 && d4 <= d3) { u = 1; w = 0; } else if (vc <= 0 && d1 >= 0 && d3 <= 0) { u = d1 / (d1 - d3); w = 0; } else if (d6 >= 0 && d5 <= d6) { u = 0; w = 1; } else if (vb <= 0 && d2 >= 0 && d6 <= 0) { u = 0; w = d2 / (d2 - d6); } else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + d5 - d6); u = 1 - w; } else { const q = 1 / (va + vb + vc); u = vb * q; w = vc * q; }
    const px = ax + abx * u + acx * w - x, py = ay + aby * u + acy * w - y, pz = az + abz * u + acz * w - z, d = px * px + py * py + pz * pz; if (d < best) best = d;
    if (hi > y && o < ground) { const A = abx * acz - acx * abz; if (Math.abs(A) > 1e-9) { const p = (apx * acz - acx * apz) / A, q = (abx * apz - apx * abz) / A; if (p >= 0 && q >= 0 && p + q <= 1) over = Math.max(over, ay + aby * p + acy * q - y); } }
  }
  return [Math.sqrt(best), over];
};
// where people begin: anywhere they may stand
const [x0, z0, x1, z1] = [-62, -120, 102, 54], some = () => { for (;;) { const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0); if (edge(x, z) > 0.05) return [x, z]; } };
const eye = () => v.eye(), move = (a, run) => { const y = walker.yaw, dx = Math.sin(a), dz = -Math.cos(a); walker.drive({ forward: -(dx * Math.sin(y) + dz * Math.cos(y)), side: dx * Math.cos(y) - dz * Math.sin(y), run }); };
const put = ([x, z]) => { const y = v.eyesAt(x, z); walker.set([x, y, z], [x + 5, y, z]); };
for (const run of [false, true]) {
  const n = run ? Math.round(walks / 4) : walks, st = { way: 0, hop: 0, up: 0, near: 9, low: [], caught: [], lost: [], outside: 0, high: [9, -9], steps: 0 };
  for (let k = 0; k < n; k++) {
    put(some()); let a = rnd() * 6.283, next = 0, p = eye(), held = 0; const begun = p;
    for (let i = 0; i < secs * 60; i++) {
      if (i >= next) { a += (rnd() - 0.5) * 3; next = i + 60 + rnd() * 240; move(a, run); } walker.update(DT); const q = eye(), d = Math.hypot(q[0] - p[0], q[2] - p[2]), h = Math.hypot(d, q[1] - p[1]); st.way += d; st.steps++; if (h > st.hop) { st.hop = h; st.hopAt = at(q); } st.up = Math.max(st.up, Math.abs(q[1] - p[1])); if (!canStand(q[0], q[2])) st.outside++; p = q;
      held = d < 0.002 ? held + 1 : 0; if (held === 20) { a += (rnd() < 0.5 ? 1 : -1) * (0.8 + rnd()); move(a, run); held = 0; }   // (against something: one turns)
      if (i % 3 === 0) { const [near, over] = nearest(...q); if (near < st.near) { st.near = near; st.nearAt = at(q); } if (near < 0.25 || over > 0) st.low.push(at(q)); const o = q[1] - v.heightAt(q[0], q[2]); st.high = [Math.min(st.high[0], o), Math.max(st.high[1], o)]; }
    }
    // (caught: whichever way one turns, not half a metre in a second; and back to the start, on foot)
    const here = eye(); let best = 0; for (let b = 0; b < 8 && best < 0.5; b++) { put([here[0], here[2]]); move(b * Math.PI / 4, run); for (let i = 0; i < 60; i++) walker.update(DT); const q = eye(); best = Math.max(best, Math.hypot(q[0] - here[0], q[2] - here[2])); } if (best < 0.5) st.caught.push(at(here)); walker.drive({});
    put([here[0], here[2]]); if (!v.go([s.x, s.z])) { st.lost.push(at(here)); continue; } for (let i = 0; i < 60 * 400; i++) { walker.update(DT); if (i > 60 && !walker.moving) break; } const q = eye(); if (Math.hypot(q[0] - s.x, q[2] - s.z) > 0.3) st.lost.push(`${at(here)} ended ${at(q)}`);
  }
  const pace = run ? 'with Shift' : 'at walking pace', many = a => (a.length ? `${a.length} times: ${[...new Set(a)].slice(0, 6).join(', ')}` : 'not once');
  console.log(`${n} walks of ${secs} s ${pace}, ${f(st.way / 1000, 1)} km, ${rocks} pieces of rock and ${parts.length - rocks} of buildings, ${faces} triangles`);
  say(!st.caught.length, 'nobody is caught', many(st.caught)); say(!st.lost.length, 'everybody walks back to the start', many(st.lost)); say(!st.outside, 'nobody gets where one is stopped', `${st.steps} steps`);
  if (run) console.log(`      the eyes move ${f(st.hop * 100, 1)} cm at most between two pictures (${f(st.up * 100, 1)} of it up or down)`); else say(st.hop <= 0.05, 'the eyes never jump', `at most ${f(st.hop * 100, 1)} cm between two pictures at ${st.hopAt}, ${f(st.up * 100, 1)} up or down`);
  say(st.near >= 0.25 && !st.low.length, 'the eyes are never in the rock nor close to it', `nearest ${st.near >= NEAR ? `over ${NEAR}` : f(st.near)} m${st.nearAt ? ` at ${st.nearAt}` : ''}; under .25 m or under it ${many(st.low)}`); console.log(`      over the ground ${f(st.high[0])} to ${f(st.high[1])} m; ${((Date.now() - t0) / 1000).toFixed(0)} s so far`);
}
// every place, not only those somebody came to: a net of .6 m from the start outwards
{ const N = 0.6, seen = new Set(), key = (i, j) => (i + 500) * 2000 + j + 500, open = [[0, 0]], X = i => s.x + i * N, Z = j => s.z + j * N, land = { room: edge }; seen.add(key(0, 0)); while (open.length) { const [i, j] = open.pop(); for (let u = -1; u < 2; u++) for (let w = -1; w < 2; w++) { const k = key(i + u, j + w); if (!seen.has(k) && clear(land, [X(i), Z(j)], [X(i + u), Z(j + w)])) { seen.add(k); open.push([i + u, j + w]); } } }
  let all = 0; const off = []; for (let i = -160; i < 140; i++) for (let j = -160; j < 160; j++) if (edge(X(i), Z(j)) > 0.05) { all++; if (!seen.has(key(i, j))) { const g = way({ ...land, floor: v.eyesAt, box: [x0, z0, x1, z1] }, [X(i), Z(j)], [s.x, s.z]); if (!g) off.push(at([X(i), 0, Z(j)])); } }
  say(!off.length, 'from every place there is a way to the start', `${all} places, ${f(all * N * N, 0)} m2${off.length ? `; none from ${off.length}: ${off.slice(0, 6).join(', ')}` : ''}`); }
console.log(failed ? `${failed} failed` : 'all hold'); process.exit(failed ? 1 : 0);
