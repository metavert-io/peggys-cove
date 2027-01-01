// What a walker sees everywhere: BASE=<address> node tools/grid.mjs <places.json: [[east, north], ...]> <out folder> [first] [last]
//   From every place, 1.45 m over the rock as the walking map says, eight small pictures (north, north-east, ... north-west; 62 degrees high, looking down by 14), one row a place, ROWS places a sheet: <first number>.jpg.
//   LIMIT: seconds after which it stops (150); it says how far it came. DIRS=<bearings>, PITCH, FOV, W, H.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { open } from './browser.mjs';
const [list, out, a = 0, b = 1e9] = process.argv.slice(2), P = JSON.parse(readFileSync(list)), N = k => +(process.env[k[0]] ?? k[1]), W = N(['W', 320]), H = N(['H', 213]), ROWS = N(['ROWS', 12]), LIMIT = N(['LIMIT', 150]) * 1000, dirs = (process.env.DIRS ?? '0,45,90,135,180,225,270,315').split(',').map(Number), at = Date.now(); mkdirSync(out, { recursive: true });
const { page, close } = await open(`?shot&scale=1&${process.env.QUERY ?? 'eye=27.2,5,-31.6&at=20,4,-32'}`, { width: W, height: H, quiet: true });
await page.evaluate(async ({ W, H, ROWS, n, fov }) => {
  const { app, ctx } = window.__page, meta = await fetch('data/walk/walk.json').then(r => r.json()), raw = await fetch('data/walk/' + meta.file).then(r => r.arrayBuffer()), { floor } = await (await import('/src/place/way.js')).unpack(meta, raw);
  const s = document.createElement('canvas'); s.width = W * n; s.height = H * ROWS; const g = s.getContext('2d');
  app.renderer.setAnimationLoop(null); app.camera.fov = fov; app.camera.updateProjectionMatrix();
  window.__sheet = async (rows, dirs, pitch) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, s.width, s.height); const r = Math.PI / 180;
    for (const [j, [k, e, no]] of rows.entries()) { const y = floor(e, -no) + 1.45; for (const [i, d] of dirs.entries()) { app.camera.position.set(e, y, -no); app.camera.lookAt(e + Math.sin(d * r) * Math.cos(pitch * r), y + Math.sin(pitch * r), -no - Math.cos(d * r) * Math.cos(pitch * r)); app.renderer._nodes.nodeFrame.update(); await app.frame(performance.now(), 0); g.drawImage(app.renderer.domElement, i * W, j * H, W, H); }
      g.fillStyle = '#ff0'; g.font = '13px sans-serif'; g.fillText(`${k}  E ${e} N ${no}`, 4, j * H + 14); }
    const blob = await new Promise(ok => s.toBlob(ok, 'image/jpeg', 0.85)), u = new Uint8Array(await blob.arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t);
  };
}, { W, H, ROWS, n: dirs.length, fov: N(['FOV', 62]) });
let k = +a; for (; k < Math.min(+b, P.length) && Date.now() - at < LIMIT; k += ROWS) writeFileSync(`${out}/${String(k).padStart(5, '0')}.jpg`, Buffer.from(await page.evaluate(([r, d, p]) => window.__sheet(r, d, p), [P.slice(k, k + ROWS).map((p, i) => [k + i, ...p]), dirs, N(['PITCH', -14])]), 'base64'));
console.log(`places ${a} to ${Math.min(k, P.length) - 1} of ${P.length}, ${((Date.now() - at) / 1000).toFixed(0)} s`); await close();
