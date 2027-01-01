// Peggys Cove: one spot on the granite below the lighthouse, that morning's light, one viewer who looks round and walks wherever there is land.
//   place/rock.js the photographed patches of rock   place/granite.js the rock no photograph shows (place/standin.js, the laser's ground, where that is missing)   place/beyond.js the land past that
//   place/sky.js, far.js, sea.js   place/building.js the lighthouse, the restaurant   place/walk.js the viewer   place/close.js the lighthouse from arm's length   place/exposure.js how far the eyes open
// URL: ?look=gully|boulders|lighthouse; ?eye=x,y,z&at=x,y,z&fov=<degrees> a camera of one's own; ?shot (nothing over the picture); ?first (the opening view as it stands when the page begins to move, for tools/first.mjs); ?hide=land,beyond,granite,rock,sky,far,sea,lighthouse,restaurant,close,rim,tufts (granite: the laser's bare ground instead); ?scale=<pixel ratio>; ?also=<building not in the list yet>;
//   ?light=0|1|2: all pictures, a phone's, the fewest (else by the device: LEAN below)
//   ?rain=<0 to 1> the weather from the first picture on (place/weather.js): 0 clear, .5 overcast, 1 heavy rain
//   development only: ?review=<photograph>[&mode=...] (review/review.js)
import { line } from './shared/line.js';   // (first of all: from here on whatever is asked for and dropped on the way is asked for again)
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { createApp } from './shell/app.js';
import place from './shared/place.json';
import { createStandin } from './place/standin.js';
import { createRock } from './place/rock.js';
import { createSky } from './place/sky.js';
import { createFar } from './place/far.js';
import { createSea } from './place/sea.js';
import { ahead as askFor } from './shared/ask.js';
import { sharpen } from './shell/sharpen.js';
import { lighter } from './shell/lean.js';
import { nearby } from './shell/near.js';
import { createPools } from './place/pools.js';
import { createStones } from './place/stones.js';
import { createBank } from './place/bank.js';
import { createBeyond } from './place/beyond.js';
import { createRim } from './place/rim.js';
import { createBuilding } from './place/building.js';
import { createSticker } from './place/sticker.js';
import { createLink } from './shell/link.js';
import { createFilling, FILE } from './place/filling.js';
import { createClose } from './place/close.js';
import { createExposure } from './place/exposure.js';
import { lift } from './shell/lift.js';
import { weatherControl } from './shell/weather.js';
import { sourcesWord } from './shell/sources.js';
import { comingWord } from './shell/coming.js';
import { createSkylight } from './shared/skylight.js';
import { createWeather } from './place/weather.js';
import { createRings } from './place/rings.js';
import { createDrops } from './place/drops.js';
import { createClouds } from './place/clouds.js';
import { createDaylight } from './place/daylight.js';
import { createGrass } from './place/grass.js';
import { createTurf } from './place/turf.js';
import { createViewer } from './place/walk.js';

const granite = import.meta.glob('./place/granite.js', { eager: true })['./place/granite.js'];   // (nothing of the code is split off: a piece that did not come could not be asked for again)

// What shows in the opening view beside land, rock, sky and sea, and from which shape of the window on (width to height): all of it belongs to the first sight, and the still stays until it is drawn. MEASURED, each left out by itself (tools/sight.mjs):
// at 1.78 the slab changes 7.7 % of the points, b5 .22, the rim .13; b2 only shows from 2.1 on; what lies beyond changes 182 points at 1.78, in specks, and 5 MB are not worth waiting for there.
const SIGHT = { slab: 0, rim: 0.85, b5: 1.25, beyond: 1.9, b2: 2.05 }, shows = k => innerWidth / innerHeight >= (SIGHT[k] ?? Infinity);
const PATIENCE = +(new URLSearchParams(location.search).get('patience') ?? 40);   // (so many seconds a piece of it is waited for; then the page goes live without it, and it stands there as soon as it has come; chosen)
const q = new URLSearchParams(location.search), say = document.getElementById('say'), fill = document.querySelector('#bar i');
const failed = new Set(), page = window.__page = { ready: false, error: null, steps: [], marks: [], get missing() { return [...line.missing, ...failed]; } };   // (steps: how far the start was, and after how many ms, for tools/starts.mjs; missing: files that did not come and are still asked for, parts that could not be made: empty as a rule, for tools/patchy.mjs)
const progress = (x, text) => { page.steps.push([x, performance.now()]); fill.style.width = `${Math.round(100 * x)}%`; if (text) say.textContent = text; };
{ const was = say.textContent; line.told = n => { say.textContent = n ? 'The connection is poor, still trying…' : was; }; }
if (q.has('shot')) document.body.classList.add('shot');
// LEAN: how lightly the page travels. 0: every picture in full. 1, where a finger is the first pointer (phones, tablets: little memory, small screens): the ground behind and beyond at half its size, of the buildings only the lighthouse in full, two decoders.
// One more when the system has just ended this page for its memory (Safari then opens it anew by itself; whoever leaves it or lays it aside takes the mark away): 2 has no fine grain, cracks and crystals of made rock, the photographed patches' small pictures, one point to one.
const LEAN = (() => {
  let ended = false; try { const k = 'peggys-open', on = () => sessionStorage.setItem(k, '1'), off = () => sessionStorage.removeItem(k); ended = !!sessionStorage.getItem(k); on(); addEventListener('pagehide', off); addEventListener('pageshow', on); document.addEventListener('visibilitychange', () => (document.hidden ? off() : on())); } catch { /* no storage: no mark */ }
  return q.has('light') ? +q.get('light') : (matchMedia('(pointer: coarse)').matches ? 1 : 0) + (ended ? 1 : 0);
})(); page.lean = LEAN;
try {
  const app = await createApp(q), color = a => uniform(new THREE.Color().setRGB(...a, THREE.LinearSRGBColorSpace));
  if (LEAN > 1 && !q.has('scale')) { app.resolution.most = 1; app.renderer.setPixelRatio(1); }
  const side = +(q.get('workers') ?? Math.min(LEAN ? 2 : 6, Math.max(2, (navigator.hardwareConcurrency ?? 4) >> 1))), decoders = () => new KTX2Loader().setTranscoderPath(new URL('basis/', document.baseURI).href).detectSupport(app.renderer).setWorkerLimit(side);
  const ctx = { app, place, lean: LEAN, data: 'data', ktx: {}, light: { dir: uniform(new THREE.Vector3(...place.sun.dir).normalize()), sun: color(place.light.sun), sky: color(place.light.sky), bounce: color(place.light.bounce) }, eyes: { sun: 1, day: 1 }, haze: { more: uniform(0) } };   // (eyes, haze: place/daylight.js, which alone writes them)
  Object.assign(ctx.light, createSkylight(place, ctx.light, q.get('skylight') === '0'));
  ctx.weather = createWeather(ctx);   // (clear, until somebody turns it: place/weather.js)
  ctx.rings = createRings(ctx);   // (the rings of the rain on all water; nothing of it is on the card before it rains: place/rings.js)
  Object.assign(page, { app, ctx, THREE });
  // (a picture that is on the card is not needed in the page any more: some 300 MB in all)
  const letGo = t => { for (const m of t.mipmaps) m.data = null; };
  // (trial, for the start's profile only: how long each picture took from asking for it until it was decoded; ?workers=<how many decode side by side>)
  page.pictures = []; ctx.soft = sharpen(app); ctx.near = nearby(app, ctx); page.sight = Object.keys(SIGHT).filter(shows);
  // The decoders go, with their memory, once everything is there; whoever asks for a picture later (shell/near.js) gets new ones, which go after the last.
  const light = LEAN && q.get('blocks') !== '0' ? lighter(app, 'data') : null; ctx.blocks = light?.levels ?? null; let tool = null, out = 0;   // (?blocks=0: phones, too, with the usual pictures)
  const rested = () => { if (page.whole && !out && !q.has('review')) { tool?.dispose(); tool = null; } };
  // (the first, small pictures without a fourth channel come as .webp, tools/start/make.py: a third as large; the card makes their smaller copies)
  const plain = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); const t = new THREE.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; }, isPlain = u => /\.webp(\?|$)/.test(u);
  ctx.ktx.loadAsync = async u => { if (isPlain(u)) return plain(u); const t = performance.now(); out++; try { const r = (await light?.(u)) ?? await (tool ??= decoders()).loadAsync(u); page.pictures.push([String(u).split('?')[0].split('/').slice(-2).join('/'), t, performance.now()]); r.onUpdate = letGo; return r; } finally { out--; rested(); } };
  const hide = new Set((q.get('hide') ?? '').split(','));
  // A program only needs to know its pictures' places, not the pictures: so for the first sight every picture is an empty place at once, filled when it comes, and all programs are built meanwhile, side by side. (trial: ?ahead=0, one after the other as before)
  const ahead = q.get('ahead') !== '0', fills = [], loadPicture = ctx.ktx.loadAsync; let places = ahead; if (ahead) ctx.before = fills;   // (before: whatever else has to be there before the first sight)
  ctx.ktx.loadAsync = async u => {
    if (!places) return loadPicture(u);
    if (isPlain(u)) { const t = new THREE.Texture(); t.flipY = false; t.minFilter = THREE.LinearMipmapLinearFilter; fills.push(plain(u).then(({ image }) => { t.image = image; t.needsUpdate = true; })); return t; }
    const t = new THREE.CompressedTexture([], undefined, undefined, THREE.RGBAFormat, THREE.UnsignedByteType); t.image = undefined; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    fills.push(loadPicture(u).then(({ image, mipmaps, format, type, minFilter }) => { Object.assign(t, { image, mipmaps, format, type, minFilter, onUpdate: letGo, needsUpdate: true }); })); return t;
  };
  const last = !ahead ? null : q.get('last') === 'draw' ? (app.draw(), { asked: null, done: null }) : app.ahead();   // (the last pass's own program, while there is nothing in the scene yet)
  progress(0.1);
  // Land and air side by side: both wait for files and for the decoder most of the time. (On land the made granite comes first: the photographed patches show it wherever no photograph does.)
  const done = { land: 0, air: 0 }, share = (k, x) => { done[k] = Math.max(done[k], x); progress(0.1 + 0.6 * (0.6 * done.land + 0.4 * done.air)); }, mark = k => page.marks.push([k, performance.now()]);
  const early = new Set(), soonest = p => Promise.race([p, line.given(), new Promise(ok => setTimeout(ok, PATIENCE * 1000))]);   // (nor longer than until the line has given a file up for a while: stand-ins lie there)
  const land = async () => {
    if (!hide.has('land')) askFor(`${ctx.data}/${FILE}`);
    ctx.granite = granite && !hide.has('granite') ? await granite.createGranite(ctx, { onProgress: x => share('land', 0.5 * x) }) : null; if (ctx.granite) ctx.granite.group.visible = !hide.has('land'); mark('granite');
    if (!ctx.granite) { ctx.standin = await createStandin(ctx); if (!hide.has('land')) app.scene.add(ctx.standin.group); }
    if (!hide.has('rock')) ctx.rock = await createRock(ctx, { under: ctx.granite?.under, onProgress: x => share('land', 0.5 + 0.5 * x) }); if (ctx.rock) ctx.standin?.sink(ctx.rock.cover);
    // (these forms lie in holes of the land's: for as long as one of them is missing light stand-ins lie there, and where the land beyond will be)
    if (!hide.has('land') && (ctx.filling = await createFilling(ctx, k => hide.has(k) || (ctx.rock?.meta.forms.includes(k) && hide.has('bank'))))) app.scene.add(ctx.filling.group);
    ctx.banks = []; const put = b => { if (b) { ctx.filling?.gone(b.group.name); app.scene.add(b.group); ctx.banks.push(b); if (ctx.parts?.bank) { ctx.parts.bank.push(b.group); if (LEAN < 2) b.ahead(); } } }, own = Object.create(ctx, { ktx: { value: { loadAsync: loadPicture } } });
    // (what else belongs to the first sight comes now, so that its programs are built with all others and nothing else shares the line with it)
    const edge = async () => { if (hide.has('land') || hide.has('rim') || !shows('rim')) return; const b = await createRim(own, { grass: !hide.has('tufts') }); if (b) { app.scene.add(b.group); b.cut(); ctx.rim = b; } };
    await soonest(Promise.all([edge().catch(e => console.error(e)), ...(hide.has('bank') ? [] : (ctx.rock?.meta.forms ?? []).filter(k => shows(k) && !hide.has(k)).map(k => { early.add(k); return createBank(own, k).then(put).catch(e => console.error(e)); }))]));
    mark('rock'); share('land', 1);
  };
  const air = async () => {
    ctx.sky = await createSky(ctx); ctx.sky.mesh.visible = !hide.has('sky'); mark('sky'); share('air', 0.3);
    if (!hide.has('sea')) { for (const f of ['shore.bin', 'water.json', 'water.bin', ...(light ? [] : ['foam.webp'])]) askFor(`${ctx.data}/sea/${f}`); light?.ahead(`${ctx.data}/sea/foam.webp`); }   // (side by side, while the far shore is made: 1.8 MB)
    if (!hide.has('far')) ctx.far = await createFar(ctx, ctx.sky); mark('far'); share('air', 0.5);
    if (!hide.has('sea')) ctx.sea = await createSea(ctx, ctx.sky); mark('sea'); share('air', 1);
  };
  if (q.has('serial')) { await land(); await air(); } else await Promise.all([land(), air()]);
  if (ctx.sky) { ctx.clouds = createClouds(ctx, ctx.sky); ctx.daylight = createDaylight(ctx); ctx.weather.before(ctx.daylight.ready, { idle: true, sky: true }); }
  // (the wet ground comes as a file of its own when all else is there, so the page's start stays as light as without weather; a file that fails is asked for again. Once somebody turns the weather it goes before all others)
  if (ctx.sea) { let made = null; const code = () => import('./place/soaked.js'), soaked = () => made ??= (async () => { for (let i = 0; ; i++) try { return ctx.soaked = (await (ctx.weather.goal ? line.hurried(code) : code())).createSoaked(ctx, ctx.sky, ctx.sea); } catch (e) { if (i > 2) throw e; await new Promise(ok => setTimeout(ok, 400 << i)); } })(); ctx.weather.before(async () => (await soaked()).ready(), { idle: true }); ctx.weather.before(async () => (await soaked()).come(), { file: true }); }
  ctx.exposure = createExposure(ctx);
  // (the rain in the air: made when all else is there and the page has nothing to do, at the weather's first touch, or with ?rain before the first picture)
  if (!hide.has('rain')) { ctx.weather.before(() => (ctx.drops ??= createDrops(ctx)).ready(), { idle: true }); app.onFrame(() => ctx.drops?.update()); }
  if (q.get('lift') !== '0') app.onFrame(() => { const p = app.camera.position; app.U.land.value = 2 ** (lift(p.x, -p.z, place.lift) * (1 - ctx.weather.U.thick.value)); });
  // (what tools/time.mjs leaves out in turn)
  ctx.parts = Object.fromEntries(Object.entries({ land: (ctx.granite ?? ctx.standin).group, rock: ctx.rock?.group, sky: ctx.sky.mesh, far: ctx.far?.group, sea: ctx.sea?.mesh }).filter(([, o]) => o).map(([k, o]) => [k, [o]]));
  const own = q.has('eye') || q.has('review');
  if (!own) { ctx.viewer = await createViewer(ctx); ctx.viewer.start(); if (q.has('look')) ctx.viewer.look(q.get('look'), 0.01); document.querySelectorAll('#look button').forEach(b => { if (b.dataset.look) b.onclick = () => ctx.viewer.look(b.dataset.look); });
    // (how one walks, said until the first step; the way back, once one is 5 m away)
    page.weather = weatherControl(ctx, document.getElementById('look')); sourcesWord();
    const hint = document.getElementById('hint'), home = document.getElementById('home'), lead = document.getElementById('lead'), finger = matchMedia('(pointer: coarse)').matches; hint.textContent = finger ? 'Drag to look round, tap anywhere on the land to walk there' : 'Drag to look round, click the land or use W A S D to walk, Shift for quicker'; comingWord(ctx, hint); const known = () => { hint.dataset.known = 1; if (!hint.dataset.word) hint.classList.add('off'); }; ctx.viewer.onWalk = known; for (const [id, type] of [['storm', 'input'], ['rain', 'input'], ['weatherbutton', 'click']]) document.getElementById(id)?.addEventListener(type, known);   // (whoever has found a slider needs no telling, and on a telephone the words take its room)
    // (the way to the lighthouse: led there until a key or a touch stops it; not offered to one who stands before it)
    const [e, n] = place.looks.lighthouse.to, say = { false: lead.textContent, true: 'Stop' }; let led = false, gone = false; lead.onclick = () => { ctx.viewer.lead('lighthouse'); lead.blur(); };
    home.onclick = () => { ctx.viewer.home(); home.blur(); }; app.onFrame(() => { const v = ctx.viewer, near = v.away() < 5, on = !!v.leading(); if (!gone && v.away() > 2) { gone = true; ctx.granite?.off?.().catch(e => console.error(e)); } const there = !on && Math.hypot(v.eye()[0] - e, v.eye()[2] + n) < 7; if (home.hidden !== near) home.hidden = near; if (lead.hidden !== there) lead.hidden = there; if (led !== on) { led = on; lead.textContent = say[on]; } }); }
  if (q.has('eye')) {
    const v = k => new THREE.Vector3(...q.get(k).split(',').map(Number)); app.camera.position.copy(v('eye')); app.camera.fov = +(q.get('fov') ?? 50); app.camera.updateProjectionMatrix(); app.camera.lookAt(v('at'));
  }
  if (import.meta.env.DEV && q.has('review')) { document.body.classList.add('reviewing'); const { createReview } = await import('./review/review.js'); page.review = await createReview(app, ctx, { id: q.get('review'), mode: q.get('mode') ?? 'split' }); }
  // The lighthouse from arm's length, and our own sticker beside its plaque: from the moment the lighthouse stands there, whatever else is still to come. Both ask for their files when one comes near, before all others (shared/line.js).
  const closely = () => { if (!ctx.lighthouse?.walls || hide.has('close')) return; ctx.close = createClose(ctx, ctx.sky, ctx.lighthouse); if (!hide.has('sticker')) { ctx.sticker = createSticker(ctx, ctx.sky); if (ctx.viewer) createLink(ctx, ctx.sticker); } };
  // what comes after the first picture, in the order in which it is missed most: the buildings' shapes with small pictures (till then they are not there at all) beside the rock's full pictures;
  // then the made granite's, from the feet outwards, what lies behind the opening view last; the buildings' full pictures beside those. Each is put on the card between two pictures (a still waits for all).
  // Each part stands for itself: one that cannot be made is named in page.missing and no other one minds. after(): the order, which holds only as long as nothing has failed again and again.
  const part = (name, make) => (async () => make())().catch(e => { console.error(e); failed.add(name); }), after = p => Promise.race([p, line.given()]);
  // (once the page is alive, not before: until then the rock's full pictures have the line)
  let alive; const live = new Promise(ok => { alive = () => { line.most = Math.min(line.most, 4); line.first = /\/lighthouse\/(lighthouse\.|colour-small)/; ok(); }; });   // (the lighthouse is what one misses first, and whoever goes there at once finds it: its shape and small picture, 2 MB, before all others)
  const rest = () => {
    const names = [...place.buildings, ...(q.get('also')?.split(',') ?? [])].filter(name => !hide.has(name)), built = [], on = k => !hide.has(k), stands = async (b, name) => { await app.prepare(b.group); app.scene.add(b.group); ctx.parts[name] = [b.group]; page.marks.push([name, performance.now()]); };
    const rim = async () => { if (!on('land') || !on('rim')) return; const b = ctx.rim ?? await createRim(ctx, { grass: on('tufts') }); if (!b) return; if (!ctx.rim) { await app.prepare(b.group); app.scene.add(b.group); b.cut(); } b.ahead(); ctx.rim = b; ctx.parts.rim = [b.group]; if (b.tufts) ctx.parts.tufts = [b.tufts.group]; };
    const beyond = async () => { if (!on('land') || !on('beyond')) return; const b = await createBeyond(ctx); if (!b) return; await app.prepare(b.group); ctx.filling?.gone('beyond'); app.scene.add(b.group); ctx.beyond = b; ctx.parts.beyond = [b.group]; };
    const edge = part('rim', rim), afar = after(edge).then(() => part('beyond', beyond)), sight = Promise.all([shows('rim') && edge, shows('beyond') && afar]);
    const building = async name => { const b = await createBuilding(ctx, ctx.sky, name); if (!b) return; await app.prepare(b.group); ctx.filling?.gone(name); app.scene.add(b.group); ctx[name] = b; ctx.parts[name] = [b.group]; built.push(b); if (name === 'lighthouse') closely(); };
    const shapes = async () => { await after(sight); await live; const all = []; for (const name of names) { if (name !== 'lighthouse') await after(afar); const p = part(name, () => building(name)); all.push(p); await after(p); } await Promise.all(all); page.marks.push(['buildings', performance.now()]); };
    ctx.viewer?.more();   // (first of all where one may walk: half a megabyte)
    const rock = part('rock whole', () => (LEAN > 1 ? null : ctx.rock?.refine())).then(() => { page.marks.push(['rock whole', performance.now()]); });
    const heap = async () => { if (!on('stones')) return; const s = await createStones(ctx); if (!s) return; ctx.stones = s; await stands(s, 'stones'); };
    const still = async () => { if (!on('pools') || !on('land')) return; const p = await createPools(ctx, ctx.sky, ctx.sea); if (!p) return; await app.prepare(p.group); if (on('rain')) { ctx.weather.before(p.rain, { idle: true }); if (ctx.weather.goal) await ctx.weather.ready(); } ctx.pools = p; await stands(p, 'pools'); };
    const form = async () => {
      if (!on('bank')) return; ctx.parts.bank = ctx.banks.map(b => b.group); if (LEAN < 2) for (const b of ctx.banks) b.ahead(); const all = [];
      for (const name of ctx.rock?.meta.forms ?? []) { if (hide.has(name) || early.has(name)) continue; const p = part(name, async () => { const b = await createBank(ctx, name); if (!b) return; await app.prepare(b.group); ctx.filling?.gone(name); app.scene.add(b.group); ctx.banks.push(b); ctx.parts.bank.push(b.group); if (LEAN < 2) b.ahead(); }); all.push(p); await after(p); }
      await Promise.all(all); page.marks.push(['bank', performance.now()]);
    };
    const turf = async () => { if (!on('grass') || !on('land')) return; const g = await createGrass(ctx); if (!g) return; ctx.grass = g; await stands(g, 'grass'); }, underfoot = async () => { if (!on('turf') || !on('land')) return; const t = await createTurf(ctx); if (!t) return; ctx.turf = t; await stands(t, 'turf'); };
    const forms = part('bank', form), grass = after(forms).then(() => part('grass', turf)), sods = after(grass).then(() => part('turf', underfoot)), all = [part('buildings', shapes), part('stones', heap), forms, grass, sods, part('pools', still)];
    // (once everything stands there: the cracks that cannot be seen from the spot and the ground behind twice as fine, 5 MB, for whoever walks off; the cracks within 12 m came with the first picture)
    const stand = Promise.all(all), ahead = after(stand).then(() => part('ground ahead', () => ctx.granite?.ahead?.())), walk = part('walk', () => ctx.viewer?.more());
    const full = after(Promise.all([rock, stand, walk])).then(() => Promise.all([part('ground whole', () => ctx.granite?.more?.()), part('buildings whole', async () => { await stand; for (const b of built) if (!LEAN || (LEAN === 1 && b === ctx.lighthouse)) await b.refine(); })]));
    return { rock, sight, all: Promise.all([edge, afar, rock, stand, walk, ahead, full]).then(() => { page.whole = true; rested(); }) };
  };
  // (all that is in the scene is drawn once, in view or not: so its programs are built and its pictures stand on the card before the viewer turns to it)
  if (ahead) { places = false; const n = () => page.marks.push(['programs', performance.now()]), m = () => page.marks.push(['pictures', performance.now()]); await last.asked; await Promise.all([app.prepare(app.scene).then(n), last.done, Promise.all(fills).then(m)]); }
  if (ctx.weather.goal) await ctx.weather.ready();   // (?rain=)
  await ctx.sea?.begun; progress(0.7); const culled = []; app.scene.traverse(o => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } }); await app.frame(); for (const o of culled) o.frustumCulled = true;
  const drawn = () => app.renderer.backend.device.queue.onSubmittedWorkDone(); await drawn(); progress(0.95); const coming = rest(), seen = part('sky as seen', () => ctx.sky.show(q.has('shot')));
  if (q.has('shot')) { alive(); await coming.all; await seen; await app.frame(); await ctx.exposure.settle(); await app.frame(); await drawn(); }
  // (under the still the view waits for the rock's full pictures, so that nothing loses its sharpness when it comes alive: .4 s at most (chosen), not at all where the first pictures took more than 1.2 s to come (17 MB don't come in .4 s there; chosen), or until somebody touches it. The small ones hold every pattern already, only softer)
  else { await soonest(coming.sight); if (document.body.classList.contains('still')) await Promise.race([Promise.resolve(coming.rock).catch(() => {}), new Promise(ok => setTimeout(ok, (page.marks.find(m => m[0] === 'pictures')?.[1] ?? 1e9) < 1200 ? 400 : 0)), new Promise(ok => { for (const k of ['pointerdown', 'wheel', 'keydown']) addEventListener(k, ok, { once: true }); })]); }
  progress(1); alive();
  ctx.viewer?.take(window.__held); document.body.classList.remove('loading'); setTimeout(() => document.getElementById('first')?.remove(), 1500); app.start(); page.ready = true;
} catch (e) {
  console.error(e); page.error = String(e?.message ?? e); const d = document.createElement('div'); d.id = 'err'; d.textContent = e?.say ?? `This browser could not draw this place. It opens in a current Chrome or Edge. (${page.error.slice(0, 200)})`; document.body.append(d);
}
