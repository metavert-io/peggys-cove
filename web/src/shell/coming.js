// A word where the first hint stood, for as long as something one would miss is not there yet: the finest pictures of the wall one stands before, when they take longer than PATIENT seconds, or files the line has dropped again and again (they are asked for every 15 s for as long as the page is open, shared/line.js).
//   comingWord(ctx, hint)   hint: the element; what it said before comes back afterwards, or it goes, if one has walked by then (hint.dataset.known)
import { line } from '../shared/line.js';
const PATIENT = 1.5, CLOSE = 8.5, LOOK = 0.25;   // (s; m, place/close.js's FINE; s between two looks; chosen)
export function comingWord(ctx, hint) {
  let was = '', said = '', since = 0, busy = 0;
  ctx.app.onFrame(dt => {
    if ((since += dt) < LOOK) return; const c = ctx.close; busy = c?.busy() && c.distance() < CLOSE ? busy + since : 0; since = 0;
    const word = line.missing.length ? 'The connection is poor. Part of the place is still missing, trying again…' : busy > PATIENT ? 'The fine pictures of this wall are on their way…' : ''; if (word === said) return;
    if (!said) was = hint.textContent; said = word; hint.dataset.word = word;
    if (word) { hint.textContent = word; hint.classList.remove('off'); } else if (hint.dataset.known) hint.classList.add('off'); else hint.textContent = was;
  });
}
