"""The village north and east of the lighthouse, seen from 75 m and more: bodies and roofs after the map and the survey (houses.py), paint after a photograph from the lighthouse where it shows a house, else made up;
doors, windows and chimneys are made up in the way of the place.   python tools/village/build.py <village.json> <data/village> [encoder basisu]
DIRS: how many directions of the sky are asked (80); PARTS: a file for a look at it."""
import json, os, sys, numpy as np, cv2; sys.path[:0] = [os.path.join(os.path.dirname(os.path.abspath(__file__)), d) for d in ('..', '../buildings')]
from mesh import Mesh, write, rod; from paints import wood, roof, size, noise, put, PALE, DARK, MM   # noqa: E402
# what the photograph shows: walls, roof; windows in rows a side (0: none), a chimney
SEEN = {358581273: ('sage', 'grey', 1, 0), 358581477: ('white', 'grey', 1, 0), 358581327: ('pale', 'grey', 1, 0), 358581466: ('worn', 'black', 1, 1), 358581369: ('rose', 'pale', 1, 0), 358581459: ('white', 'moss', 0, 0), 358581401: ('white', 'black', 2, 1), 358581432: ('white', 'grey', 2, 1),
        358581350: ('white', 'grey', 1, 0), 358581416: ('white', 'grey', 2, 0), 358581455: ('green', 'brown', 2, 0), 358581353: ('worn', 'brown', 2, 1), 358581256: ('white', 'red', 1, 0), 358581286: ('white', 'grey', 0, 0)}
# by hand after the photograph, where the map's outline or the survey's metre cells don't give the house: { o, a, long, wide, ground, eave, ridge } as in houses.py
B = lambda E, N, a, long, wide, ground, eave, ridge: dict(o=[E, N], a=a, long=long, wide=wide, ground=ground, eave=eave, ridge=ridge)
HAND = {358581273: [B(96.05, 179.76, -59.1, 13.75, 7.5, 6.2, 8.75, 12.2), B(88.6, 184.2, -59.1, 3.9, 6.2, 6.2, 8.75, 10.9), B(103.6, 175.2, -59.1, 3.8, 6.4, 6.2, 8.75, 10.6), B(91.8, 179.1, 30.9, 4., 3.4, 6.2, 8.7, 10.7)],
        358581327: [B(85.34, 119.14, 103.56, 9.5, 4., 7.65, 11.1, 11.1)], 358581256: [B(245.56, 353.46, 127.45, 13.1, 8.25, 9.26, 16.4, 21.9), B(253.2, 347.6, 127.45, 6., 7., 9.26, 15.6, 19.6)]}
SPIRE = {358581256: (-3.9, 29.7)}   # (the church: how far from its middle along the ridge, and how high the tip)
POLES = [(92, 122, 7.9, 17.2), (90, 140, 5.8, 16.2), (102, 149, 5.6, 15.9), (88, 174, 6.4, 16.8), (128, 124, 7.8, 17.1), (78, 191, 5., 14.9), (83, 288, 5.4, 13.9), (70, 311, 4.3, 13.7)]   # (their bearings are the photograph's, their distances chosen: E, N, ground, top)
WALLS = dict(white=[.78, .78, .76], sage=[.24, .32, .30], worn=[.36, .34, .32], pale=[.56, .53, .49], rose=[.50, .33, .31], green=[.17, .20, .17], ochre=[.52, .36, .13], red=[.33, .05, .045]); ROOFS = dict(grey=[.15, .147, .145], black=[.035, .036, .04], brown=[.12, .095, .08], moss=[.15, .16, .11], red=[.36, .035, .035], pale=[.42, .41, .40])
LONG, HIGH = 8., 9.; CHARTS = {**{'w-' + k: (LONG, HIGH) for k in WALLS}, **{'r-' + k: (LONG, HIGH) for k in ROOFS}, 'window': (1.3, 1.7), 'door': (1.2, 2.2), 'trim': (2., .4), 'brick': (1., 2.), 'pole': (1., 9.)}; SINK = 1.6
def house(h, rng):
    m = Mesh(); wall, top, rows, chimney = SEEN.get(h['id'], (rng.choice(['white', 'white', 'worn', 'ochre', 'red', 'sage']), rng.choice(['grey', 'black', 'brown']), 1 + (h['blocks'][0]['eave'] - h['blocks'][0]['ground'] > 4.6), rng.random() < .5))
    for k, b in enumerate(HAND.get(h['id'], h['blocks'])):
        a = np.radians(b['a']); X, Y, o = np.array([np.sin(a), np.cos(a)]), np.array([-np.cos(a), np.sin(a)]), np.array(b['o']); L, W, g, e, r = b['long'], b['wide'], b['ground'], b['eave'], b['ridge']; at = lambda u, v, z: np.array([*(o + X * u + Y * v), z]); flat = r - e < .3
        if flat and W > 5 and h['id'] not in HAND: e, flat = r - .3 * W, False   # (the metre cells smooth a low gable away)
        def side(p, q, z0, z1, chart, out=0., v0=0.):   # an upright strip from p to q seen from outside, in lengths the chart holds
            p, q = np.array(p, float), np.array(q, float); n = int(np.ceil(np.hypot(*(q - p)) / LONG)); w = np.hypot(*(q - p)) / n; t = (q - p) / np.hypot(*(q - p)); s = np.array([t[1], -t[0]]) * out
            for i in range(n): c, d = p + (q - p) * i / n + s, p + (q - p) * (i + 1) / n + s; m.quad([at(*c, z0), at(*d, z0), at(*d, z1), at(*c, z1)], [(0, v0), (w, v0), (w, v0 + z1 - z0), (0, v0 + z1 - z0)], chart)
        C = [(-L / 2, -W / 2), (L / 2, -W / 2), (L / 2, W / 2), (-L / 2, W / 2)]; high = min(e - g + SINK, HIGH)
        for i in range(4):
            p, q = C[i], C[(i + 1) % 4]; side(p, q, g - SINK, g - SINK + high, 'w-' + wall); w = np.hypot(*np.subtract(q, p)); t = np.subtract(q, p) / w
            if e - g > 2.2 and rows and k < 2:
                n = max(1, int(w // 2.7)); door = i == 0 and k == 0
                for j in range(n):
                    c = np.array(p) + t * w * (j + .5) / n
                    for s in range(min(rows, int((e - g) // 2.4))):
                        d = door and j == n // 2 and s == 0; ww, wh = CHARTS['door' if d else 'window']; z = g + (.1 if d else .8 + 2.7 * s)
                        if z + wh < e: u0, u1 = c - t * ww / 2, c + t * ww / 2; f = np.array([t[1], -t[0]]) * .04; m.quad([at(*(u0 + f), z), at(*(u1 + f), z), at(*(u1 + f), z + wh), at(*(u0 + f), z + wh)], [(0, 0), (ww, 0), (ww, wh), (0, wh)], 'door' if d else 'window')
            side(np.array(p) - t * .1, np.array(q) + t * .1, e - .24, e - .02, 'trim', .06) if not flat else side(p, q, e - .1, e + .25, 'trim', .05)
        n = int(np.ceil((L + .6) / LONG))
        if flat: [m.quad([at(-L / 2 + L * i / n, -W / 2, e), at(-L / 2 + L * (i + 1) / n, -W / 2, e), at(-L / 2 + L * (i + 1) / n, W / 2, e), at(-L / 2 + L * i / n, W / 2, e)], [(0, 0), (L / n, 0), (L / n, min(W, HIGH)), (0, min(W, HIGH))], 'r-' + top) for i in range(n)]; continue
        lap = .3; slope = (r - e) / (W / 2); low = e - lap * slope; S = np.hypot(W / 2 + lap, r - low); A = L / 2 + .3
        for s in (-1, 1):
            u = [np.array([-A + 2 * A * i / n, -A + 2 * A * (i + 1) / n]) * -s for i in range(n)]
            for c, d in u: w = abs(d - c); m.quad([at(c, s * (W / 2 + lap), low), at(d, s * (W / 2 + lap), low), at(d, 0, r), at(c, 0, r)], [(0, 0), (w, 0), (w, S), (0, S)], 'r-' + top); m.quad([at(d, s * (W / 2 + lap), low - .05), at(c, s * (W / 2 + lap), low - .05), at(c, 0, r - .05), at(d, 0, r - .05)], [(0, 0), (.4, 0), (.4, .3), (0, .3)], 'trim')
            x = s * L / 2; P = [at(x, s * W / 2, e), at(x, -s * W / 2, e), at(x, 0, r)] if s < 0 else [at(x, -s * W / 2, e), at(x, s * W / 2, e), at(x, 0, r)]; P = np.array(P); N = np.cross(P[1] - P[0], P[2] - P[0]); m.tri(P, N / np.linalg.norm(N), [(0, 0), (min(W, LONG), 0), (min(W, LONG) / 2, r - e)], 'w-' + wall, [[0, 1, 2]])
            for t in (-1, 1): y = s * (L / 2 + .31); q = [at(y, t * (W / 2 + lap), low - .2), at(y, 0, r - .2), at(y, 0, r + .02), at(y, t * (W / 2 + lap), low + .02)]; q = q if s * t < 0 else [q[1], q[0], q[3], q[2]]; m.quad(q, [(0, 0), (1.9, 0), (1.9, .3), (0, .3)], 'trim')   # (the white boards under the gable)
            if r - e > 1.9 and rows and k < 2: c = at(x + s * .04, 0, e - .35); t = np.array([*(Y * s), 0]); m.quad([c - t * .5, c + t * .5, c + t * .5 + [0, 0, 1.4], c - t * .5 + [0, 0, 1.4]], [(.1, .1), (1.2, .1), (1.2, 1.6), (.1, 1.6)], 'window')
        if chimney and k == 0: u = L * .22; m.box(at(u - .3, .3, r - .7), [*(X * .6), 0], [0, 0, 1.7], [*(-Y * .6), 0], 'brick', skip=('under',))
        if k == 0 and h['id'] in SPIRE:
            u, z = SPIRE[h['id']]; C = [(u - 1.4, -1.4), (u + 1.4, -1.4), (u + 1.4, 1.4), (u - 1.4, 1.4)]
            for i in range(4): P = np.array([at(*C[i], r - 1.1), at(*C[(i + 1) % 4], r - 1.1), at(u, 0, z)]); N = np.cross(P[1] - P[0], P[2] - P[0]); m.tri(P, N / np.linalg.norm(N), [(0, 0), (2.8, 0), (1.4, 8.9)], 'r-' + top, [[0, 1, 2]])
    return m
def pole(E, N, g, z): m = Mesh(); rod(m, [E, N, g - 1], [E, N, z], .14, 'pole', 6); m.box([E - .8, N + .1, z - .6], [1.6, 0, 0], [0, 0, .12], [0, -.12, 0], 'trim'); return m
def pictures():
    P = {**{'w-' + k: wood(LONG, HIGH, False, np.array(c, 'f4'), .12) for k, c in WALLS.items()}, **{'r-' + k: roof(LONG, HIGH, 1.4, np.array(c, 'f4')) for k, c in ROOFS.items()}}
    c = P['window'] = np.tile(PALE, (*size(*CHARTS['window']), 1)); [put(c, 1.3, 1.7, x, x + .46, y, y + .66, DARK) for x in (.14, .7) for y in (.14, .9)]; c = P['door'] = np.tile(PALE, (*size(*CHARTS['door']), 1)); put(c, 1.2, 2.2, .14, 1.06, 0, 2.05, np.array([.10, .12, .15]))
    P['trim'] = np.tile(PALE * .95, (*size(*CHARTS['trim']), 1)); P['pole'] = np.tile(np.array([.42, .41, .39], 'f4'), (*size(*CHARTS['pole']), 1)) * np.exp(noise(size(*CHARTS['pole']), .03, 12) * .12)[..., None]; b = P['brick'] = np.tile(np.array([.23, .10, .07], 'f4'), (*size(*CHARTS['brick']), 1)); b *= np.exp(noise(b.shape[:2], .05) * .15)[..., None]; return {k: np.clip(cv2.resize(v.astype('f4'), None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), .004, .9) for k, v in P.items()}
if __name__ == '__main__':
    H = json.load(open(sys.argv[1])); rng = np.random.default_rng(5); parts = write(sys.argv[2], 'village', [house(h, rng) for h in H] + [pole(*p) for p in POLES], CHARTS, pictures(), MM * 2, {k: 3. for k in CHARTS}, (2048, 1024), (float(np.mean([h['blocks'][0]['o'][0] for h in H])), float(np.mean([h['blocks'][0]['o'][1] for h in H]))), sys.argv[3] if len(sys.argv) > 3 else None, int(os.environ.get('DIRS', 80)))
    if os.environ.get('PARTS'): np.savez(os.environ['PARTS'], **parts)
