// "Sources", a quiet word in the corner: a panel that says where the place's shape, its map, its colours and the page's engine come from, with the notices their licences ask for.
//   sourcesWord()   the word stands there from the first live picture on (style.css); the panel and its text (shell/credits.js) are made when it is first opened. Escape, "Close" or a press beside it shut it; the focus goes back to the word (said, because Safari gives a button none when it is pressed).
import { createPanel } from './credits.js';
export function sourcesWord() {
  const word = Object.assign(document.createElement('button'), { id: 'sources', type: 'button', textContent: 'Sources' }); word.setAttribute('aria-haspopup', 'dialog'); let panel = null;
  word.onclick = () => { if (!panel) { panel = createPanel(); panel.addEventListener('close', () => word.focus({ preventScroll: true })); } if (!panel.open) panel.showModal(); panel.scrollTop = 0; };
  document.getElementById('look').after(word); return word;
}
