// The viewer: eyes 1.45 m over whatever one stands on, looking all round and walking anywhere on the land (walk/walk.bin, tools/walk.py): slabs, boulders, steps, steep rock. Only a building's wall, the sea where the rock ends
// and the survey's rim stop one, and along those one slides. The eyes follow the ground smoothed a little and come over an upright face before they would be in it; where the waves get higher than the eyes, the eyes are higher (tools/wash.mjs).
// Mouse or finger: drag to look, a click or a tap walks there, wheel or pinch steps. Keys: W A S D or the arrows, Shift for quicker. The buttons turn to a view, or lead to the lighthouse.
//   const viewer = await createViewer(ctx) -> { walker, look(name, seconds), start(), take(held) (a drag from before the page was alive), home() (back at the spot), away() (metres from it), onWalk (called once, at the first step), more() (the whole map),
//     canStand(x, z), edge(x, z) (how far to where one is stopped), heightAt(x, z) (the ground), eyesAt(x, z), eye(), lead(name) (walks a way of place.json by itself, or stops doing so), leading() (which), ground(px, py) and wall(from, dir) (where a line of sight meets rock or a building), go([x, z]) }
import { createWalker } from 'daedala/walk';
import { unpack, way, clear, ray } from './way.js';

const at = (eye, bearing, pitch) => { const r = Math.PI / 180, b = bearing * r, p = pitch * r; return [eye[0] + Math.sin(b) * Math.cos(p) * 10, eye[1] + Math.sin(p) * 10, eye[2] - Math.cos(b) * Math.cos(p) * 10]; };
const PACE = 1.6, RUN = 3.5;   // (chosen: m/s)
export async function createViewer(ctx) {
  const { camera, renderer, onFrame } = ctx.app, { spot, looks, ways } = ctx.place, dir = `${ctx.data}/walk/`, meta = await fetch(dir + 'walk.json').then(r => { if (!r.ok) throw new Error('the walking map is missing'); return r.json(); });
  // (first the few metres round the spot, then, after the first picture, the whole)
  const load = async m => unpack({ ...meta, ...m }, await fetch(dir + m.file).then(r => r.arrayBuffer())); let land = await load(meta.near ?? meta), whole = !meta.near, coming = null; const more = () => (coming ??= whole ? Promise.resolve() : load(meta).then(l => { land = l; whole = true; }));
  const EDGE = 0.01, SOFT = 0.6, room = (x, z) => land.room(x, z), canStand = (x, z) => room(x, z) > EDGE, stormy = () => ctx.sea?.stormy?.() ?? 0.4, floorAt = (x, z) => land.floor(x, z) + land.swell(x, z, stormy()), heightAt = (x, z) => land.ground(x, z), eyesAt = (x, z) => floorAt(x, z) + spot.eye;   // (within SOFT metres of where one is stopped, chosen, each step toward it gets shorter)
  let gliding = 0, asking = false, risen = 0; const LOOK = 0.0036;   // (LOOK: radians a point of dragging, at a lens of 46 degrees)
  // (gliding: for how many seconds the view still comes to its place by itself. Whoever takes hold of it meanwhile has it at once)
  const walker = createWalker(camera, renderer.domElement, { floorAt, canStand: (x, z) => asking || canStand(x, z), eye: spot.eye, speed: PACE, run: RUN, look: LOOK, maxRise: Infinity, onInput: () => { if (gliding) hold(); } }), hold = () => { gliding = 0; walker.set(eye(), at(eye(), -walker.yaw * 180 / Math.PI, walker.pitch * 180 / Math.PI)); }, glide = (p, to, seconds) => { gliding = 0; walker.goTo(p, to, seconds); gliding = seconds; risen = 0; };   // (risen: how far the sea has carried one up since the glide began)
  // The walker says where keys, wheel and finger want to go. How one gets there is decided here: a step begins and ends softly, is as long along the rock as on the level (so a steep place is climbed more slowly, never refused),
  // slides along what stops one, and the eyes ride on the map's surface.
  const free = walker.update, here = { x: 0, y: 0, z: 0 }, v = [0, 0], owed = [0, 0], p = walker.position, settle = () => { here.x = p.x; here.y = p.y; here.z = p.z; v[0] = v[1] = owed[0] = owed[1] = 0; }; let ease = 1;
  for (const k of ['set', 'pose']) { const f = walker[k]; walker[k] = (...a) => { f(...a); settle(); }; } settle();
  const out = (x, z) => { const e = 0.12, u = room(x + e, z) - room(x - e, z), w = room(x, z + e) - room(x, z - e), l = Math.hypot(u, w) || 1; return [u / l, w / l]; };
  /** One short step (dx, dz) from (x, z), as much of it as is allowed. */
  const step = (a, b, dx, dz) => {
    // (nobody runs against glass: what leads toward the edge grows shorter the nearer it is, what leads along it or away does not)
    const r = room(a, b); if (r < SOFT) { const [u, w] = out(a, b), k = Math.min(0, dx * u + dz * w), on = -k * (1 - Math.max(0, (r - EDGE - 0.006) / SOFT) ** 0.8); dx += u * on; dz += w * on; }
    let x = a + dx, z = b + dz; for (let i = 0; i < 4 && !canStand(x, z); i++) { const [u, w] = out(x, z), back = EDGE + 0.002 - room(x, z); x += u * back; z += w * back; }
    return canStand(x, z) && Math.hypot(x - a, z - b) < 2 * Math.hypot(dx, dz) + 0.004 ? [x, z] : [a, b];   // (in a corner, or straight against the edge: it stands)
  };
  // (a rougher sea carries one up, a calmer one lets one down, wherever one stands or looks: how high says the map for what the sea itself says of its storm, `told`; `short` is what is still wanting of it, made up softly, with no jerk. CARRY: a second, chosen.
  // Only for a sea that is another all at once, by more than JUMP, the eyes are there at once)
  const CARRY = 4, JUMP = 0.1; let told = stormy(), short = 0, quick = 0; const tide = dt => {
    const now = stormy(), more = now === told ? 0 : land.swell(here.x, here.z, now) - land.swell(here.x, here.z, told), was = short; short = Math.abs(now - told) > JUMP ? (quick = 0) : short - more; told = now; if (!short && !quick) return more + short - was;
    const v = quick + CARRY * short, e = Math.exp(-CARRY * dt); short = (short + v * dt) * e; quick = (quick - CARRY * v * dt) * e; if (Math.abs(short) < 1e-4 && Math.abs(quick) < 1e-4) short = quick = 0; return more + short - was;
  };
  walker.update = dt => {
    const up = tide(dt); if (gliding) { free(dt); camera.position.y = p.y += risen += up; settle(); gliding = Math.max(0, gliding - dt); return; }
    owed[0] += p.x - here.x; owed[1] += p.z - here.z; p.x = here.x; p.z = here.z; steer(dt);   // (what the wheel or two fingers moved since the last picture is walked off softly)
    asking = true; free(dt); asking = false; const soft = 1 - Math.exp(-dt * 10), want = [(p.x - here.x) / Math.max(dt, 1e-4), (p.z - here.z) / Math.max(dt, 1e-4)];
    let dx = 0, dz = 0; for (const i of [0, 1]) { v[i] += (want[i] * ease - v[i]) * soft; const pay = owed[i] * soft; owed[i] -= pay; const d = v[i] * dt + pay; if (i) dz = d; else dx = d; }
    let { x, z } = here; const long = Math.hypot(dx, dz);
    if (long > 1e-5) {
      const ux = dx / long, uz = dz / long, rise = (floorAt(x + ux * 0.25, z + uz * 0.25) - floorAt(x - ux * 0.05, z - uz * 0.05)) / 0.3, k = 1 / Math.sqrt(1 + rise * rise), n = Math.ceil(long / 0.05);
      const x0 = x, z0 = z; for (let i = 0; i < n; i++) { const q = step(x, z, dx * k / n, dz * k / n); if (q[0] === x && q[1] === z) break; [x, z] = q; } if (Math.hypot(x - x0, z - z0) < 0.1 * long * k) { owed[0] = owed[1] = 0; v[0] *= 0.5; v[1] *= 0.5; }
    }
    here.x = x; here.z = z; here.y += up; here.y += (eyesAt(x, z) + short - here.y) * (1 - Math.exp(-dt * 12)); p.x = camera.position.x = x; p.y = camera.position.y = here.y; p.z = camera.position.z = z;
  };
  // A click or a tap (nearer than TAP points and shorter than .4 s): one walks to the place it touched, straight, or round what stands between, looking round freely meanwhile. A way that is led also turns the gaze along it. Any key but Shift, a wheel or a second finger ends the first, any touch the second.
  const TAP = 10, VIEW = 3, CLOSE = 5; let goal = null, down = null, asked = 0; const el = renderer.domElement, stop = () => { asked++; if (goal) { goal = null; ease = 1; walker.drive({}); } };
  const line = (px, py) => {   // (the line of sight through a point of the window: from, and which way)
    const q = el.getBoundingClientRect(), t = Math.tan(camera.fov * Math.PI / 360), u = (2 * (px - q.left) / q.width - 1) * t * camera.aspect, w = (1 - 2 * (py - q.top) / q.height) * t, { yaw, pitch } = walker, [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const h = cp - w * sp, d = [-sy * h + cy * u, sp + w * cp, -cy * h - sy * u], l = Math.hypot(...d); return [[p.x, p.y, p.z], d.map(c => c / l)];
  }, ground = (px, py) => ray(land, meta.buildings, ...line(px, py));   // (where it meets rock or wall)
  const once = async f => { const n = ++asked; if (!whole) await more(); if (n === asked) f(); };   // (what goes farther than the first few metres of the map waits until the whole is there, unless something else is wanted meanwhile)
  const from = () => [here.x, here.z], shorter = g => {   // (a place where one cannot stand: the nearest before it where one can; before a building one stops where one still sees something of it, VIEW metres off; whoever stands nearer than CLOSE to it already goes right up to the wall; both chosen)
    const [a, b] = from(), d = Math.hypot(g[0] - a, g[1] - b); for (let s = g[2] && d > CLOSE ? d - VIEW : d; s > 0; s -= 0.1) { const q = [a + (g[0] - a) * s / d, b + (g[1] - b) * s / d]; if (room(...q) > 0.05) return q; } return null;
  };
  const go = g => { stop(); const to = shorter(g), P = to && way(land, from(), to); if (!P) return false; if (gliding) hold(); goal = { P, i: 0, idle: 0 }; walked(); return true; };
  /** Along a way of place.json, joined where that is shortest (a metre beside it counts three), gaze ahead; at its end the view turns to what it leads to. A second call stops. */
  const dear = rise => 1 + 4 * Math.max(0, rise - 0.25), lead = name => {
    if (!whole && !goal) { once(() => lead(name)); return true; }
    const w = ways?.[name], was = goal?.name; stop(); if (!w || was === name) return false; const by = w.by.map(([e, n]) => [e, -n]), rest = by.map(() => 0); for (let i = by.length - 2; i >= 0; i--) rest[i] = rest[i + 1] + Math.hypot(by[i + 1][0] - by[i][0], by[i + 1][1] - by[i][1]);
    const off = by.map((q, i) => rest[i] + 3 * Math.hypot(q[0] - here.x, q[1] - here.z)), k = off.indexOf(Math.min(...off)); let P = [], q = from(); for (const to of by.slice(k)) { const s = way(land, q, to, dear); if (!s) return false; P.push(...s); q = to; }
    P = P.filter((c, i) => i === P.length - 1 || Math.hypot(c[0] - here.x, c[1] - here.z) > 0.5); if (gliding) hold(); goal = { P, i: 0, idle: 0, name, end: w.look, turn: 0 }; walked(); return true;
  };
  const steer = dt => {
    if (!goal) return; const { P } = goal, last = P.length - 1, { yaw } = walker, off = i => Math.hypot(P[i][0] - here.x, P[i][1] - here.z);
    while (goal.i < last && (off(goal.i) < 0.8 && clear(land, from(), P[goal.i + 1]))) goal.i++; if (goal.i < last && off(goal.i) < 0.12) goal.i++;
    const [gx, gz] = P[goal.i], dx = gx - here.x, dz = gz - here.z, d = Math.hypot(dx, dz); let left = d; for (let i = goal.i; i < last; i++) left += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
    goal.idle = goal.left !== undefined && goal.left - left < 0.12 * dt && goal.at === goal.i ? goal.idle + dt : 0; goal.left = left; goal.at = goal.i; if (left < 0.08 || goal.idle > 0.8) { const { end } = goal; stop(); if (end) { glide(eye(), at(eye(), end.bearing, end.pitch), 3); } return; }
    ease = Math.min(1, 0.15 + left / 0.9); const to = { forward: -(dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d, side: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d };
    if (goal.name) {   // (the gaze goes to the place some 5 m on, never faster than one turns one's head; until it is nearly there one waits with walking)
      let s = 5 - d, x = gx, z = gz; for (let i = goal.i; i < last && s > 0; i++) { const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]), k = Math.min(1, s / Math.max(l, 1e-6)); x = P[i][0] + (P[i + 1][0] - P[i][0]) * k; z = P[i][1] + (P[i + 1][1] - P[i][1]) * k; s -= l; }
      const a = Math.atan2(here.x - x, here.z - z) - yaw, turn = Math.atan2(Math.sin(a), Math.cos(a)); goal.turn += (Math.max(-0.75, Math.min(0.75, -turn * 1.4)) - goal.turn) * (1 - Math.exp(-dt * 4)); to.turn = goal.turn; ease *= Math.max(0.02, Math.min(1, 1.6 - Math.abs(turn) * 1.2)); if (ease < 0.1) goal.idle = 0;
    }
    walker.drive(to);
  };
  const V = { onWalk: null }, walked = () => { V.onWalk?.(); V.onWalk = null; }, onTap = (type, fn) => el.addEventListener(type, fn);
  onTap('pointerdown', e => { if (goal?.name) { stop(); down = { id: e.pointerId, held: true }; return; } if (down) { down = { many: true }; stop(); } else down = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }; });   // (the touch that ends a way that is led does nothing else)
  onTap('pointerup', e => { const d = down; if (d?.id === e.pointerId || !e.isPrimary || d?.many) down = null; if (!d || d.held || d.id !== e.pointerId || Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP || performance.now() - d.t > 400 || e.button > 0) return; const l = line(e.clientX, e.clientY); once(() => { const g = ray(land, meta.buildings, ...l); if (g) go(g); }); });
  onTap('pointercancel', () => { down = null; }); onTap('wheel', () => { stop(); walked(); });
  globalThis.addEventListener?.('keydown', e => { if (goal?.name && !/^(Shift|Tab$)/.test(e.code)) stop(); if (/^(Key[WASDQE]|Arrow)/.test(e.code)) { stop(); if (e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') walked(); } });
  const eye = () => [p.x, p.y, p.z];
  const still = ctx.app.params.has('first'), lens = () => { const wide = camera.aspect; camera.fov = still ? 62 : wide >= 1.5 ? 50 : wide >= 1 ? 54 : 62; camera.updateProjectionMatrix(); }; addEventListener('resize', lens); lens();
  /** Turn to a view from where one stands: to a place in the world (`to`: east, north, height), or a bearing. */
  const look = (name, seconds = 2.2) => { const l = looks[name]; stop(); if (!l) return; settle(); let { bearing, pitch } = l; if (l.to && Math.hypot(p.x - spot.x, p.z - spot.z) > 1) { const [e, n, h] = l.to, d = Math.hypot(e - p.x, -n - p.z); bearing = Math.atan2(e - p.x, n + p.z) * 180 / Math.PI; pitch = Math.max(-60, Math.min(35, Math.atan2(h - p.y, d) * 180 / Math.PI)); } glide(eye(), at(eye(), bearing, pitch), seconds); };
  /** Stand at the spot on the opening view, coming the last half metre. (?first: stay where that begins, with a view 62 degrees high: the picture for tools/first.mjs) */
  const start = () => { const f = looks.start, e = [spot.x, eyesAt(spot.x, spot.z), spot.z], b = f.bearing * Math.PI / 180, s = 0.55; const from = [e[0] - Math.sin(b) * s, 0, e[2] + Math.cos(b) * s]; from[1] = eyesAt(from[0], from[2]); walker.set(from, at(from, f.bearing, f.pitch + 3)); if (!still) glide(e, at(e, f.bearing, f.pitch), 5); };
  /** What was dragged while the still stood there: the view goes there now, as far as it would have gone, and a finger that is still down goes on turning it. */
  const take = held => {
    held?.off?.(); if (!held || still) return; const k = LOOK * camera.fov / 46 * 180 / Math.PI, f = looks.start;
    const p = eye(), point = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: held.id, pointerType: held.at.pointerType, clientX: x, clientY: y, isPrimary: true }));
    if (held.id !== null) { gliding = 0; walker.set(p, at(p, f.bearing, f.pitch + 3)); const { clientX: x, clientY: y } = held.at; point('pointerdown', x - held.x, y - held.y); point('pointermove', x, y); }
    else if (Math.hypot(held.x, held.y) > 3) glide(p, at(p, f.bearing - held.x * k, Math.max(-70, Math.min(68, f.pitch + 3 + held.y * k))), 0.8);
  };
  /** Back at the spot, on the opening view: the picture goes dark for a moment, nobody flies through rock. */
  const home = () => { stop(); el.style.transition = 'opacity .35s'; el.style.opacity = 0; setTimeout(() => { stop(); gliding = 0; const f = looks.start, p = [spot.x, eyesAt(spot.x, spot.z), spot.z]; walker.set(p, at(p, f.bearing, f.pitch)); el.style.opacity = 1; }, 380); }, away = () => Math.hypot(p.x - spot.x, p.z - spot.z);
  // (before the sea: it draws its nearest waves ahead for where the eyes are. With the step taken after that, they were the last picture's, and wherever the eyes rose by a hundredth of their height or turned, waves that nothing hides were left out, black)
  onFrame(dt => { walker.update(dt); camera.updateMatrixWorld(); }, true);
  return Object.assign(V, { walker, look, start, home, away, ground, wall: (from, dir) => ray(land, meta.buildings, from, dir), go, lead, leading: () => goal?.name ?? null, led: () => !!gliding, stop, take, canStand, edge: room, heightAt, eyesAt, eye, more });
}
