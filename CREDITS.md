# Credits

## The place

| What | From | Licence |
|---|---|---|
| The shape of the rocks, the lighthouse and the restaurant, the sea bed near the shore, the land's colours from above | Halifax County Coastal airborne laser survey, 2018, Natural Resources Canada ([CanElevation](https://open.canada.ca/data/en/dataset/7069387e-9986-4297-9f55-0288e9676947)) | [Open Government Licence - Canada](https://open.canada.ca/en/open-government-licence-canada) |
| The land farther out, the heights of the village | High Resolution Digital Elevation Model (HRDEM), Natural Resources Canada | Open Government Licence - Canada |
| The ground plans of the village's houses and of the white building on the ridge, how far off the far shore lies | [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors | [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/) |
| The swell's height and period, as a starting point | Halifax (Herring Cove) wave buoy, [SmartAtlantic](https://www.smartatlantic.ca), Centre for Ocean Ventures and Entrepreneurship (COVE) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); changed |
| The swell's direction | [Open-Meteo](https://open-meteo.com) marine model | CC BY 4.0; changed |
| The colours of the rock, the sky, the far shore, the grass and the lighthouse | photographs taken at the spot on 27 December 2026 for this project | see below |

Contains information licensed under the Open Government Licence - Canada.

Contains information from [OpenStreetMap](https://www.openstreetmap.org/copyright), which is made available here under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/).
How the houses are made from the map: `tools/village/houses.py`, `tools/village/build.py` and `tools/house/build.py`. The list of houses they make is under the ODbL too.

None of these sources endorses this project. It is a reconstruction, not a map, and not for navigation.

## What the MIT licence covers

The code in this repository is under the MIT licence ([LICENSE](LICENSE)). The data the page loads (`npm run data`) is not part of the repository and not under that licence:

- The pictures and shapes made from the photographs of 27 December 2026: © 2026 Metavert LLC, all rights reserved. You may download them with `npm run data` to run this project and to look at how it works. For anything else, ask first.
- The pictures in this repository (`media`, `docs`): the same, except that you may show them when you write about the project.
- The stickers, the writing and the plaque on the lighthouse are the work of the people who put them there. They are shown as they were that day. No licence to them is given here.
- One sticker is not there in the real place: the one with the code that leads to Daedala.

## Code

- [three.js](https://threejs.org) (MIT), with its copy of the [Basis Universal](https://github.com/BinomialLLC/basis_universal) decoder (Apache 2.0)
- [Daedala](https://github.com/metavert-io/daedala) (MIT)
