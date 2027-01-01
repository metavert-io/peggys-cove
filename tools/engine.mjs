// Which Daedala this is made with, and whether it is new enough for daedala.json ("daedala": ">=x.y.z"). An older one gives no error by itself: it takes the same calls and may quietly compute a worse sea. So the tools (register.mjs), the server and the build (web/vite.config.js) stop here and say so.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), json = f => JSON.parse(readFileSync(f, 'utf8')), parts = v => v.split('-')[0].split('.').map(Number);
/** Is version `a` older than `b`? ("0.1.6-rc.1" comes before "0.1.6") */
export const older = (a, b) => { const p = parts(a), q = parts(b), i = [0, 1, 2].find(k => p[k] !== q[k]); return i === undefined ? a.includes('-') && !b.includes('-') : p[i] < q[i]; };
export const engine = (dir = process.env.DAEDALA_DIR ? resolve(ROOT, process.env.DAEDALA_DIR) : resolve(ROOT, 'node_modules/daedala')) => ({ dir, version: json(resolve(dir, 'package.json')).version, asked: json(resolve(ROOT, 'daedala.json')).daedala.replace(/^>=\s*/, '') });
export function checkEngine(e = engine()) {
  if (older(e.version, e.asked)) throw new Error(`Daedala ${e.version} in ${e.dir} is too old: daedala.json asks for ${e.asked} or newer. Install that one (npm install daedala@${e.asked}) or point DAEDALA_DIR to a checkout of it.`); return e;
}
