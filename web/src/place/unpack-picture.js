// Beside the page (a worker, made from this very text by place/close.js, so that it is no file of its own that could be missing): unpacks a picture and makes its smaller copies, down to a point. What comes back is in strips, short enough that each goes onto the card within a picture's time.
export function unpacking() {
  const STRIP = 1 << 18;   // (points a strip at most)
  onmessage = async ({ data: { id, file } }) => {
    try {
      const keep = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }; let b = await createImageBitmap(file, keep); const { width, height } = b; postMessage({ id, width, height });
      for (let level = 0; ; level++) {
        const w = b.width, h = b.height, rows = Math.max(1, Math.min(h, Math.floor(STRIP / w)));
        for (let y = 0; y < h; y += rows) { const n = Math.min(rows, h - y), strip = await createImageBitmap(b, 0, y, w, n, keep); postMessage({ id, level, y, strip }, [strip]); }
        if (w === 1 && h === 1) break;
        const less = await createImageBitmap(b, { ...keep, resizeWidth: Math.max(1, w >> 1), resizeHeight: Math.max(1, h >> 1), resizeQuality: 'medium' }); b.close(); b = less;
      }
      b.close(); postMessage({ id, done: true });
    } catch (e) { postMessage({ id, error: String(e?.message ?? e) }); }
  };
}
