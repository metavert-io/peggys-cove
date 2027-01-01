// node --import ./tools/register.mjs tools/together.mjs: several things made ready for the card at the same time (app.prepare() in web/src/shell/app.js), as the page does after its first picture. Without a graphics card (tools/pretend.mjs).
//   three.js keeps ONE state for all it builds ahead. Two that overlap take it from each other: "Cannot destructure property 'useFrameBufferTarget'", and the page does not start, but only where the pauses of the one fall into the steps of the other
//   (seen in Safari's engine on a pretended phone, 29 December 2026, now and then). Here the clock runs ahead 20 ms at every third look, so that some steps pause and others don't, and the four overlap for certain.
import { programs } from './pretend.mjs';
import * as THREE from 'three/webgpu';
import { uv, vec3, float, positionWorld } from 'three/tsl';
import { createApp } from '../web/src/shell/app.js';
const say = (ok, what, how) => { console.log(ok ? 'ok   ' : 'FAIL ', what, `(${how})`); if (!ok) process.exitCode = 1; }, now = performance.now.bind(performance); let ahead = 0, looks = 0; performance.now = () => now() + (ahead += ++looks % 3 ? 0 : 20);
const app = await createApp(new URLSearchParams()); const first = app.ahead(); let k = 0;
const thing = n => { const g = new THREE.Group(); for (let i = 0; i < n; i++) { const m = new THREE.MeshBasicNodeMaterial(); k++; let c = positionWorld; for (let j = 0; j < k; j++) c = c.mul(uv().x.add(j / 7)); m.colorNode = c.add(vec3(k)); m.opacityNode = float(1); m.name = `thing ${k}`; const o = new THREE.Mesh(new THREE.BoxGeometry(), m); o.position.z = -5; g.add(o); } return g; };
const all = [thing(3), thing(1), thing(4), thing(2)], went = await Promise.allSettled([...all.map(g => app.prepare(g)), first.done]), wrong = went.filter(r => r.status === 'rejected');
say(!wrong.length, 'four things made ready at once, beside the last pass', wrong.length ? `${wrong.length} broke: ${wrong[0].reason?.message}` : 'none disturbs another');
// (and each is ready for the target it is drawn into: the picture that shows them asks for no new program)
for (const g of all) app.scene.add(g); app.camera.position.set(0, 0, 0); const had = programs.length; app.draw(); await new Promise(r => setTimeout(r, 50)); const more = programs.slice(had).filter(p => /thing/.test(p.label ?? '')); 
say(programs.filter(p => /thing/.test(p.label ?? '')).length >= k && !more.length, 'the picture after it builds nothing', `${k} things, ${more.length} programs still missing, ${programs.length} in all`);
const one = thing(1); one.children[0].material.colorNode = null; const bad = app.prepare({ traverse() { throw Error('this one is broken'); } }).then(() => false, () => true), good = await Promise.race([app.prepare(one).then(() => true, () => false), new Promise(r => setTimeout(r, 5000, false))]);
say(await bad && good, 'one that breaks does not hold up the next', 'its own caller hears of it');
const order = [], names = [['first', false], ['second', false], ['asked for', true], ['asked for next', true]]; await Promise.all(names.map(([n, soon]) => app.prepare(thing(1), soon).then(() => order.push(n)))); say(order.join() === 'asked for,asked for next,first,second' || order.join() === 'first,asked for,asked for next,second', 'what somebody asks for goes before what waits', order.join(', ')); process.exit();
