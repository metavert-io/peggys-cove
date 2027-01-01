// Phones and tablets keep their pictures in larger blocks of points (ASTC: 6 x 6, some 5 x 5), 3.6 bits a point on the card instead of 8: the same pictures, as sharp, a little less exact in each block (tools/lean.py makes them and lists them in data/lean.json).
//   const light = lighter(app, 'data');   await light.levels(url) -> { size, mipmaps }, for a picture that is made up here, like the foam's; ahead(url): asks for it now, levels() has it then
//   await light(url) -> texture, or null where there is no such picture or the card can't read them: then the usual one is loaded
import * as THREE from 'three/webgpu';
const FORMAT = { 4: THREE.RGBA_ASTC_4x4_Format, 5: THREE.RGBA_ASTC_5x5_Format, 6: THREE.RGBA_ASTC_6x6_Format };
export function lighter(app, data) {
  if (!app.renderer.backend.device?.features.has('texture-compression-astc')) return null;
  const list = fetch(`${data}/lean.json`).then(r => (r.ok ? r.json() : null), () => null).then(l => l?.files ?? {});
  const asked = new Map(), levels = url => { const p = asked.get(url) ?? fresh(url); asked.delete(url); return p; }, ahead = url => { const p = fresh(url); p.catch(() => {}); asked.set(url, p); };
  const fresh = async url => {
    const m = (await list)[String(url).split('?')[0].replace(`${data}/`, '')]; if (!m) return null;
    const r = await fetch(`${data}/${m.file}?${m.bytes}`); if (!r.ok) return null;
    const raw = await new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(), [w, h] = m.size, B = m.block, mipmaps = []; let at = 0;
    for (let l = 0; l < m.levels; l++) { const width = Math.max(1, w >> l), height = Math.max(1, h >> l), n = Math.ceil(width / B) * Math.ceil(height / B) * 16; mipmaps.push({ data: new Uint8Array(raw, at, n), width, height }); at += n; }
    if (at !== raw.byteLength) throw new Error(`${m.file}: ${raw.byteLength} bytes for ${at}`);
    return { m, mipmaps };
  };
  const light = async url => {
    const l = await levels(url); if (!l) return null; const { m, mipmaps } = l, [w, h] = m.size;
    const t = new THREE.CompressedTexture(mipmaps, w, h, FORMAT[m.block], THREE.UnsignedByteType); t.colorSpace = m.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.minFilter = m.levels > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  };
  return Object.assign(light, { levels, ahead });
}
