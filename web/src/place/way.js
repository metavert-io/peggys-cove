// The walking map, and ways over it: where one may be, how high the eyes are there, and how to get from one place to another. No three.js, no page: the tools walk on it too (tools/roam.mjs).
//   const land = await unpack(meta, raw) -> { floor(x, z): the eyes' surface less the eyes' height, m; ground(x, z): the ground itself; room(x, z): how far to where one is stopped, m, 0: not here; swell(x, z, k): how much higher the eyes' surface is in a sea as stormy as k (place/sea.js, storm) than in that of the photographs }
//   clear(land, a, b): whether one gets straight from a to b;   way(land, a, b, dear): the places to pass, b the last (null: no way); dear(rise): what a metre costs that rises or falls so steeply (1: level)
//   ray(land, buildings, from, dir): where a line of sight meets the ground or a building: [x, z, whether it is a building], or null
/** tools/walk.py says how the file is packed. */
export async function unpack(m, raw) {
  const n = m.nx * m.nz, storms = m.storms ?? [], planes = 4 + storms.length, B = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); if (B.length !== planes * n) throw new Error('the walking map is broken');
  for (let j = 0, p = 0; j < planes * m.nz; j++) for (let i = 0, s = 0; i < m.nx; i++, p++) B[p] = s = (s + B[p]) & 255;
  const at = (x, z, read) => { const u = Math.min(Math.max((x - m.x0) / m.step, 0), m.nx - 1.001), v = Math.min(Math.max((z - m.z0) / m.step, 0), m.nz - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, c = j * m.nx + i; return (read(c) * (1 - a) + read(c + 1) * a) * (1 - b) + (read(c + m.nx) * (1 - a) + read(c + m.nx + 1) * a) * b; };
  const F = c => (B[c] + 256 * B[c + n]) * m.up + m.low, L = c => (B[c + 2 * n] - m.lift[1]) * m.lift[0], D = c => B[c + 3 * n] * m.metres, w = (m.nx - 1) * m.step, h = (m.nz - 1) * m.step, on = (x, z) => x >= m.x0 && z >= m.z0 && x <= m.x0 + w && z <= m.z0 + h;
  // (between two seas that were measured it goes evenly from one to the other; up to the photographs' own, .4, nothing)
  const swell = (x, z, k) => { const i = storms.findIndex(s => k <= s), hi = i < 0 ? storms.length - 1 : i; if (hi < 0 || k <= 0.4) return 0; const a = hi ? storms[hi - 1] : 0.4, t = Math.min(1, (k - a) / (storms[hi] - a)), read = q => at(x, z, c => B[c + (4 + q) * n]) * m.swell; return read(hi) * t + (hi ? read(hi - 1) * (1 - t) : 0); };
  return { swell, floor: (x, z) => at(x, z, F), ground: (x, z) => at(x, z, F) - at(x, z, L), room: (x, z) => (on(x, z) ? at(x, z, D) : 0), on, box: [m.x0, m.z0, m.x0 + w, m.z0 + h] };
}
const PASS = 0.03;   // (m of room that a way keeps at the least)
export function clear(land, a, b, least = PASS) { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / 0.1); for (let i = 1; i <= n; i++) if (land.room(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) < least) return false; return true; }
export const LEVEL = () => 1;
export function way(land, a, b, dear = LEVEL) {
  const P = found(land, a, b, dear); if (P || land.room(...a) > 0.2) return P;
  // (pressed into a corner, where no straight step of the net begins: first out to where there is the most room within .4 m)
  let to = null, most = land.room(...a) + 0.01; for (const r of [0.1, 0.2, 0.3, 0.4]) for (let k = 0; k < 16; k++) { const q = [a[0] + r * Math.cos(k * Math.PI / 8), a[1] + r * Math.sin(k * Math.PI / 8)], m = land.room(...q); if (m > most && clear(land, a, q, 0.001)) { most = m; to = q; } }
  const Q = to && found(land, to, b, dear); return Q && [to, ...Q];
}
function found(land, a, b, dear) {
  if (dear === LEVEL && clear(land, a, b)) return [b];
  // (A*, on a net of STEP metres laid through a; the ways found are then pulled tight)
  const STEP = 0.6, [x0, z0, x1, z1] = land.box, i0 = Math.floor((a[0] - x0) / STEP), j0 = Math.floor((a[1] - z0) / STEP), nx = i0 + Math.floor((x1 - a[0]) / STEP) + 1, nz = j0 + Math.floor((z1 - a[1]) / STEP) + 1, X = i => a[0] + (i - i0) * STEP, Z = j => a[1] + (j - j0) * STEP;
  const cost = new Float32Array(nx * nz).fill(Infinity), from = new Int32Array(nx * nz).fill(-1), shut = new Uint8Array(nx * nz), high = new Float32Array(nx * nz).fill(NaN), H = k => (Number.isNaN(high[k]) ? (high[k] = land.floor(X(k % nx), Z(Math.floor(k / nx)))) : high[k]);
  const heap = [], put = (f, k) => { let i = heap.push([f, k]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, take = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; for (let i = 0; ;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
  const left = (i, j) => Math.hypot(X(i) - b[0], Z(j) - b[1]), s = j0 * nx + i0; cost[s] = 0; put(left(i0, j0), s); let end = -1;
  while (heap.length) {
    const k = take()[1]; if (shut[k]) continue; shut[k] = 1; const i = k % nx, j = Math.floor(k / nx), p = [X(i), Z(j)]; if (left(i, j) < STEP * 1.5 && clear(land, p, b)) { end = k; break; }
    for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) {
      const ii = i + u, jj = j + v, q = jj * nx + ii; if ((!u && !v) || ii < 0 || jj < 0 || ii >= nx || jj >= nz || shut[q]) continue; const l = Math.hypot(u, v) * STEP, c = cost[k] + l * dear(Math.abs(H(q) - H(k)) / l); if (c >= cost[q] || !clear(land, p, [X(ii), Z(jj)])) continue;
      cost[q] = c; from[q] = k; put(c + left(ii, jj), q);
    }
  }
  if (end < 0) return null; const P = [b]; for (let k = end; k !== s; k = from[k]) P.push([X(k % nx), Z(Math.floor(k / nx))]); P.push(a); P.reverse();
  // (pulled tight: straight to the farthest place that is no dearer to reach so)
  const price = (p, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(d / STEP); let c = 0, h = land.floor(...p); for (let i = 1; i <= n; i++) { const g = land.floor(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n); c += d / n * dear(Math.abs(g - h) / (d / n)); h = g; } return c; }, sum = [0]; for (let i = 1; i < P.length; i++) sum.push(sum[i - 1] + price(P[i - 1], P[i]));
  const out = []; for (let i = 0; i < P.length - 1;) { let k = Math.min(P.length - 1, i + 40); while (k > i + 1 && !(clear(land, P[i], P[k], 0.1) && price(P[i], P[k]) <= (sum[k] - sum[i]) * 1.02 + 0.01)) k--; out.push(P[k]); i = k; } return out;
}
export function ray(land, buildings, p, d, far = 220) {
  const solid = (x, y, z) => Object.values(buildings).some(({ at: [w, e, s, n], top }) => y < top && x > w && x < e && -z > s && -z < n) && land.room(x, z) === 0, wall = s => solid(p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s), hit = s => p[1] + d[1] * s < land.ground(p[0] + d[0] * s, p[2] + d[2] * s) || wall(s);
  for (let s = 0.3, was = 0; s < far; was = s, s += 0.06 + 0.004 * s) { const x = p[0] + d[0] * s, z = p[2] + d[2] * s; if (!land.on(x, z)) return null; if (hit(s)) { for (let i = 0; i < 12; i++) { const m = (was + s) / 2; if (hit(m)) s = m; else was = m; } return [p[0] + d[0] * was, p[2] + d[2] * was, wall(s)]; } } return null;
}
