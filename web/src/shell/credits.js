// The panel behind "Sources" (shell/sources.js). What must be said, and in which words, comes from the licences: Open Government Licence - Canada, ODbL (a notice with both links), CC BY 4.0 (name, link, that it was changed). The whole list is in CREDITS.md; whoever changes one changes the other.
const link = (to, text) => `<a href="${to}" target="_blank" rel="noopener">${text}</a>`;
const TEXT = `
<h2 id="sources-title" tabindex="-1" autofocus>Sources</h2>
<p>This 3D simulation is a reconstruction of a real place, not a map, and not for navigation. It is not an official product, and nobody named here endorses it.</p>
<h3>Rocks, land and sea bed</h3>
<p>Contains information licensed under the ${link('https://open.canada.ca/en/open-government-licence-canada', 'Open Government Licence – Canada')}: the 2018 Halifax County coastal laser survey and the High Resolution Digital Elevation Model, Natural Resources Canada.</p>
<h3>Houses and far shore</h3>
<p>Contains information from ${link('https://www.openstreetmap.org/copyright', 'OpenStreetMap')}, which is made available here under the ${link('https://opendatacommons.org/licenses/odbl/1-0/', 'Open Database License (ODbL)')}. How the houses are made from the map is in ${link('https://github.com/metavert-io/peggys-cove', 'the project’s code')}.</p>
<h3>Swell</h3>
<p>After readings of the Halifax (Herring Cove) wave buoy, ${link('https://www.smartatlantic.ca', 'SmartAtlantic')}, Centre for Ocean Ventures and Entrepreneurship (COVE), and a wave model from ${link('https://open-meteo.com', 'Open-Meteo')}, both ${link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}, changed.</p>
<h3>Colours</h3>
<p>Rock, sky and lighthouse from photographs taken there for this project; the land farther off partly from the survey. The stickers, the writing and the plaque on the lighthouse belong to those who made them. One sticker is not there in the real place: the one with the code that leads to Daedala.</p>
<h3>Engine</h3>
<p>Built with ${link('https://github.com/metavert-io/daedala', 'Daedala')}, ${link('https://threejs.org', 'three.js')} and ${link('./licences.txt', 'other open-source code')}.</p>`;
export function createPanel() {
  const panel = document.createElement('dialog'), box = document.createElement('div'), foot = document.createElement('footer'), shut = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Close' });
  panel.id = 'panel'; panel.setAttribute('aria-labelledby', 'sources-title'); box.innerHTML = TEXT; foot.append(shut); panel.append(box, foot); shut.onclick = () => panel.close();
  // (it opens with its heading in focus, not with a frame round the first link)
  // (the row with "Close" stays at the lower edge while the text scrolls under it: style.css)
  // (a press that begins and ends beside the box shuts it; one that began in it, marking words, does not)
  let beside = false; panel.addEventListener('pointerdown', e => { beside = e.target === panel; }); panel.addEventListener('click', e => { if (beside && e.target === panel) panel.close(); beside = false; });
  // (its keys scroll and close it, nobody walks meanwhile)
  for (const type of ['keydown', 'keyup']) panel.addEventListener(type, e => e.stopPropagation()); document.body.append(panel); return panel;
}
