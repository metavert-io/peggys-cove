// How much of the view is the lighthouse's shaded wall with the stickers, for one who stands before it (place/exposure.js): numbers only, for the tests too.
//   before(o, ray, sun) -> 0 to 1   o: the eyes { x, y, z }, ray(x, y) -> the line of sight there, -1 to 1 { x, y, z }, sun: towards it. The tower is asked as a cylinder, the porch as a box, along seven times seven lines of sight, each row a little beside the last, so that an edge does not come in all at once
//   share(o, part) -> 0 to 1        how much of the wall's own opening that is worth: nothing below WIDE[0] of the view or farther off than FAR[1] metres, all from WIDE[1] on and nearer than FAR[0] (chosen; at 3177, 3178 and 3179 it is 1)
const AX = 1.93, AZ = 5.21, LOW = 10.7, HIGH = 20.3, PORCH = { half: 0.66, out: 3.68, high: 13.9 }, OUT = 114.4 * Math.PI / 180, NX = Math.sin(OUT), NZ = -Math.cos(OUT), RAYS = [-6, -4, -2, 0, 2, 4, 6]; const MID = 0.45, FULL = 0.6; export const WIDE = [0.25, 0.5], FAR = [7, 10];
export const before = (o, ray, sun) => wall(o, ray, sun)[0];
//   sunlit(o, ray, sun) -> 0 to 1   how much of the middle of the view (a bell, MID of half its width and height) is that tower's wall in the sun, each point by how squarely the sun falls on it
export const sunlit = (o, ray, sun) => wall(o, ray, sun)[1];
function wall(o, ray, [sx, , sz]) {
  let sum = 0, lit = 0, all = 0; const px = o.x - AX, pz = o.z - AZ, po = px * NX + pz * NZ, pt = px * NZ - pz * NX;
  for (const i of RAYS) for (const j of RAYS) {
    const d = ray((i + j / 7) / 7.7, j / 7); let t = Infinity, dark = false, sun = 0; const m = Math.exp(-(((i + j / 7) / 7.7) ** 2 + (j / 7) ** 2) / 2 / MID ** 2); all += m;
    const a = d.x * d.x + d.z * d.z, r = 2.15, b = px * d.x + pz * d.z, q = b * b - a * (px * px + pz * pz - r * r);
    if (q > 0) { const u = (-b - Math.sqrt(q)) / a, h = o.y + d.y * u; if (u > 0 && h > LOW && h < HIGH) { t = u; sun = ((px + d.x * u) * sx + (pz + d.z * u) * sz) / r; dark = sun < 0.12; } }
    const od = d.x * NX + d.z * NZ, td = d.x * NZ - d.z * NX;   // (the porch: its two sides and its front)
    for (const [u, light] of [[(PORCH.half - pt) / td, NZ * sx - NX * sz], [(-PORCH.half - pt) / td, NX * sz - NZ * sx], [(PORCH.out - po) / od, NX * sx + NZ * sz]]) {
      const h = o.y + d.y * u, T = pt + td * u, O = po + od * u; if (u > 0 && u < t && h > LOW && h < PORCH.high && Math.abs(T) < PORCH.half + 0.01 && O > 1.8 && O < PORCH.out + 0.01) { t = u; sun = light; dark = light < 0.12; }
    }
    if (dark) sum++; else lit += m * Math.min(1, sun / FULL);
  } return [sum / RAYS.length ** 2, lit / all];
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const share = (o, part) => smooth(WIDE[0], WIDE[1], part) * (1 - smooth(FAR[0], FAR[1], Math.hypot(o.x - AX, o.z - AZ)));
/** What `sunlit` asks of the eyes, 0 to 1: nothing below a fifth of the middle (as at 3118, 3173 and the stickers, and all along the way that is led), all from three quarters on. (Chosen.) */
export const dazzle = lit => smooth(0.2, 0.75, lit);
/** createSoft() -> { step(f, g, eyes, dt, shade) -> the factor now, still(f) }: as long as the wall in the sun asks for anything (g > 0), or the shaded one asks for less than a moment ago (shade: how much), and until that is over and HOLD seconds more, the factor moves by SOFT at most, a logarithm a second (chosen: less than a tenth in 2 s); else it is f. Closing goes up to CLOSES the more of that
 *  sunlit wall there is: whoever comes round a corner into the sun expects it (chosen: less than a fifth in 2 s).
 *  Whoever is taken elsewhere in one step, or is AWAY metres from the tower, does not wait for it. */
const SOFT = 0.045, CLOSES = 0.1, AWAY = 20, HOLD = 5;
export function createSoft() {
  let on = false, now = null, x = NaN, z = NaN, had = 0, quiet = 0; return {
    step(f, g, o, dt, shade = 0) { const jumped = !(Math.hypot(o.x - x, o.z - z) < 5); x = o.x; z = o.z; if (now === null || jumped) { on = false; had = shade; now = f; return f; } if (g > 0 || shade < had - 1e-4) { on = true; quiet = 0; } else quiet += dt; had = shade; if (!on) return (now = f);
      const d = Math.log(f / now), far = Math.hypot(x - AX, z - AZ) > AWAY ? 0.5 : d < 0 ? SOFT + (CLOSES - SOFT) * g : SOFT; if (quiet > HOLD && Math.abs(d) < 0.003) on = false; now *= Math.exp(Math.sign(d) * Math.min(Math.abs(d), far * dt)); return now; },
    still(f) { on = false; now = f; return f; },
  };
}
