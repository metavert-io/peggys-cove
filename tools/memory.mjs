// What a page keeps on the graphics card, counted from outside: every picture (texture) and buffer it makes and has not given back.
//   count   to be run in the page before anything of its own: __card() -> { textures, texturesMB, buffers, buffersMB, largest: [[label, format, size, MB]], shapes: [[label, MB]] }   (the n largest, 12 unless said)
// Counted by format, size, smaller steps and samples; what the browser itself keeps, the canvas among it, is not in it.
export const count = () => {
  const proto = window.GPUDevice?.prototype; if (!proto) return;
  const kept = { texture: new Map(), buffer: new Map() }, MB = n => n / 1e6;
  // bytes a block, and the block's width and height
  const block = f => {
    let m; if (/^(bc1|bc4)-/.test(f) || /^etc2-rgb8(a1)?unorm/.test(f) || /^eac-r11/.test(f)) return [8, 4, 4]; if (/^(bc|etc2|eac)/.test(f)) return [16, 4, 4]; if ((m = f.match(/^astc-(\d+)x(\d+)/))) return [16, +m[1], +m[2]];
    if (f === 'stencil8') return [1, 1, 1]; if (f === 'depth16unorm') return [2, 1, 1]; if (f === 'depth24plus-stencil8' || f === 'depth32float-stencil8') return [8, 1, 1]; if (/^depth/.test(f) || /^rgb10a2|^rg11b10|^rgb9e5/.test(f)) return [4, 1, 1];
    m = f.match(/^(rgba|bgra|rg|r)(8|16|32)/); return m ? [m[1].length * +m[2] / 8, 1, 1] : [4, 1, 1];
  };
  const bytes = d => { const [n, bw, bh] = block(d.format), s = d.size, [w, h, z] = Symbol.iterator in Object(s) ? [s[0], s[1] ?? 1, s[2] ?? 1] : [s.width, s.height ?? 1, s.depthOrArrayLayers ?? 1]; let sum = 0; for (let l = 0; l < (d.mipLevelCount ?? 1); l++) sum += Math.ceil(Math.max(w >> l, 1) / bw) * Math.ceil(Math.max(h >> l, 1) / bh) * n * (d.dimension === '3d' ? Math.max(z >> l, 1) : z); return [sum * (d.sampleCount ?? 1), `${w} x ${h}${z > 1 ? ` x ${z}` : ''}`]; };
  let id = 0; const watch = (kind, make, Thing, weigh) => {
    const was = proto[make]; proto[make] = function (d) { const o = was.call(this, d), [n, size] = weigh(d); o.__kept = ++id; kept[kind].set(id, { it: new WeakRef(o), n, label: d.label ?? '', format: d.format ?? '', size }); return o; };
    const give = Thing.prototype.destroy; Thing.prototype.destroy = function () { kept[kind].delete(this.__kept); return give.call(this); };
  };
  watch('texture', 'createTexture', window.GPUTexture, bytes); watch('buffer', 'createBuffer', window.GPUBuffer, d => [d.size, `${d.size}`]);
  window.__card = (n = 12) => { const list = k => [...kept[k].values()].filter(e => e.it.deref()), sum = l => MB(l.reduce((s, e) => s + e.n, 0)), t = list('texture'), b = list('buffer'); return { textures: t.length, texturesMB: sum(t), buffers: b.length, buffersMB: sum(b), largest: t.sort((x, y) => y.n - x.n).slice(0, n).map(e => [e.label, e.format, e.size, +MB(e.n).toFixed(1)]), shapes: b.sort((x, y) => y.n - x.n).slice(0, n).map(e => [e.label, +MB(e.n).toFixed(1)]) }; };
};
