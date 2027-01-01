// node tools/serve.mjs <built page: vite's outDir> <data folder>: the built page with its data on one address of this machine alone (PORT, 4906), for a preview or a test of what a visitor loads.
//   Code, meshes and lists go out compressed (brotli, kept in memory: the quick way at once, then, one after another and off this thread, the tightest, a tenth less); the pictures are compressed already. What carries a version in its name or address is kept by the browser, all else is asked for again.
import { createServer } from 'node:http';
import { createReadStream, statSync, readFileSync } from 'node:fs';
import { resolve, extname, normalize } from 'node:path';
import { brotliCompress, constants } from 'node:zlib';
import { promisify } from 'node:util';
const [site, data] = process.argv.slice(2).map(p => resolve(p)), port = +(process.env.PORT ?? 4906), pack = promisify(brotliCompress), held = new Map(); if (!site || !data) { console.error('node tools/serve.mjs <built page> <data>'); process.exit(2); }
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' }, SMALLER = new Set(['.html', '.txt', '.js', '.css', '.json', '.wasm', '.bin']);
const tight = (f, quality) => { const raw = readFileSync(f); return pack(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: quality, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }); }; let better = Promise.resolve();
createServer(async (req, res) => {
  const end = (code, head = {}, body) => { res.writeHead(code, { 'X-Content-Type-Options': 'nosniff', ...head }); res.end(body); };
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') return end(405);
    const [path, query] = req.url.split('?'), p = normalize('/' + decodeURIComponent(path)), inData = p.startsWith('/data/'), root = inData ? data : site, f = resolve(root, '.' + (inData ? p.slice(5) : p === '/' ? '/index.html' : p)); if (!f.startsWith(root + '/')) return end(404);
    let s; try { s = statSync(f); } catch { return end(404); } if (!s.isFile()) return end(404);
    const kind = extname(f), tag = `"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}"`, kept = p.startsWith('/code/') || (inData && query), head = { 'Content-Type': TYPE[kind] ?? 'application/octet-stream', ETag: tag, 'Cache-Control': kept ? 'public, max-age=31536000, immutable' : 'no-cache', Vary: 'Accept-Encoding' };
    if (req.headers['if-none-match'] === tag) return end(304, head);
    if (SMALLER.has(kind) && /\bbr\b/.test(req.headers['accept-encoding'] ?? '')) {
      const key = f + tag; if (!held.has(key)) { held.set(key, tight(f, 6)); better = better.then(() => tight(f, 11)).then(b => held.set(key, b)).catch(() => {}); } const b = await held.get(key);
      return end(200, { ...head, 'Content-Encoding': 'br', 'Content-Length': b.length }, req.method === 'HEAD' ? undefined : b);
    }
    // (a file that broke off is gone on with from there: shared/line.js)
    const from = +(req.headers.range?.match(/^bytes=(\d+)-$/)?.[1] ?? 0), on = from > 0 && from < s.size && (req.headers['if-range'] ?? tag) === tag;
    res.writeHead(on ? 206 : 200, { ...head, 'Accept-Ranges': 'bytes', 'Content-Length': s.size - (on ? from : 0), ...(on ? { 'Content-Range': `bytes ${from}-${s.size - 1}/${s.size}` } : {}) }); if (req.method === 'HEAD') return res.end(); createReadStream(f, { start: on ? from : 0 }).on('error', () => res.destroy()).pipe(res);
  } catch (e) { if (!res.headersSent) end(500); else res.destroy(); console.error(e); }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`));
