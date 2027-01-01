// node --import ./tools/register.mjs tools/shaders.mjs [words]: every shader program of the page, written without a graphics card or a browser (tools/alone.mjs), and how much room their module-wide variables take
//   (Safari's engine takes 8,192 bytes, tools/programs.mjs). words: print the programs that hold them. The data must lie in web/public/data, its pictures are not opened.
//   It says whether the page's code runs and what it asks of the card, not whether the card takes it: that is tools/starts.mjs's part. Exit code 1 when a part breaks or a program is too large.
import { ctx, app, bodies, made, has, place, programs, rim, THREE } from './alone.mjs';
import { LIMIT, largest } from './programs.mjs';
import { uniform } from 'three/tsl';
const words = process.argv[2];
let broken = 0; const say = console.error; console.error = (...a) => { broken++; say('FAIL ', ...a); };   // (three.js only prints it when a program cannot be written, and draws black)
 const part = async (name, make) => { try { return await make(); } catch (e) { broken++; console.log('FAIL ', name, String(e.stack).split('\n').slice(0, 4).join('\n       ')); } };
for (const [k, name] of [['weather', 'createWeather'], ['rings', 'createRings']]) if (has(`place/${k}.js`)) ctx[k] ??= await part(k, () => made(`place/${k}.js`, name, ctx));
if (has('place/granite.js')) ctx.granite = await part('granite', () => made('place/granite.js', 'createGranite', ctx, { onProgress() {} }));
else { ctx.standin = await part('stand-in', () => made('place/standin.js', 'createStandin', ctx)); app.scene.add(ctx.standin.group); }
if (has('place/beyond.js')) await part('land beyond', async () => app.scene.add((await made('place/beyond.js', 'createBeyond', ctx)).group));
ctx.rock = await part('rock', () => made('place/rock.js', 'createRock', ctx, { under: ctx.granite?.under, onProgress() {} })); ctx.sky = await part('sky', () => made('place/sky.js', 'createSky', ctx));
ctx.far = await part('far shore', () => made('place/far.js', 'createFar', ctx, ctx.sky)); ctx.sea = await part('sea', () => made('place/sea.js', 'createSea', ctx, ctx.sky));
await part('stones and rock forms', async () => { for (const b of await bodies()) app.scene.add(b.group); });
if (has('place/filling.js')) await part('stand-ins', async () => { const f = await made('place/filling.js', 'createFilling', ctx); if (f) app.scene.add(f.group); });
if (has('place/pools.js')) await part('pools', async () => { const p = await made('place/pools.js', 'createPools', ctx, ctx.sky, ctx.sea); ctx.pools = p; if (p) app.scene.add(p.group); });
// (the wet ground: drawn only when it rains, so it is made to show here)
if (has('place/soaked.js')) await part('wet ground', async () => { const w = await made('place/soaked.js', 'createSoaked', ctx, ctx.sky, ctx.sea); ctx.weather.force(1); await new Promise(r => setTimeout(r, 300)); w.mesh.visible = true; app.scene.add(w.mesh); app.onFrame(() => { w.mesh.visible = true; }); });
for (const [file, name] of [['grass', 'createGrass'], ['turf', 'createTurf']]) if (has(`place/${file}.js`)) await part(file, async () => { const g = await made(`place/${file}.js`, name, ctx); if (g) { app.scene.add(g.group); app.onFrame(() => g.group.traverse(o => { if (o.geometry?.isInstancedBufferGeometry) o.geometry.instanceCount = 1; })); } });
await part('rim', async () => { for (const b of await rim()) { app.scene.add(b.group); b.stones.forEach(s => app.scene.add(s)); if (b.grass) app.scene.add(b.grass); } });
for (const name of place.buildings) await part(name, async () => app.scene.add((await made('place/building.js', 'createBuilding', ctx, ctx.sky, name)).group));
if (has('place/daylight.js')) await part('clouds, light and haze', async () => { ctx.haze = { more: uniform(0.003) }; ctx.eyes = { sun: 1, day: 1 }; ctx.weather = await made('place/weather.js', 'createWeather', ctx); ctx.clouds = await made('place/clouds.js', 'createClouds', ctx, ctx.sky); ctx.daylight = await made('place/daylight.js', 'createDaylight', ctx); await ctx.daylight.ready(); app.scene.traverse(o => { if (o.name === 'clouds' || o.parent?.name === 'weather') o.visible = true; }); });
// (the lighthouse's near walls, which come only when one walks up to it: their surface on any shape)
if (has('place/close.js')) await part('near walls', async () => {
  const { closeSurface } = await import('../web/src/place/close.js'), { texture, uniform, uv } = await import('three/tsl'), g = new THREE.BoxGeometry(), one = () => texture(Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { needsUpdate: true }), uv());
  g.setAttribute('light', new THREE.BufferAttribute(new Uint8Array(24 * 4), 4, true)); for (const own of [false, true]) app.scene.add(new THREE.Mesh(g, closeSurface(ctx, ctx.sky, { map: one(), sheen: one(), size: uniform(new THREE.Vector2(1, 1)) }, uniform(2), 0.9, own)));
});
// (the rain, as heavy as it comes: what falls and strikes, the rings, the showers on the sea, and the pools' second program)
if (has('place/drops.js')) await part('rain', async () => {
  ctx.weather ??= await made('place/weather.js', 'createWeather', ctx); ctx.rings ??= await made('place/rings.js', 'createRings', ctx); ctx.weather.force(1); ctx.drops = await made('place/drops.js', 'createDrops', ctx); await ctx.drops.ready(); await ctx.pools?.rain(); app.onFrame(() => ctx.drops.update());
});
// (two pictures of all there is, in view or not; the pipelines are made between them)
app.scene.traverse(o => { o.frustumCulled = false; }); await part('two pictures', async () => { for (let i = 0; i < 2; i++) { await app.frame(performance.now(), 1 / 60); await new Promise(r => setTimeout(r, 300)); } });
// (what a program may bind on any card: 16 pictures and 8 buffers a stage. A program over it is refused by the card, and the part it draws is missing)
const binds = programs.map(p => ({ label: p.label, pictures: (p.code.match(/var\s+\w+\s*:\s*texture_(?!storage)/g) ?? []).length, buffers: (p.code.match(/var<\s*storage/g) ?? []).length })), many = binds.filter(p => p.pictures > 16 || p.buffers > 8);
for (const p of many) { broken++; console.log(`FAIL  ${p.label || 'a program'}: ${p.pictures} pictures (16 allowed), ${p.buffers} buffers (8 allowed)`); }
const sizes = largest(programs), over = sizes.filter(p => p.bytes > LIMIT); if (words) console.log(programs.filter(p => p.code.includes(words)).map(p => `// ${p.label}\n${p.code}`).join('\n'));
for (const p of over) console.log(`FAIL  ${p.label || 'a program'}: ${p.bytes} bytes of module-wide variables, ${LIMIT} allowed`);
console.log(`${programs.length} programs, module-wide variables at most ${sizes[0]?.bytes} of ${LIMIT} bytes, pictures at most ${Math.max(...binds.map(p => p.pictures))} of 16, buffers at most ${Math.max(...binds.map(p => p.buffers))} of 8`); process.exit(broken || over.length || !programs.length ? 1 : 0);
