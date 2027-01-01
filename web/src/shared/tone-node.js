// The page's tone curve (tone.js) for shaders: toneNode(vec3 scene light) -> vec3 as the screen shows it, linear; encodeNode(vec3) -> sRGB-encoded; decodeNode back.
import { Fn, vec3, exp, log, min, max, pow, sqrt, select } from 'three/tsl';
import { a, s, w, curve } from './tone.js';

export const toneNode = Fn(([c]) => { const u = pow(min(max(c, vec3(0)), vec3(w)).mul(s), vec3(a)).toVar(); return min(u.mul(curve.C).div(sqrt(u.mul(u).add(1))), vec3(1)); });
/** contrast() of tone.js; more: a number or a node. */
export const contrastNode = (c, K, more = K.more) => { const l = log(max(c, vec3(1e-6)).div(K.middle)).toVar(); return c.mul(exp(select(l.greaterThan(vec3(0)), exp(l.div(-K.end)).oneMinus().mul(K.end), l).mul(more))); };
export const encodeNode = Fn(([l]) => { const c = max(l, vec3(0)); return select(c.lessThanEqual(vec3(0.0031308)), c.mul(12.92), pow(c, vec3(1 / 2.4)).mul(1.055).sub(0.055)); });
export const decodeNode = Fn(([v]) => select(v.lessThanEqual(vec3(0.04045)), v.div(12.92), pow(v.add(0.055).div(1.055), vec3(2.4))));
/** What the screen shows, linear, back to scene light. */
export const inverseNode = Fn(([y]) => { const q = min(max(y, vec3(0)), vec3(0.999999)).div(curve.C).toVar(); return min(pow(q.div(sqrt(vec3(1).sub(q.mul(q)))), vec3(1 / a)).div(s), vec3(w)); });
