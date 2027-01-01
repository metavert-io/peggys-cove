// A small picture stands until the full one has come, and then only the sharpness changes, gently: what reads it never reads finer than `coarse` points of the full one, and that goes from the small one's own coarseness down to a point.
//   const soft = sharpen(app), u = soft.of(4)   a uniform: read no finer than 4 points (a small picture a quarter as wide holds nothing finer, so nothing is lost)
//   soft.place(t)                                 puts a picture on the card        soft.go(u, 2)     from now on finer, down to 2 points (left out: as fine as there is), within SECONDS (chosen)     soft.stop(u, 4)     at once as coarse as that (the small one stands there again)
//   const map = held(texture(t), u, [w, h])        the picture's node, w x h points when full, read by map.sample(at).grad(a, b) with that kept by itself; map.value is the picture
import { uniform, vec2, length, max } from 'three/tsl';
const SECONDS = 1.2;
export const held = (node, u, size) => { const no = g => { const v = vec2(g).toVar(); return v.mul(max(1, u.div(max(length(v.mul(vec2(...size))), 1e-6)))); }; return { sample: at => { const s = node.sample(at); return { grad: (a, b) => s.grad(no(a), no(b)), bias: n => s.bias(n) }; }, get value() { return node.value; }, set value(t) { node.value = t; } }; };
export function sharpen(app) {
  const going = new Map();
  app.onFrame(dt => { for (const [u, g] of going) { g.t += dt / SECONDS; const x = Math.min(1, g.t); const e = x * x * (3 - 2 * x); u.value = x < 1 ? g.from ** (1 - e) * Math.max(1, g.to) ** e : g.to; if (x >= 1) going.delete(u); } });
  return { of: n => uniform(n), stop(u, n) { going.delete(u); u.value = n; }, go(u, to = 0) { if (u.value > Math.max(1, to)) going.set(u, { t: 0, from: u.value, to }); else u.value = Math.min(u.value, to); }, place: async t => { app.renderer.initTexture?.(t); } };
}
