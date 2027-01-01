// The shader programs a page makes, listened to from outside: how much room their module-wide (private) variables take. WebGPU allows LIMIT bytes in one program; Chrome lets more pass, Safari does not.
//   listen     to be run in the page before anything of its own: __programs [{ label, code }], __said (every error of a shader or of the card)
//   largest(programs)  [{ label, bytes }], the largest first
export const LIMIT = 8192;
export const listen = () => {
  const seen = window.__programs = [], said = window.__said = [], proto = window.GPUDevice?.prototype; if (!proto) return;
  const make = proto.createShaderModule;
  proto.createShaderModule = function (d) { const m = make.call(this, d); seen.push({ label: d.label ?? '', code: d.code }); m.getCompilationInfo?.().then(i => { for (const e of i.messages) if (e.type === 'error') said.push(`${d.label ?? 'a program'}: ${e.message}`); }).catch(() => {}); return m; };
  const ask = window.GPUAdapter.prototype.requestDevice; window.GPUAdapter.prototype.requestDevice = async function (...a) { const v = await ask.apply(this, a); v.addEventListener('uncapturederror', e => said.push(e.error.message)); v.lost.then(e => { if (e.reason !== 'destroyed') said.push(`the card was lost: ${e.message}`); }); return v; };
};
/** Bytes a program's module-wide (private) variables take, by WGSL's rules of size and alignment. */
export function privateBytes(code) {
  const structs = {}, up = (n, a) => Math.ceil(n / a) * a, plain = code.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const split = s => { const o = []; let d = 0, w = ''; for (const c of s) { if (c === '<' || c === '(') d++; if (c === '>' || c === ')') d--; if (c === ',' && !d) { o.push(w); w = ''; } else w += c; } if (w.trim()) o.push(w); return o.map(x => x.trim()); };
  const shape = t => {
    t = t.replace(/\s+/g, ''); let m; if (/^(f32|i32|u32|bool)$/.test(t)) return [4, 4]; if (t === 'f16') return [2, 2];
    if ((m = t.match(/^vec([234])(?:<(\w+)>|([fiuh]))$/))) { const e = m[2] === 'f16' || m[3] === 'h' ? 2 : 4, n = +m[1]; return [n * e, (n === 3 ? 4 : n) * e]; }
    if ((m = t.match(/^mat([234])x([234])(?:<\w+>|f)$/))) { const r = +m[2], a = (r === 3 ? 4 : r) * 4; return [+m[1] * a, a]; }
    if ((m = t.match(/^array<(.*)>$/))) { const [e, n] = split(m[1]), [s, a] = shape(e); return [up(s, a) * parseInt(n ?? '1', 10), a]; }
    if (structs[t]) return structs[t]; return [16, 16];
  };
  for (const m of plain.matchAll(/struct\s+(\w+)\s*\{([^}]*)\}/g)) { let n = 0, big = 4; for (const f of split(m[2])) { const t = f.replace(/@\w+(\([^)]*\))?/g, '').split(':').slice(1).join(':').trim(); if (!t) continue; const [s, a] = shape(t); n = up(n, a) + s; big = Math.max(big, a); } structs[m[1]] = [up(n, big), big]; }
  let sum = 0; for (const m of plain.matchAll(/var\s*<\s*private\s*>\s*\w+\s*:\s*([^;=]+)/g)) { const [s, a] = shape(m[1].trim()); sum = up(sum, a) + s; } return sum;
}
export const largest = programs => programs.map(p => ({ label: p.label, bytes: privateBytes(p.code) })).sort((a, z) => z.bytes - a.bytes);
