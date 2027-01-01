"""Where one may walk and how high the eyes are there: everywhere on the land, however steep or rough; what stops one is the buildings' walls, the loose stones on the rim, the sea where the rock ends and the rim of the survey. (A hole in the drawn ground with land all round it is land: its height is that of the ground beside it.)
  [WASH=<.json of tools/wash.mjs>] [STORM=.7:<.json>,1:<.json>] python tools/walk.py <the ground> <the data folder> <out folder>
The ground: the folder that tools/floor.mjs wrote (the surfaces as they are drawn, the right one for the page), 5 cm a cell. The data folder: for the buildings of place.json (their triangles). WASH: the highest the waves stood at every place, over the calm sea; STORM: the same in a rougher sea, each with how stormy it was (sea.storm, 0 to 1; .4 is WASH).
The eyes' surface is the ground, smoothed a little, 1.45 m higher, and never steeper than RISE: before an upright face it begins to climb early, so that the eyes come over it and are never in it. Nor is it ever under the highest wave, in a full storm not even under one beside the feet.
walk/walk.bin: nz rows from north to south, nx from west to east, CELL m a cell, deflated; one plane after another, each number less the one before it in its row (modulo 256):
  the low and the high bytes of the eyes' surface less the eyes' height ("floor", `up` metres a step over `low`), what of that is lift over the ground itself (`lift`: metres a step, zero), and how far it is to where one is stopped (`metres` a step; 0: not here);
  then for each sea of STORM one more (`storms`: how stormy, `swell`: metres a step): how much higher the eyes are there than in WASH's.
walk/near.bin: the same for NEAR metres to every side of the spot, all that the page needs to begin."""
import json, os, sys, zlib
import numpy as np, cv2
from scipy import ndimage as nd
place = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../web/src/shared/place.json'))); sx, sn, EYE, SEA = place['spot']['x'], -place['spot']['z'], place['spot']['eye'], place['sea']
ST, CELL, NEAR = .1, .2, 5                       # (cells of the working and of the finished maps; near.bin's reach)
WADE = .3                                        # (chosen: one stops where the bottom lies deeper than this under calm water)
RISE, SOFT, LAST = 2.2, .22, .12                 # (chosen: the steepest the eyes ever climb, metres a metre: 66 degrees; how far the ground is smoothed before and after, a bell's width in m)
OVER = 1.1                                       # (chosen: and no single stone, however sharp, reaches nearer to the eyes' height than this)
WAVE = .4                                        # (chosen: the eyes stay this far over the highest water of ten minutes)
BESIDE, OVERIT = 1.5, .3                         # (chosen: in a full storm they stay this far over the highest water within BESIDE m to any side as well; from the last sea but one on, softly)
WALL, SHORE, RIM = .4, .15, float(os.environ.get('RIM', 4))   # (chosen: how far the body's middle keeps from a wall, from the water, from the survey's rim)
WIDE = .3                                        # (chosen: a passage in which the body's middle has less than this to either side is none: nobody gets into a blind corner)
KNEE, HEAD = .3, .25                             # (chosen: a thing lower than this over the ground is stepped over, one higher than this over the eyes is walked under)
FLOORS = {'deck': (10.07, .06)}                  # (a building one may walk on: its floor's height, give or take)
STEPS = {'lighthouse': (7.7, 9.7, -4.7, -1.8, 11.2)}   # (a building's own steps, ground like the rock: between these E and these N what looks up and lies lower than the last number; MEASURED on its triangles)
CHEST, FOOT = 1.2, .1                            # (chosen: a wall that ends lower than CHEST over the ground, the tower's sloping foot, keeps the body's middle only FOOT away: one leans over it)
src, data, out = sys.argv[1], sys.argv[2], sys.argv[3] + '/walk'
g = json.load(open(src + '/floor.json')); raw = np.fromfile(src + '/floor.f32', 'f4').reshape(g['ny'], g['nx']); k = round(ST / g['st']); x0, y0 = g['x0'], g['y0']; ny, nx = g['ny'] // k, g['nx'] // k
raw = raw[:ny * k, :nx * k].reshape(ny, k, nx, k); there = (raw > -8.9).mean((1, 3)) > .5; top = raw.max((1, 3)); bell = lambda a, s: cv2.GaussianBlur(a, (0, 0), s / ST)
# (where nothing is drawn: as high as the nearest ground, so that a rim pulls nothing down)
lab, n = nd.label(np.pad(~there, 1, constant_values=True)); land = lab[1:-1, 1:-1] != lab[0, 0]; size = nd.sum(~there & land, lab[1:-1, 1:-1], np.arange(n + 1)) * ST * ST; print('%d holes in the ground are land, %.0f m2, the largest %.1f' % ((size > 0).sum(), size.sum(), size.max()))
near = nd.distance_transform_edt(~there, return_distances=False, return_indices=True); H = np.where(there, top, top[near[0], near[1]]).astype('f4'); H = np.maximum(H, -1)
E, N = np.meshgrid(x0 + (np.arange(nx) + .5) * ST, y0 + (np.arange(ny) + .5) * ST)
# the buildings: points on every triangle, close enough that none slips through a cell
def points(name):
    m = json.load(open(f'{data}/{name}/{name}.json')); b = open(f'{data}/{name}/' + m['file'], 'rb').read()
    for M in m['meshes'].values():
        X = np.frombuffer(b, '<f4', M['vertices'] * 3, M['position']).reshape(-1, 3); T = X[np.frombuffer(b, '<u4', M['triangles'] * 3, M['index']).reshape(-1, 3)]
        n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); up = n[:, 1] / np.maximum(np.linalg.norm(n, axis=1), 1e-12); parts = np.ceil(np.log2(np.maximum(np.linalg.norm(T - np.roll(T, 1, 1), axis=2).max(1) / (ST / 2), 1))).astype(int)
        for r in np.unique(parts):
            q = 2 ** r; a, c = np.meshgrid(np.arange(q + 1), np.arange(q + 1)); o = a + c <= q; a, c = (a[o] / q)[None, :, None], (c[o] / q)[None, :, None]; s = np.where(parts == r)[0]
            for z in np.array_split(s, len(s) * a.size // 4000000 + 1): t = T[z, None]; p = (t[:, :, 0] + a * (t[:, :, 1] - t[:, :, 0]) + c * (t[:, :, 2] - t[:, :, 0])).reshape(-1, 3); i, j = np.floor((-p[:, 2] - y0) / ST).astype(int), np.floor((p[:, 0] - x0) / ST).astype(int); u = np.repeat(up[z], a.size); yield i, j, p[:, 1], u
for name, (e0, e1, n0, n1, top_) in STEPS.items():
    if not os.path.exists(f'{data}/{name}/{name}.json'): continue
    for i, j, y, up in points(name):
        s = (up > .9) & (y < top_) & (i >= 0) & (j >= 0) & (i < ny) & (j < nx); s[s] &= (E[i[s], j[s]] > e0) & (E[i[s], j[s]] < e1) & (N[i[s], j[s]] > n0) & (N[i[s], j[s]] < n1); np.maximum.at(H, (i[s], j[s]), y[s].astype('f4'))
def climb(a):
    """the lowest surface over `a` that is nowhere steeper than RISE (its cones are eight-sided)"""
    a = a.copy(); s, i = RISE * ST, np.arange(a.shape[1]) * RISE * ST
    for _ in range(2):
        for r in (range(1, ny), range(ny - 2, -1, -1)):
            for j in r:
                b = a[j - r.step]; d = np.maximum(b - s, 0 * b - 99); d[1:] = np.maximum(d[1:], b[:-1] - s * 2 ** .5); d[:-1] = np.maximum(d[:-1], b[1:] - s * 2 ** .5); c = np.maximum(a[j], d)
                a[j] = np.maximum(np.maximum.accumulate(c + i) - i, (np.maximum.accumulate((c - i)[::-1]) + i[::-1])[::-1])
    return a
over = lambda h, least: bell(climb(np.maximum(np.maximum(bell(h, SOFT) + EYE, h + OVER), least)), LAST)
# the highest water: the fine record where it reaches, the coarse one beyond
def highest(f, beside=0):
    least = np.full(H.shape, -99., 'f4')
    if not f: return least
    w = json.load(open(f))
    for q in ('outer', 'inner'):
        m = w[q]; a = np.fromfile(f[:-5] + f'-{q}.f32', '<f4').reshape(m['nz'], m['nx']); a = nd.maximum_filter(a, 3); i, j = np.floor((N - m['n0']) / m['st']).astype(int), np.floor((E - m['e0']) / m['st']).astype(int); inside = (i >= 0) & (j >= 0) & (i < m['nz']) & (j < m['nx']); a = a[i[inside], j[inside]]
        if q == 'inner':   # (as the page draws it, web/src/place/water.js: at its rim, where the waves pile up, the coarse one, 6 m from it the fine one alone; where the coarse one is dry, the fine one)
            x, y = E[inside] - m['e0'], N[inside] - m['n0']; t = np.clip((np.minimum(np.minimum(x, m['nx'] * m['st'] - x), np.minimum(y, m['nz'] * m['st'] - y)) - .5) / 5.5, 0, 1); t = t * t * (3 - 2 * t); o = least[inside]; a = np.where((o > -90) & (a > -90), o + (a - o) * t, np.where((a > -90) | (t > .5), a, o))
        least[inside] = a
    least = np.where(least > -90, least + SEA, -99).astype('f4')   # (the records are over the calm sea, like the water's own heights)
    if beside:   # (the highest water in a circle of that radius, instead of the one right here)
        n = round(beside / ST); y, x = np.mgrid[-n:n + 1, -n:n + 1]; return np.where((a := cv2.dilate(least, (x * x + y * y <= n * n).astype('u1'))) > -90, a + OVERIT, -99).astype('f4')
    return np.where(least > -90, least + WAVE, -99).astype('f4')
least = highest(os.environ.get('WASH')); STORM = [(float(q.split(':', 1)[0]), q.split(':', 1)[1]) for q in os.environ.get('STORM', '').split(',') if q]
eyes = over(H, least); swells, most = [], eyes
for k_, f in STORM: most = np.maximum(most, over(H, np.maximum(np.maximum(least, highest(f)), highest(f, BESIDE) if k_ == 1 else -99))); swells.append(most - eyes)   # (never lower in a rougher sea)
wall, foot, boxes, on = np.zeros(H.shape, bool), np.zeros(H.shape, bool), {}, np.zeros(H.shape, bool); ground = H.copy()
for name in place['buildings']:
    P = [np.concatenate(a) for a in zip(*points(name))] if os.path.exists(f'{data}/{name}/{name}.json') else []
    if not P: continue
    i, j, y, up = P; mine = np.zeros(H.shape, bool); i0, j0 = min(i.min(), 0) - 4, min(j.min(), 0) - 4; full = np.zeros((max(i.max() + 5, ny) - i0, max(j.max() + 5, nx) - j0), bool); inside = np.s_[-i0:ny - i0, -j0:nx - j0]; ci, cj = i.clip(0, ny - 1), j.clip(0, nx - 1); in_ = (ci == i) & (cj == j)   # (full: the whole house, also what of it stands beyond the map, so that its walls close)
    if name in FLOORS:
        f, a = FLOORS[name]; s = in_ & (up > .9) & (abs(y - f) < a); deck = np.zeros(H.shape, bool); deck[i[s], j[s]] = True; deck = nd.binary_closing(deck, iterations=2) & (H < f + .15); on |= deck; ground[deck] = f; high = over(np.where(deck, f, -9).astype('f4'), -99.)
        # (its boards end where the ground beside them lies at the same height; where it lies lower or higher, one is stopped as by a wall)
        eyes = np.where(deck, np.maximum(high, f + EYE), eyes); step = (nd.maximum_filter(ground, 3) - nd.minimum_filter(ground, 3)) > .35; mine |= step & (nd.binary_dilation(deck) & nd.binary_dilation(~deck))
    s = (y > ground[ci, cj] + KNEE) & (y < eyes[ci, cj] + HEAD); full[i[s] - i0, j[s] - j0] = True; whole = mine | full[inside] if name in FLOORS else nd.binary_fill_holes(nd.binary_closing(full, iterations=2))[inside]
    if name in STEPS:   # (what stands no higher than one's chest and is no thin thing: a foot)
        full[:] = False; s &= y > ground[ci, cj] + CHEST; full[i[s] - i0, j[s] - j0] = True; body = nd.binary_fill_holes(nd.binary_closing(full, iterations=2))[inside]; lab, c = nd.label(whole); tower = lab == 1 + np.argmax(nd.sum(whole, lab, np.arange(1, c + 1))); foot |= whole & tower; wall |= whole & (body | ~tower)
    else: wall |= whole
    lab, c = nd.label(whole, np.ones((3, 3))) if name in STEPS else (whole.astype(int), int(whole.any())); lie = np.where(in_, lab[ci, cj], 0)   # (each part of it a box of its own, as high as it is: a rail is no tower)
    for q in range(1, c + 1):
        a, b = np.where(lab == q); part = name if c == 1 or (lab == q).sum() == max((lab == p).sum() for p in range(1, c + 1)) else f'{name} {q}'; boxes[part] = dict(at=[round(v, 2) for v in (x0 + b.min() * ST, x0 + (b.max() + 1) * ST, y0 + a.min() * ST, y0 + (a.max() + 1) * ST)], top=round(float(y[lie == q].max() if c > 1 else y[in_].max()), 2)); print('%-11s stops one on %.1f m2, between E %.1f to %.1f, N %.1f to %.1f, up to %.1f' % (part, len(a) * ST * ST, *boxes[part]['at'], boxes[part]['top']))
# the loose stones on the rim (tools/rim): no ground, a wall round each one's foot; their outlines come with their data
rim = f'{data}/rim/rim.json'; r = json.load(open(rim)) if os.path.exists(rim) else {}
for q in r.get('stones') or [r[k] for k in ('boulder',) if r.get(k)]:
    o = np.array(q['stop'], 'f8'); mask = np.zeros(H.shape, 'u1'); cv2.fillPoly(mask, [np.rint(((o - (x0, y0)) / ST - .5) * 256).astype('i4')], 1, shift=8); wall |= mask > 0; name = 'stone ' + q['name']
    boxes[name] = dict(at=[round(float(v), 2) for v in (o[:, 0].min(), o[:, 0].max(), o[:, 1].min(), o[:, 1].max())], top=q['top']); print('%-13s stops one on %.1f m2, between E %.1f to %.1f, N %.1f to %.1f' % (name, mask.sum() * ST * ST, *boxes[name]['at']))
# how far one is from being stopped
far = lambda ok: nd.distance_transform_edt(np.pad(ok, 1, constant_values=False))[1:-1, 1:-1] * ST
ground2 = bell(ground, .1); rock = land & ((ground2 > SEA - WADE) | on); d = np.minimum(np.minimum(far(rock) - SHORE, np.minimum(far(~wall) - WALL, far(~foot) - FOOT)), far(land) - RIM); keep = far(far(d > .01) <= WIDE) <= WIDE + 1e-6; d = np.minimum(d, np.where(keep, far(keep), 0)); lab, n = nd.label(d > .01); at = lambda e, m: (int((m - y0) / ST), int((e - x0) / ST)); own = lab == lab[at(sx, sn)]; assert d[at(sx, sn)] > 0, 'the spot itself is not walkable'
many = lambda a: a.sum() * ST * ST
# (whatever stops one and is no wall, no water and no rim: said, with its place)
odd = rock & ~own & (far(rock) > SHORE) & (far(~wall) > WALL) & (far(~foot) > FOOT) & (far(land) > RIM); q, c = nd.label(odd); print('stopped though there is no wall, no water and no rim: %.0f m2%s' % (many(odd), ''.join('; %.1f m2 at E %.1f N %.1f' % (many(q == p), E[q == p].mean(), N[q == p].mean()) for p in range(1, c + 1) if many(q == p) > .5)))
print('land over the water\'s stop %.0f m2, of it to be walked on %.0f; not reached from the start %.0f' % (many(rock), many(own), many((d > .01) & ~own))); d = np.where(own, d, 0)
lift = eyes - EYE - ground2; print('the eyes over the ground on it: within 10 cm of %.2f m on %.0f %%, more than .5 m higher on %.1f %%, most %.1f m; lifted by the waves on %.0f m2' % (EYE, 100 * (abs(lift[own]) < .1).mean(), 100 * (lift[own] > .5).mean(), lift[own].max(), many(own & (least > ground2 + EYE))))
# (the finished maps: cells of CELL, a value at each cell's middle, cut to where one can walk and to what one sees from there)
for (k_, f), a in zip(STORM, swells): print('at %.1f of a storm the eyes are higher on %.0f m2, by %.1f m at most' % (k_, many(own & (a > .05)), a[own].max()))
r = round(CELL / ST); fit = lambda a: a[:ny // r * r, :nx // r * r].reshape(ny // r, r, nx // r, r).mean((1, 3))[::-1]
low, up, metres, scale, zero = -2., .005, .02, .04, 10; F = np.clip(np.rint((fit(eyes) - EYE - low) / up), 0, 65535).astype('i4'); L = np.clip(np.rint((fit(eyes) - EYE - fit(np.maximum(ground2, SEA - WADE))) / scale) + zero, 0, 255).astype('i4'); D = np.clip(np.floor(fit(d.astype('f4')) / metres), 0, 255).astype('i4')
SWELL = .05; G = [np.clip(np.rint(fit(a) / SWELL), 0, 255).astype('i4') for a in swells]
D[nd.minimum_filter(fit(d.astype('f4')), 1) <= .01] = 0; mz, mx = F.shape; wx, wz = x0 + CELL / 2, -(y0 + (mz - .5) * CELL)
def pack(s):
    return zlib.compress(b''.join(np.diff(p, axis=1, prepend=0).astype('u1').tobytes() for p in (F[s] & 255, F[s] >> 8, L[s], D[s], *(a[s] for a in G))), 9)
n = round(NEAR / CELL); i, j = round((sx - wx) / CELL) - n, round((-sn - wz) / CELL) - n; near = np.s_[j:j + 2 * n + 1, i:i + 2 * n + 1]; os.makedirs(out, exist_ok=True); size = {}
for f, s in (('walk.bin', np.s_[:, :]), ('near.bin', near)): b = pack(s); open(f'{out}/{f}', 'wb').write(b); size[f] = len(b)
json.dump(dict(of=g.get('of'), sea=SEA, file='walk.bin', nx=mx, nz=mz, step=CELL, x0=round(wx, 4), z0=round(wz, 4), low=low, up=up, metres=metres, lift=[scale, zero], **(dict(storms=[q[0] for q in STORM], swell=SWELL) if STORM else {}), buildings=boxes, near=dict(file='near.bin', nx=2 * n + 1, nz=2 * n + 1, x0=round(wx + i * CELL, 4), z0=round(wz + j * CELL, 4))), open(out + '/walk.json', 'w'), indent=1)
print('walk.bin %d KB, near.bin %d KB' % (size['walk.bin'] / 1e3, size['near.bin'] / 1e3))
if os.environ.get('MAPS'): np.savez(os.environ['MAPS'], eyes=eyes, ground=ground, H=H, d=d, wall=wall, own=own, on=on, least=least, x0=x0, y0=y0, st=ST)
