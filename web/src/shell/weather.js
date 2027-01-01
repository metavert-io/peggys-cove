// The weather, set by whoever looks, on two sliders: how stormy the sea is, from calm to storm, with a small mark where it is as in the photographs, and the sky from clear to rain. In a wide window they stand beside the buttons, on a telephone a button "Weather" opens both over them.
//   weatherControl(ctx, nav) -> { storm, rain, shut }     storm, rain: { set(k), value() }, or null where the page has no such thing;  nav: where the buttons are
//     sea: ctx.sea with storm(k), k from 0 (calm) to 1 (storm), and stormy(), how it is now;  rain: ctx.weather with set(k), k from 0 (clear, as the page opens) over .5 (overcast) to 1 (heavy rain), and goal
//   The address keeps what is set, so that a link opens the same weather: ?sea=<k>&rain=<k>, neither where the page opens as it does by itself
import { goals, MOST } from '../shared/rain.js';
/** The sea of the photographs. */
export const PHOTO = 0.4;
const STEP = 0.02, SEAS = [[0.1, 'calm'], [PHOTO, 'gentle'], [0.8, 'rough'], [2, 'storm']], SKIES = [[0.01, 'clear'], [0.2, 'a few clouds'], [0.45, 'cloudy'], [0.56, 'overcast'], [0.7, 'drizzle'], [0.9, 'rain'], [2, 'heavy rain']];
/** In words, for whoever hears the page instead of seeing it. */
export const named = k => (Math.abs(k - PHOTO) < 0.011 ? 'as in the photographs' : SEAS.find(([to]) => k < to)[1]), skyNamed = k => SKIES.find(([to]) => k < to)[1];
/** Near the mark it comes to rest on it; the sky does so at its clear end, where a hair's breadth of cloud is nobody's wish. */
export const caught = k => (Math.abs(k - PHOTO) < 0.03 ? PHOTO : k), cleared = k => (k < 0.03 ? 0 : k);
/** An address with a number kept in it, or without it where the page needs none. */
export const kept = (href, key, k, plain) => { const u = new URL(href); if (k === plain) u.searchParams.delete(key); else u.searchParams.set(key, String(+k.toFixed(2))); return u.href; };

const make = (tag, set = {}, ...kids) => { const e = Object.assign(document.createElement(tag), set); e.append(...kids); return e; };
/** One slider between two words. at: where it stands; plain: where the page opens by itself; mark: { at, title }; tells(k): what is said for two seconds when the handle rests there, or nothing. -> say(word): any other word, until say('') */
function slider({ box, id, key, label, from, to, at, plain, mark, named, caught, tells, turn }) {
  const range = make('input', { type: 'range', min: 0, max: 1, step: STEP, value: at, id }), track = make('span', { className: 'track' }, range), note = make('small', { ariaHidden: 'true' }), all = make('div', { id: box, className: 'slide' }, make('span', { textContent: from }), track, make('span', { textContent: to }), note);   // (note: under the slider; on a telephone over both)
  if (mark) { track.append(make('i', { title: mark.title })); track.style.setProperty('--at', mark.at); }
  range.setAttribute('aria-label', label); const put = k => { range.value = k; range.setAttribute('aria-valuetext', named(k)); }; let rests = 0, held = false;
  const say = word => { if (word) note.textContent = word; note.classList.toggle('on', !!word); };
  const set = k => {
    put(k); turn(k); clearTimeout(rests); if (tells) say('');
    rests = setTimeout(() => { if (tells) { say(tells(k)); rests = setTimeout(say, 2000); } try { history.replaceState(history.state, '', kept(location.href, key, k, plain)); } catch { /* (a browser that lets nobody write the address) */ } }, 150);
  };
  // (by finger or mouse it rests on the mark when one comes near it; by keys every step counts)
  range.addEventListener('pointerdown', () => { held = true; }); range.addEventListener('input', () => set(held ? caught(+range.value) : +range.value));
  for (const type of ['pointerup', 'pointercancel']) range.addEventListener(type, () => { held = false; setTimeout(() => range.blur()); });   // (so that the arrow keys walk again)
  put(at); return { all, range, set, say, value: () => +range.value };
}
/** What the sky is doing, for as long as it is still on its way to what the slider asks (seconds, place/weather.js): it begins at once, but the first drops fall only when the deck is shut. goal: the slider's; now: ctx.weather.now. */
export const doing = (goal, now) => { const { clouds, rate } = goals(goal); return Math.abs(clouds - now.clouds) < 0.04 && Math.abs(rate - now.rate) < 0.05 * MOST && (!rate || now.rate > 0) ? '' : now.clouds > clouds + 0.04 ? (now.rate > 0.3 ? 'the rain is passing' : 'it is clearing up') : rate < now.rate ? 'the rain is easing' : now.rate > 0 ? 'it is raining' : 'clouds are coming in'; };
function follow(ctx, say) {
  let last = ctx.weather.goal, said = '', left = 0;
  ctx.app.onFrame(dt => {
    const { goal, now } = ctx.weather; if (goal !== last) { last = goal; left = 2; } if (!left) return;   // (nothing to say until somebody turns it; the last word stays for two seconds)
    const word = doing(goal, now); if (word) left = 2; else left = Math.max(0, left - dt); const next = left ? word || said : ''; if (next !== said) say(said = next);
  });
}
export function weatherControl(ctx, nav) {
  if (!nav) return null; const sea = ctx.sea?.storm ? ctx.sea : null, sky = ctx.clouds ? ctx.weather : null; if (!sea && !sky) return null;
  const storm = sea && slider({ box: 'sea', id: 'storm', key: 'sea', label: 'How stormy the sea is', from: 'Calm', to: 'Storm', at: sea.stormy?.() ?? PHOTO, plain: PHOTO, mark: { at: PHOTO, title: 'The sea of the photographs' }, named, caught, tells: k => (k === PHOTO || k <= 0 || k >= 1) && named(k), turn: k => sea.storm(k) });
  const rain = sky && slider({ box: 'sky', id: 'rain', key: 'rain', label: 'The sky, from clear to rain', from: 'Clear', to: 'Rain', at: sky.goal, plain: 0, named: skyNamed, caught: cleared, turn: k => sky.set(k) });
  if (rain) follow(ctx, rain.say);
  const open = make('button', { id: 'weatherbutton', type: 'button', textContent: 'Weather' }), box = make('div', { id: 'weather' }, ...[storm, rain].filter(Boolean).map(s => s.all)); open.setAttribute('aria-expanded', 'false'); open.setAttribute('aria-controls', 'weather');
  const shut = () => { nav.classList.remove('weatheropen'); open.setAttribute('aria-expanded', 'false'); }; open.onclick = () => { const on = nav.classList.toggle('weatheropen'); open.setAttribute('aria-expanded', String(on)); if (!on) open.blur(); };
  // (keys that move a slider do not walk; Escape gives them back)
  box.addEventListener('keydown', e => { if (/^(Arrow|Home|End|Page)/.test(e.code)) e.stopPropagation(); if (e.code === 'Escape') { document.activeElement?.blur(); if (nav.classList.contains('weatheropen')) { shut(); open.focus(); } } }); box.addEventListener('keyup', e => { if (/^(Home|End|Page)/.test(e.code)) e.stopPropagation(); });
  nav.append(open, box); return { storm, rain, shut };
}
