// What the opening view's still (data/first) was drawn from: the sets of data by name, size and lists, and the code that draws. tools/first.mjs writes it beside the picture, npm test asks whether it still holds.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
const SETS = ['rock', 'granite', 'sky', 'far', 'sea', 'walk'], sum = f => { const h = createHash('sha256'); f(h); return h.digest('hex').slice(0, 12); };
export function drawnFrom(root) {
  const data = `${root}web/public/data/`, src = `${root}web/src/`, sets = {};
  for (const k of SETS) if (existsSync(data + k)) sets[k] = sum(h => { for (const f of readdirSync(data + k).filter(f => !/^[._]/.test(f)).sort()) { h.update(`${f} ${statSync(`${data}${k}/${f}`).size}\n`); if (f.endsWith('.json') && f !== 'report.json') h.update(readFileSync(`${data}${k}/${f}`)); } });
  const code = sum(h => { for (const d of ['place', 'shared']) for (const f of readdirSync(src + d).sort()) h.update(f).update(readFileSync(`${src}${d}/${f}`)); h.update(readFileSync(`${src}shell/app.js`)); });
  return { sets, code };
}
/** the instant of the waves at which the page begins */
export const begins = root => +(readFileSync(`${root}web/src/place/sea.js`, 'utf8').match(/(?<!for \()\blet t = ([\d.]+);/)?.[1] ?? NaN);
