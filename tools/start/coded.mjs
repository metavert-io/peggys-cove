// node tools/start/coded.mjs <data> [form ...]: the forms' shapes (place/bank.js) once more, coded: <form>.m.bin = deflate-raw of the corners' four lists (places, bearings, places in the picture, `given`) and the triangles, each as meshoptimizer codes it.
//   The same corners and triangles, only numbered in the order in which they are drawn. <form>.json then has coded: { file, at: [[from, bytes] x 5], of }. MESHOPT: the module of the meshoptimizer package
import { readFileSync, writeFileSync } from 'node:fs'; import { inflateRawSync, deflateRawSync } from 'node:zlib'; import { pathToFileURL } from 'node:url';
const { MeshoptEncoder: E, MeshoptDecoder: D } = await import(pathToFileURL(process.env.MESHOPT).href); await Promise.all([E.ready, D.ready]);
const data = process.argv[2], BY = [8, 4, 4, 4]; let now = 0, was = 0;
for (const name of process.argv[3] ? process.argv.slice(3) : JSON.parse(readFileSync(`${data}/rock/rock.json`)).forms) {
  const p = `${data}/${name}/${name}.json`, text = readFileSync(p, 'utf8'), M = JSON.parse(text), file = readFileSync(`${data}/${name}/${M.file}`), raw = inflateRawSync(file), n = M.vertices, I = new Uint32Array(raw.buffer.slice(raw.byteOffset + M.at[4], raw.byteOffset + M.at[4] + 4 * M.indices));
  // (a corner that no triangle has takes no part; the count then falls)
  const J = I.slice(), [to, many] = E.reorderMesh(J, true, true), lists = BY.map((s, k) => { const a = new Uint8Array(many * s); for (let v = 0; v < n; v++) if (to[v] !== 0xffffffff) a.set(raw.subarray(M.at[k] + v * s, M.at[k] + v * s + s), to[v] * s); return a; });
  const parts = [...lists.map((a, k) => E.encodeVertexBuffer(a, many, BY[k])), E.encodeIndexBuffer(new Uint8Array(J.buffer), J.length, 4)], at = []; let o = 0; for (const b of parts) { at.push([o, b.length]); o += b.length; }
  // (read back: the same triangles, corner for corner)
  const back = new Uint32Array(J.length); D.decodeIndexBuffer(new Uint8Array(back.buffer), back.length, 4, parts[4]); const key = (A, l, base) => { const S = []; for (let i = 0; i < A.length; i += 3) { const c = [0, 1, 2].map(j => BY.map((s, k) => Buffer.from(l[k].buffer, l[k].byteOffset + (base ? base[k] : 0) + A[i + j] * s, s).toString('latin1')).join('')), m = [0, 1, 2].map(j => c[j] + c[(j + 1) % 3] + c[(j + 2) % 3]).sort(); S.push(m[0]); } return S.sort().join('|'); };
  const read = BY.map((s, k) => { const a = new Uint8Array(many * s); D.decodeVertexBuffer(a, many, s, parts[k]); return a; }); if (key(back, read) !== key(I, BY.map(() => raw), M.at)) throw new Error(`${name}: not the same triangles`);
  const out = deflateRawSync(Buffer.concat(parts), { level: 9 }), f = M.file.replace('.bin', '.m.bin'); writeFileSync(`${data}/${name}/${f}`, out); M.coded = { file: f, bytes: out.length, vertices: many, at, of: `${M.made}/${file.length}` }; writeFileSync(p, JSON.stringify(M, null, text.trim().includes('\n') ? 1 : 0)); now += out.length; was += file.length;
  console.log(`${(name + '/' + f).padEnd(36)}${(out.length / 1e3).toFixed(0).padStart(7)} KB of ${(file.length / 1e3).toFixed(0)}`);
}
console.log(`forms ${(now / 1e6).toFixed(2)} MB of ${(was / 1e6).toFixed(2)}`);
