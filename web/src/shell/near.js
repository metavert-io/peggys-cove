// What is only needed close by comes when one comes near, before everything else that is still to come, and on small devices goes again when one is far off.
//   const near = ctx.near;   box: { min: [x, y, z], max: [x, y, z] } in the world   within, away: metres from the box (chosen: WITHIN, AWAY)
//   near.add({ box, load: async () => {...}, letGo: () => {...}, within, away })     anything. load() once per coming; letGo() left out: it stays for good. A load that fails is told on the console and tried again after a while
//   near.sharp({ box, map, u, coarse, load, within, away })     a sharp picture in the place of a small one: map: the texture node, u = ctx.soft.of(coarse) the uniform it is read by (sharpen.js; coarse: full width / small width), load: () => Promise<texture>
//   near.form({ box, coarse, load, within, away })              a fine shape in the place of a coarse one: coarse: the object that stands there, load: () => Promise<object>, its programs are made ready first, then the two change places between two pictures.
//                                                               The change is a jump: `within` has to lie where the two differ by less than a point of the picture
//   near.state()                                                for the tools: how many are 'far', 'coming', 'near'
// How near: one runs at 3.5 m/s and is led at 1.5. 8 MB take some 9 s on 10 Mbit/s with unpacking and sharpening, 4 s on 50: 25 m are enough for whoever is led on either, and for whoever runs on 50.
import { inTurn } from './turn.js';
const WITHIN = 25, AWAY = 45, LOOK = 0.2, AGAIN = 10;   // (m; m; s between two looks; s until a failed load is tried again)
export function nearby(app, { lean = 0, soft = null } = {}) {
  const all = []; let since = 0, time = 0;
  const far = ({ min, max }) => { const p = app.camera.position, d = (x, a, b) => Math.max(a - x, 0, x - b); return Math.hypot(d(p.x, min[0], max[0]), d(p.y, min[1], max[1]), d(p.z, min[2], max[2])); };
  app.onFrame(dt => {
    time += dt; if ((since += dt) < LOOK) return; since = 0;
    for (const w of all) {
      const d = far(w.box);
      if (w.state === 'far' && d < w.within && time >= w.not) { w.state = 'coming'; inTurn([w], () => w.load(), () => { w.state = 'near'; }, { urgent: true }).catch(e => { console.error(e); w.state = 'far'; w.not = time + AGAIN; }); }
      else if (w.state === 'near' && d > w.away && w.letGo && lean) { w.letGo(); w.state = 'far'; }
    }
  });
  const near = {
    add({ box, load, letGo = null, within = WITHIN, away = Math.max(AWAY, within * 1.5) }) { const w = { box, load, letGo, within, away, state: 'far', not: 0 }; all.push(w); return w; },
    sharp({ map, u, coarse, load, ...where }) {
      const small = map.value; let full = null;
      return near.add({ ...where, async load() { full = await load(); await soft?.place(full); map.value = full; if (u) soft.go(u); }, letGo() { map.value = small; if (u) soft.stop(u, coarse); full.dispose(); full = null; } });
    },
    form({ coarse, load, ...where }) {
      let fine = null;
      return near.add({ ...where, async load() { fine = await load(); await app.prepare(fine); coarse.parent.add(fine); coarse.visible = false; }, letGo() { coarse.visible = true; fine.removeFromParent(); fine.traverse(o => o.geometry?.dispose()); fine = null; } });
    },
    state: () => all.reduce((n, w) => ({ ...n, [w.state]: (n[w.state] ?? 0) + 1 }), {})
  };
  return near;
}
