// A true link (<a>) over something that hangs in the world: createLink(ctx, thing) lays it over thing.corners on the screen, each frame, while the thing is there, seen from the front, less than NEAR metres off, in the window and nothing before it. It has no look of its own but a frame for the keyboard.
// A press goes to the link, and only that: nobody walks. A drag that begins on it is handed to the page's canvas from where it began, so the view turns as elsewhere, and the link is not followed.
import * as THREE from 'three/webgpu';

const NEAR = 6, SLIP = 6;   // (metres; points of the screen a press may wander, as in place/walk.js; both chosen)
export function createLink(ctx, thing) {
  const { app } = ctx, el = app.renderer.domElement, cam = app.camera, a = document.createElement('a'), v = new THREE.Vector3(), d = new THREE.Vector3(), way = new THREE.Vector3(); a.id = 'link'; a.hidden = true; a.target = '_blank'; a.rel = 'noopener'; a.draggable = false; document.body.append(a);
  let open = false, clear = false, last = 0, shown = '', from = null, gone = false;
  const behind = () => { const c = thing.corners, m = v.copy(c[0]).add(c[1]).add(c[2]).add(c[3]).divideScalar(4), far = d.copy(m).sub(cam.position).length(); if (far > NEAR || thing.normal.dot(d) > -0.12 * far) return true; way.copy(d).divideScalar(far); const hit = ctx.viewer?.wall?.(cam.position.toArray(), way.toArray()); return !!hit && Math.hypot(hit[0] - cam.position.x, hit[1] - cam.position.z) < Math.hypot(d.x, d.z) - 0.6; };   // (the walker's tower is a little stouter than the wall)
  app.onFrame(() => {
    const M = thing.meta(), now = performance.now(); if (!M || !thing.group.visible) { if (open) a.hidden = !(open = false); return; } if (!a.href) { a.href = M.url; a.title = M.title; a.setAttribute('aria-label', M.title); }
    if (now - last > 120) { last = now; clear = !behind(); }
    let ok = clear, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const P = []; if (ok) { cam.updateMatrixWorld(); for (const c of thing.corners) { v.copy(c).applyMatrix4(cam.matrixWorldInverse); if (v.z > -cam.near) { ok = false; break; } v.applyMatrix4(cam.projectionMatrix); const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; P.push([x, y]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } ok &&= x1 > 0 && y1 > 0 && x0 < innerWidth && y0 < innerHeight; }
    if (ok !== open && !(open && from)) a.hidden = !(open = ok); if (!ok) return;
    const s = `left:${x0.toFixed(1)}px;top:${y0.toFixed(1)}px;width:${(x1 - x0).toFixed(1)}px;height:${(y1 - y0).toFixed(1)}px;clip-path:polygon(${P.map(([x, y]) => `${(x - x0).toFixed(1)}px ${(y - y0).toFixed(1)}px`).join(',')})`; if (s !== shown) a.style.cssText = shown = s;
  });
  const point = (type, e, f = e) => el.dispatchEvent(new PointerEvent(type, { pointerId: e.pointerId, pointerType: e.pointerType, button: 0, buttons: 1, clientX: f.clientX, clientY: f.clientY, isPrimary: e.isPrimary }));
  a.addEventListener('pointerdown', e => { gone = false; from = e.button === 0 ? e : null; });
  a.addEventListener('pointermove', e => { if (!from || e.pointerId !== from.pointerId || Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) <= SLIP) return; gone = true; const f = from; from = null; point('pointerdown', e, f); point('pointermove', e); });   // (the walker takes the pointer from here on)
  for (const k of ['pointerup', 'pointercancel']) a.addEventListener(k, () => { from = null; });
  a.addEventListener('dragstart', e => e.preventDefault()); a.addEventListener('click', e => { if (gone) e.preventDefault(); gone = false; });
  a.addEventListener('wheel', e => { e.preventDefault(); el.dispatchEvent(new WheelEvent('wheel', e)); }, { passive: false });
  return a;
}
