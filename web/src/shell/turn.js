// Files that may come after the first picture: a few on their way at a time, handed on in the order of the list, each in a pause of its own.
//   await inTurn(list, one => promise, (loaded, one) => { ... }, { most, pause, urgent })     most: how many are asked for ahead   pause: ms between two, for the running picture
//   urgent: until all of this list are there, no other list asks for another file (what is on its way already still comes; two urgent ones run side by side)
//   A file that fails keeps nobody waiting: the others still come, and the first error is told at the end. Once the line has given one up for a while (shared/line.js) the order is given up, too: then each is handed on when it is there.
import { line } from '../shared/line.js';
const first = new Set(), LATE = {};
export async function inTurn(list, load, put, { most = 3, pause = 30, urgent = false } = {}) {
  let done, wrong = null; const mine = urgent && new Promise(ok => { done = ok; }), given = line.given(); if (mine) first.add(mine);
  try {
    let gone = false; given.then(() => { gone = true; });
    const next = async one => { while (!urgent && first.size && !gone) await Promise.race([Promise.all(first), given]); return load(one); };
    const coming = [], ask = i => { if (i < list.length && !coming[i]) { coming[i] = next(list[i]); coming[i].catch(() => {}); } };   // (one that fails is told when its turn comes)
    const hand = async (got, i) => { try { await put(await got, list[i]); } catch (e) { wrong ??= e; } await new Promise(r => setTimeout(r, pause)); }, late = [];
    for (let i = 0; i < list.length; i++) {
      for (let k = i; k < i + most; k++) ask(k);
      if (await Promise.race([coming[i].catch(() => {}), given.then(() => LATE)]) === LATE) late.push(i); else { await hand(coming[i], i); coming[i] = true; }
    }
    let after = Promise.resolve(); await Promise.all(late.map(async i => { await coming[i].catch(() => {}); await (after = after.then(() => hand(coming[i], i))); }));
  } finally { if (mine) { first.delete(mine); done(); } }
  if (wrong) throw wrong;
}
