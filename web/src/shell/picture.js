// Pictures the browser unpacks itself (webp, png), as three.js' TextureLoader brings them, but over the page's own line (shared/line.js), which asks again for what is dropped: an <img> does not.
import * as THREE from 'three/webgpu';
export async function loadPicture(url, how) {
  const r = await fetch(url, how); if (!r.ok) throw new Error(`${url}: ${r.status}`); const at = URL.createObjectURL(await r.blob());
  try { return await new THREE.TextureLoader().loadAsync(at); } finally { URL.revokeObjectURL(at); }
}
