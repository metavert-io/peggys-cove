// A photograph's camera in the page's world: { eye: [x, y, z], right, down, ahead (unit vectors), f (focal length), k, k2, k3, p1, p2 (the lens's errors), px, py (where its axis meets the picture, off
// the middle: the phone's lens is steadied by shifting it), zoom, size: [w, h] }. f, px and py are parts of the picture's width.
// The page's own camera has no lens errors and looks through the picture's middle: a photograph is straightened when it is laid beside the page (review/review.js), and shown `zoom` times larger, just
// enough that its bent edges stay outside. So both put a rock at the same place.
import * as THREE from 'three/webgpu';

/** Puts `camera` where the photograph was taken, turned as it was, its angle of view the straightened photograph's. */
export function placeCamera(camera, c) {
  const v = a => new THREE.Vector3(...a), m = new THREE.Matrix4().makeBasis(v(c.right), v(c.down).negate(), v(c.ahead).negate()), aspect = c.size[0] / c.size[1];
  camera.position.set(...c.eye); camera.quaternion.setFromRotationMatrix(m); camera.aspect = aspect; camera.fov = 2 * Math.atan(0.5 / (c.f * (c.zoom ?? 1)) / aspect) * 180 / Math.PI; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
}
/** Where `camera` draws a world point: [u, v], 0 to 1 from the picture's top left. */
export const drawnAt = (camera, p) => { const v = new THREE.Vector3(...p).project(camera); return [(v.x + 1) / 2, (1 - v.y) / 2]; };

/** The lens: where on the photograph the ray (x, y, 1) lands (x right, y down): [u, v]. */
export function lens(c, x, y) {
  const r2 = x * x + y * y, g = 1 + r2 * (c.k + r2 * ((c.k2 ?? 0) + r2 * (c.k3 ?? 0))), p1 = c.p1 ?? 0, p2 = c.p2 ?? 0;
  return [0.5 + (c.px ?? 0) + c.f * (x * g + 2 * p1 * x * y + p2 * (r2 + 2 * x * x)), 0.5 + ((c.py ?? 0) + c.f * (y * g + p1 * (r2 + 2 * y * y) + 2 * p2 * x * y)) * c.size[0] / c.size[1]];
}
/** Where the photograph itself shows a world point (null: behind it). */
export function seenAt(c, p) {
  const d = p.map((x, i) => x - c.eye[i]), dot = a => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], z = dot(c.ahead); return z <= 0 ? null : lens(c, dot(c.right) / z, dot(c.down) / z);
}
/** The place on the photograph that the straightened picture shows at (u, v): what the review's shader looks up. */
export const straightened = (c, u, v) => { const f = c.f * (c.zoom ?? 1); return lens(c, (u - 0.5) / f, (v - 0.5) * c.size[1] / c.size[0] / f); };
/** The least zoom at which the straightened picture is covered by the photograph everywhere. */
export function coveringZoom(c) {
  const inside = z => { for (let i = 0; i <= 64; i++) for (const [u, v] of [[i / 64, 0], [i / 64, 1], [0, i / 64], [1, i / 64]]) { const [a, b] = straightened({ ...c, zoom: z }, u, v); if (a < 0 || a > 1 || b < 0 || b > 1) return false; } return true; };
  let lo = 0.9, hi = 1.5; if (inside(lo)) return lo; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (inside(m)) hi = m; else lo = m; } return hi;
}
