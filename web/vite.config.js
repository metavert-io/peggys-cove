import { defineConfig } from 'vite';
import { resolve, extname, normalize } from 'node:path';
import { readFileSync, createReadStream, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkEngine } from '../tools/engine.mjs';

// Daedala comes from DAEDALA_DIR (absolute, or relative to this repository's root), a Daedala checkout; else node_modules/daedala. Either way there is one copy of three,
// the page's, which Daedala's solvers must build their nodes with.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
checkEngine();   // (stops with a word when it is older than daedala.json asks for)
const DAEDALA_DIR = process.env.DAEDALA_DIR ? resolve(ROOT, process.env.DAEDALA_DIR) : null;
const daedalaDir = DAEDALA_DIR && {
  name: 'daedala-dir', enforce: 'pre',
  resolveId(id) {
    if (id !== 'daedala' && !id.startsWith('daedala/')) return null;
    const t = JSON.parse(readFileSync(resolve(DAEDALA_DIR, 'package.json'), 'utf8')).exports[id === 'daedala' ? '.' : './' + id.slice(8)];
    if (!t) throw new Error(`daedala has no export for ${id} (in ${DAEDALA_DIR})`);
    return resolve(DAEDALA_DIR, typeof t === 'string' ? t : t.default);
  },
};
// The review's photographs, from local/review on this machine, to the development server alone: they are never part of a build (the folder is git-ignored and outside web/).
const REVIEW = resolve(ROOT, 'local/review');
const review = {
  name: 'review-photos', apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/review/', (req, res, next) => {
      const f = resolve(REVIEW, '.' + normalize('/' + decodeURIComponent((req.url ?? '').split('?')[0])));
      if (!f.startsWith(REVIEW + '/')) return next();
      try { const n = statSync(f).size; res.writeHead(200, { 'Content-Type': { '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' }[extname(f)] ?? 'application/octet-stream', 'Content-Length': n, 'Cache-Control': 'no-store' }); createReadStream(f).pipe(res); } catch { res.writeHead(404); res.end(); }
    });
  },
};
// The decoder of the rock's compressed pictures (three's copy of Basis Universal), beside the page as basis/ in development and in the build.
const BASIS = resolve(ROOT, 'node_modules/three/examples/jsm/libs/basis'), decoder = ['basis_transcoder.js', 'basis_transcoder.wasm'];
const basis = {
  name: 'basis-decoder',
  configureServer(server) { server.middlewares.use('/basis/', (req, res, next) => { const f = (req.url ?? '').split('?')[0].slice(1); if (!decoder.includes(f)) return next(); res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'application/wasm' }); res.end(readFileSync(resolve(BASIS, f))); }); },
  generateBundle() { for (const f of decoder) this.emitFile({ type: 'asset', fileName: `basis/${f}`, source: readFileSync(resolve(BASIS, f)) }); this.emitFile({ type: 'asset', fileName: 'licences.txt', source: readFileSync(resolve(ROOT, 'web/licences.txt')) }); },   // (and the licences of the code the page is built of, which building strips from it; shell/credits.js leads there)
};
const port = +(process.env.PORT || 4905), previewPort = +(process.env.PREVIEW_PORT || 4906);
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  appType: 'mpa',   // (a file that is not there is a 404, not the page)
  base: './',
  cacheDir: resolve(ROOT, 'local/vite-cache'),
  plugins: [review, basis, ...(daedalaDir ? [daedalaDir] : [])],
  // ('three' itself is three/webgpu, which holds the whole core: the addons' imports of 'three' would load a second copy)
  resolve: { dedupe: ['three'], alias: [{ find: /^three$/, replacement: 'three/webgpu' }] },
  server: { host: '127.0.0.1', port, strictPort: true, watch: { ignored: ['**/public/data/**', '**/public/assets/**', '**/local/**'] }, ...(DAEDALA_DIR ? { fs: { allow: [ROOT, DAEDALA_DIR] } } : {}) },
  preview: { host: '127.0.0.1', port: previewPort, strictPort: true },
  // (the code alone; the data is linked beside it, not copied)
  build: { target: 'esnext', chunkSizeWarningLimit: 8000, outDir: 'dist', emptyOutDir: true, assetsDir: 'code', copyPublicDir: false, reportCompressedSize: false },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['daedala'] },
});
