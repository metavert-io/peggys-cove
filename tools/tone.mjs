// node tools/tone.mjs: writes web/src/shared/tone.json, the tone curve's constants and the pairs that prove a port of it (tools/tone.py, a baking tool's own).
//   --check: writes nothing; fails if the file's pairs are not what tone.js gives.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const file = fileURLToPath(new URL('../web/src/shared/tone.json', import.meta.url));
// (chosen: a and s so that a mid grey of 0.18 shows as 0.20 and shade keeps the photographs' depth; w, where the screen is full white, three times a sunlit white surface)
const curve = { a: 1.2, s: 1.46, w: 3 };
if (!process.argv.includes('--check')) writeFileSync(file, JSON.stringify({ curve, pairs: [] }));
const { forward, inverse, curve: c } = await import('../web/src/shared/tone.js');
const xs = [0, 1e-5, 1e-4, 0.0005, 0.001, 0.002, 0.004, 0.008, 0.015, 0.025, 0.04, 0.06, 0.09, 0.13, 0.18, 0.25, 0.35, 0.5, 0.7, 1, 1.4, 2, 2.6, 3];
const pairs = xs.map(x => [x, +forward(x).toPrecision(12)]);
if (process.argv.includes('--check')) {
  const was = JSON.parse(readFileSync(file, 'utf8')), off = was.pairs.map(([x, y]) => Math.max(Math.abs(forward(x) - y), Math.abs(inverse(y) - x) / Math.max(x, 1e-3))), most = Math.max(...off);
  if (was.pairs.length !== xs.length || most > 1e-6) { console.error('tone.json does not hold', most); process.exit(1); }
  console.log('tone.json holds,', was.pairs.length, 'pairs, furthest off', most.toExponential(1));
} else {
  const line = o => JSON.stringify(o);
  writeFileSync(file, `{\n  "about": "y = C u / sqrt(1 + u^2), u = (s x)^a, C = sqrt(1 + W^2) / W, W = (s w)^a; linear in, linear out, per channel, sRGB primaries. pairs: [scene, screen]",\n  "curve": ${line(curve)},\n  "pairs": [\n${pairs.map(p => '    ' + line(p)).join(',\n')}\n  ]\n}\n`);
  console.log('written', file, 'C', c.C);
}
