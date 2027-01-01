# Peggys Cove

![The simulation: granite ledges in low winter sun, a white lighthouse with a red lantern on the ridge, white water to the right](media/lighthouse.jpg)

*This picture is not a photograph: the page drew it, with the sea set to storm.*

A 3D simulation modeled after Peggys Cove, Nova Scotia, that runs in your web browser. The place is built from public map and survey
data and from the owner's own photographs, and the waves are computed while you look, by [Daedala](https://github.com/metavert-io/daedala)'s
water solvers. You stand on the granite below the lighthouse, on the clear morning of 27 December 2026: the swell comes in, breaks, runs
up the rock and drains off it, and you can walk about. Drawn live with three.js WebGPU.

**See it live** at [demos.metavert.io/peggys-cove](https://demos.metavert.io/peggys-cove/index.html), in a browser with WebGPU, and
more about it at [metavert.io/3dweb/peggys-cove](https://metavert.io/3dweb/peggys-cove). The first visit downloads about 147 MB on a
desk and 108 MB on a phone; going up to the lighthouse adds up to 16 MB. On a line of 50 Mbit/s a still picture stands there at
once, and it comes alive after about 4 seconds on a desk and 7 with a phone's files (both measured on a Mac mini). The rest
sharpens it while you look round.

**Look round** by dragging. **Walk** with W, A, S and D or the arrow keys, or click or tap where you want to go. The buttons turn you to
the gully, the boulders and the lighthouse, and one of them leads you up to it.
**The sea** goes from calm to storm on a slider. Its mark is the sea of the photographs.
**The sky** goes from that morning's clear sky over clouds to heavy rain on a second one: drops, wet rock, puddles and rings on the water.

This is a reconstruction to look at, not a map. If you go there, keep off the dark rocks: the plaque on the lighthouse says why.

## What is measured, computed and made up

| What | How |
|---|---|
| The shape of the rock | the airborne laser survey of 2018, refined where the photographs show it |
| The rock's colours and cracks | the photographs, with the morning's light divided out; the page puts the same light back in |
| Rock no photograph shows | made up to match the rock beside it, on the survey's shape |
| The lighthouse | after photographs and the survey; its stickers, writing and plaque as they were that day |
| The viewing deck, the restaurant, the houses | after photographs, the survey and the map; what no photograph shows of them is made up |
| The sky and the far shore | the photographs, all round |
| The sun | where it stood at 11:07:40, 20.4 degrees high |
| The surf | solved live by `daedala/solvers/swe`: shallow water with dispersion, sixty steps a second, on the surveyed sea bed and the page's own rock, in 1 m cells outside and 25 cm among the rocks |
| The calm sea's height | 0.55 m in the survey's heights (CGVD2013), measured from four videos of that morning: the waterline on steep rock against the survey, less what the solved water does there. Good to about a tenth of a metre |
| The wind's waves on it | `daedala/solvers/windwaves` |
| Foam, spray and wet rock | driven by the computed water; how they look was fitted to photographs and videos |
| The swell | from that morning's buoy and wave model, then tuned beside the photographs. The storm is chosen, not recorded |
| The clouds | made up; how bright they are and how the light under them falls was measured on four photographs of an overcast day, 19 November 2024 |
| The rain | made up, by known laws: how many drops of each size fall (Marshall and Palmer), how fast they fall (Atlas, Srivastava and Sekhon), how much the rain dims what lies behind it. Up to 25 mm an hour |

[How it is made](docs/how-it-is-made.md) tells the way from the photographs and the survey to the page.

## Daedala features used

- **Solvers:** `daedala/solvers/swe`, `windwaves`.
- **Page nodes:** `daedala/nodes/sea`.
- **Page modules:** `daedala/walk`.

## Pictures

![The simulation: a wave breaking white beside sunlit granite boulders, a few houses and a wooded shore behind](media/surf.jpg)

A storm swell runs in against the boulders, with the village behind.

![The simulation in the rain: the white lighthouse under a grey sky, wet rock, and storm surf breaking in the foreground](media/rain.jpg)

The same place with both sliders turned up: a storm and heavy rain.

![The simulation: the lighthouse's white wall with a dark plaque that warns of the sea, and to its right a sticker with a square code](media/wall.jpg)

Up at the lighthouse. The sticker with the code isn't really there.

## Run it

Requirements: Node 22.18 or newer, and a browser with WebGPU (current Chrome or Edge, Safari 26 or later).

```sh
npm ci              # Daedala comes from GitHub, at the version in package.json
npm run data        # the page's data from the live demo (290 MB, 282 files, each one checked)
npm run dev         # http://127.0.0.1:4905
npm run build       # the page, a static site in web/dist; npm run preview shows it with the data on port 4906
npm test            # the parts that need no browser
```

The data was made from photographs that are not public, so it can't be made again from this repository. Comments in the code name
the tools that made it; those that need the photographs are not here. The tools that turn the map into the village's houses are.

## How it is laid out

| | |
|---|---|
| `web/src/place` | what stands and moves there: rock, ground, sky, far shore, sea, surf, foam, pools, grass, buildings, the walker |
| `web/src/shell` | the page: loading in turn, how sharp it is drawn, how far the eyes open, the buttons and the slider |
| `web/src/shared` | the numbers everything shares: `place.json` (axes, sun, light, ways), the tone curve, the camera |
| `web/src/review` | for development: a photograph laid beside the page (needs photographs of your own) |
| `tools/*.mjs` | checks: does it start, walk, keep its speed, load on a slow line. Each says how to run it in its first lines |
| `tools/village`, `tools/house`, `tools/buildings` | the houses, from the map and the survey |
| `tools/filling`, `tools/start` | made from the finished data so that the page starts sooner: light stand-ins for ground still on its way, and the first files packed smaller |

## Known limits

- The download is large, and on a slow line the rock takes a while to come sharp.
- From the starting point it is closest to the photographs. Farther off, more of the rock is made up and looks plainer.
- It has been tried in Chromium and in WebKit, the engine inside Safari, on one Mac mini, with phones and tablets imitated. It has not
  been tried in Safari itself or on a real phone.
- There is no sound, and there are no people.

## Credits

The shape of the land comes from the Government of Canada's laser survey and elevation model, the houses' plans from OpenStreetMap, the
swell from the Halifax wave buoy and Open-Meteo: [CREDITS.md](CREDITS.md) names each with its licence.

Contains information licensed under the [Open Government Licence - Canada](https://open.canada.ca/en/open-government-licence-canada).
Contains information from [OpenStreetMap](https://www.openstreetmap.org/copyright), which is made available here under the
[Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/).

## Licence

The code is MIT, copyright Metavert LLC: see [LICENSE](LICENSE). The data the page loads is not: see
[what the MIT licence covers](CREDITS.md#what-the-mit-licence-covers).

Made with Daedala and Claude Code.
