// node --import ./tools/register.mjs tools/copies.mjs: the black rock of 31 December 2026, without a graphics card (tools/pretend.mjs): weather.force() on a page that is running, while the card still builds the rings' programs (the slider and ?rain= wait for them). The same in a browser: tools/rain/early.mjs
//   A reckoning whose program is not there yet ends the picture with an error, and three.js r0.187 then keeps the number of that picture. A program built after that has its copy of the picture made in the canvas's format, for good: nothing can be copied into it, the wet ground read nought and drew black.
import './pretend.mjs';
import * as THREE from 'three/webgpu';
import { uniform, screenUV, float, viewportTexture } from 'three/tsl';
import { createApp } from '../web/src/shell/app.js';
import { createRings } from '../web/src/place/rings.js';
const say = (ok, what, how) => { console.log(ok ? 'ok   ' : 'FAIL ', what, `(${how})`); if (!ok) process.exitCode = 1; }, app = await createApp(new URLSearchParams()), { renderer } = app, { backend } = renderer;
// (the pretended card takes everything: here it says what a browser says when a program is not there)
const reckon = backend.compute; let ran = 0; backend.compute = function (group, node, bindings, pipeline) { if (!this.get(pipeline).pipeline) throw TypeError('setPipeline: parameter 1 is not of type GPUComputePipeline'); ran++; return reckon.call(this, group, node, bindings, pipeline); };
const { device } = backend, build = device.createComputePipelineAsync; let done; const slow = new Promise(ok => { done = ok; }); device.createComputePipelineAsync = async d => { await slow; return build(d); };
const picture = () => { let bad = null; try { for (const fn of app.hooks) fn(1 / 60); app.draw(); } catch (e) { bad = e.message; } return bad; }, behind = () => { const at = viewportTexture(screenUV, float(0), new THREE.FramebufferTexture()), m = new THREE.MeshBasicNodeMaterial(); m.colorNode = at; const o = new THREE.Mesh(new THREE.BoxGeometry(), m); o.position.z = -5; return { at, o }; };
const of = at => { const t = at.getTextureForReference(app.scenePass.renderTarget); return backend.get(t).texture?.format; };
picture(); const time = uniform(0), weather = { U: { time }, now: { rate: 25 } }, rings = createRings({ app, weather }), made = rings.ready(), bad = []; for (let i = 0; i < 5; i++) { await new Promise(r => setTimeout(r, 5)); time.value += 1 / 60; const e = picture(); if (e) bad.push(e); }
say(!bad.length && !ran, 'rain before the rings\' programs are there', bad.length ? `${bad.length} of 5 pictures broke: ${bad[0]}` : 'five pictures, nothing reckoned');
done(); await made; time.value += 1 / 60; const e = picture(); say(!e && ran > 4, 'and once they are', e ?? `${ran} reckonings`);
// and whatever else fails half way: the next thing that looks at the picture behind it still gets a copy in that picture's format
try { backend.compute = () => { throw Error('fails half way'); }; time.value += 1 / 60; picture(); } finally { backend.compute = reckon; }
const { at, o } = behind(), left = renderer._nodes.nodeFrame.renderId; await app.prepare(o); const want = backend.get(app.scenePass.renderTarget.texture).format; say(left !== 0 && of(at) === want, 'a copy made after a reckoning that failed', `${of(at)}, the picture ${want}`);
process.exit();
