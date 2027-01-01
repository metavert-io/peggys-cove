// The laser survey's ground at 10 cm in plain granite, standing in for the rock's own patches until they are there (tools/ground.py). heightAt(x, z) for the feet.
import * as THREE from 'three/webgpu';
import { Fn, vec3, float, normalWorld, positionWorld, dot, max, mx_noise_float, mix, uniform } from 'three/tsl';

export async function createStandin(ctx) {
  const dir = `${ctx.data}/standin/`, meta = await fetch(dir + 'standin.json').then(r => { if (!r.ok) throw new Error('no stand-in ground'); return r.json(); });
  const { nx, nz, step, x0, z0, file } = meta.ground, H = new Float32Array(await fetch(dir + file).then(r => r.arrayBuffer()));
  const at = (i, j) => H[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
  const heightAt = (x, z) => { const u = (x - x0) / step, v = (z - z0) / step, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
  // (a square of the grid, every `every`-th point of it; under the sea floor's depth nothing is drawn)
  const piece = (i0, i1, j0, j1, every, drop = null) => {
    const ni = Math.floor((i1 - i0) / every) + 1, nj = Math.floor((j1 - j0) / every) + 1, P = new Float32Array(ni * nj * 3), I = [];
    for (let b = 0; b < nj; b++) for (let a = 0; a < ni; a++) { const i = i0 + a * every, j = j0 + b * every, k = (b * ni + a) * 3; P[k] = x0 + i * step; P[k + 1] = at(i, j) - (drop?.(i, j) ? 0.4 : 0); P[k + 2] = z0 + j * step; }
    for (let b = 0; b < nj - 1; b++) for (let a = 0; a < ni - 1; a++) { const p = b * ni + a, y = k => P[k * 3 + 1]; if (Math.max(y(p), y(p + 1), y(p + ni), y(p + ni + 1)) < -1) continue; I.push(p, p + ni, p + 1, p + 1, p + ni, p + ni + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  };
  const m = new THREE.MeshBasicNodeMaterial(), L = ctx.light;
  m.colorNode = Fn(() => {
    const n = normalWorld, grain = mx_noise_float(positionWorld.mul(9)).mul(0.5).add(mx_noise_float(positionWorld.mul(31)).mul(0.5)), stone = mix(vec3(0.33, 0.29, 0.25), vec3(0.45, 0.38, 0.31), grain.mul(0.5).add(0.5));
    return stone.mul(L.on(vec3(max(dot(n, L.dir), 0), n.y.mul(0.5).add(0.5), 1), n));
  })();
  const group = new THREE.Group(), i = Math.round((ctx.place.spot.x - x0) / step), j = Math.round((ctx.place.spot.z - z0) / step), R = 240;
  group.add(new THREE.Mesh(piece(i - R, i + R, j - R, j + R, 1), m), new THREE.Mesh(piece(0, nx - 1, 0, nz - 1, 5, (a, b) => Math.max(Math.abs(a - i), Math.abs(b - j)) < R - 4), m));
  /** Out of the way, 3 m down, wherever something better lies on the ground: cover({ nx, nz, step, x0, z0 }) -> (i, j) -> bool. */
  const sink = cover => { const on = cover(meta.ground); for (const o of group.children) { const P = o.geometry.attributes.position; for (let k = 0; k < P.count; k++) if (on(Math.round((P.getX(k) - x0) / step), Math.round((P.getZ(k) - z0) / step))) P.setY(k, P.getY(k) - 3); P.needsUpdate = true; } };
  return { group, sink, material: m, heightAt, points: async () => new Float32Array(await fetch(dir + meta.points.file).then(r => r.arrayBuffer())) };
}
