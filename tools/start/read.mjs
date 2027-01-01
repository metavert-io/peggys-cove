// node --import ./tools/register.mjs tools/start/read.mjs <data>: what the page itself reads (unpack in place/granite.js, lists in place/bank.js) from the maps of the cracks and the forms, as they are and as tools/start/make.py packs them: every cell that holds a crack, every corner of every triangle has to have the same numbers. Exit code 1 where one differs
import { readFileSync } from 'node:fs'; import { inflateRawSync } from 'node:zlib'; import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { unpack } from '../../web/src/place/granite.js'; import { lists } from '../../web/src/place/bank.js';
const dir = process.argv[2] + '/granite/', map = JSON.parse(readFileSync(dir + 'granite.json')).maps.cracks, said = []; let bad = 0;
globalThis.fetch = async f => ({ arrayBuffer: async () => new Uint8Array(readFileSync(f)).buffer }); globalThis.Worker = undefined;   // (files, and no worker: the page's code as it stands does the rest)
for (const m of [map, map.small]) {
  const [w, h] = m.size, [a, b] = await Promise.all([unpack(dir + m.file, w, h), unpack(dir + m.coded.file, w, h, true)]); let cells = 0, wrong = Math.abs(a.length - b.length);
  // (both hold only the squares with a crack, in the same order; in a cell without one, share 0, nobody reads the numbers)
  for (let i = 2 * 2048 * a[1]; i < a.length; i += 2) if (a[i + 1] >>> 16 & 255) { cells++; if (a[i] !== b[i] || a[i + 1] !== b[i + 1]) wrong++; }
  for (let i = 0; i < 2 * 2048 * a[1]; i++) if (a[i] !== b[i]) wrong++;   // (which square stands where)
  bad += wrong; said.push(`${m.file}: ${cells} cells, ${wrong} wrong`);
}
// the forms: the same triangles, corner for corner, all four lists; only their order may differ
await MeshoptDecoder.ready; const forms = JSON.parse(readFileSync(process.argv[2] + '/rock/rock.json')).forms; let all = 0, miss = 0;
for (const name of forms) {
  const d = `${process.argv[2]}/${name}/`, M = JSON.parse(readFileSync(`${d}${name}.json`)), sum = (f, C) => {
    const b = inflateRawSync(readFileSync(d + f)), { corners, triangles: T } = lists(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), M, C), S = new Map(), key = v => { let s = ''; for (const [, a, k] of corners) for (let i = 0; i < k; i++) s += String.fromCharCode(a[v * k + i] & 65535); return s; };
    for (let i = 0; i < T.length; i += 3) { const [a, b, c] = [key(T[i]), key(T[i + 1]), key(T[i + 2])], k = [a + b + c, b + c + a, c + a + b].sort()[0]; S.set(k, (S.get(k) ?? 0) + 1); } return S;
  };
  const a = sum(M.file, null), b = sum(M.coded.file, M.coded); all += M.indices / 3; for (const [k, v] of a) miss += Math.abs(v - (b.get(k) ?? 0)); for (const [k, v] of b) if (!a.has(k)) miss += v;
}
bad += miss; said.push(`${forms.length} forms: ${all} triangles, ${miss} wrong`);
console.log(said.join('; ')); process.exit(bad ? 1 : 0);
