// The light of the sky by the direction a face looks: towards the south, where the sun stands behind thin cloud, four times as much as towards the north, and there it is blue.
//   const from = createSkylight(place, lit)  -> { from(N) -> vec3 node, on(l, N) -> vec3 node, U }     (ctx.light.from, ctx.light.on)
//   on: all light that falls on a face with the bearing N: l.x the sun's share (its slope counted), l.y the share of the sky it sees (1: a level face in the open, 1/2: an upright one), l.z of the ground
// Nine numbers a colour (place.json, light.from: what the sky brings a face with the bearing x, y, z over what it sees of it; tools/sky/light.py), so it costs a few multiplications and no picture.
// What each number is multiplied with stands there too (light.terms): the painter of the rock bodies divides the photographs by this same light (tools/granite/skin/skylight.py), from the same file.
//   day, photos: for what holds that morning's light in its picture: how much of it there is under clouds, a factor for each colour, and how much of such a picture is to be seen (1 at a clear sky; place/daylight.js)
//   grey: how far the photographed rock's colours are rid of what that morning left in them (0 at a clear sky; shared/morning.js); paint: the light on the lighthouse's paint, a factor; red: how much less of it its red takes (0 at a clear sky); painted(c): both, for paint of the colour c
//   URL: ?skylight=0: the same from everywhere (place.json, light.sky)
import * as THREE from 'three/webgpu';
import { uniform, vec3, max, smoothstep } from 'three/tsl';

export function createSkylight(place, light, even = false) {
  const K = place.light.from.map((c, i) => uniform(new THREE.Vector3(...(even ? (i ? [0, 0, 0] : place.light.sky) : c))));
  const product = (t, N) => t.split('*').map(k => N[k]).reduce((a, b) => a.mul(b)), term = (t, N) => t.split('-').map(k => product(k, N)).reduce((a, b) => a.sub(b));
  const from = N => { const { x, y, z } = N; return max(place.light.terms.slice(1).reduce((s, t, i) => s.add(K[i + 1].mul(term(t, { x, y, z }))), K[0]), vec3(place.light.least)); };
  return { from, on: (l, N) => light.sun.mul(l.x).add(from(N).mul(l.y)).add(light.bounce.mul(l.z)), U: K, day: uniform(new THREE.Vector3(1, 1, 1)), photos: uniform(1), grey: uniform(0), paint: uniform(1), red: uniform(0),
    painted(c) { return this.paint.mul(smoothstep(0.35, 0.7, c.g.div(max(c.r, 1e-3)).oneMinus()).mul(this.red).oneMinus()); } };
}
