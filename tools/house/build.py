"""The white building on the ridge east of the spot, newer than the survey: its ground plan is the map's (OpenStreetMap, moved by up to two metres), its heights, the open corner at its entrance, its paint and its pipes are
the panorama's from the lighthouse; the two sides that look away from there are made up.   python build.py <data/house> [encoder basisu]
Its own frame: u along it towards 104.5 degrees, v square to that towards the north, z height. DIRS: how many directions of the sky are asked (160); PARTS: a file for a look at it."""
import os, sys, numpy as np; sys.path[:0] = [os.path.join(os.path.dirname(os.path.abspath(__file__)), d) for d in ('..', '../buildings')]
from mesh import Mesh, write; from paints import *   # noqa: E402
O, A = np.array([87.45, 24.4]), np.radians(104.5); LONG, WIDE, G, EAVE, RIDGE, IN = 17.05, 6.85, 10.0, 15.37, 18.4, (4.32, 2.95); OPEN, DEEP, HEAD = 4.6, 2.5, 14.45   # (the open corner: from v, up to u, under z)
def at(u, v, z): u, v, z = np.broadcast_arrays(np.asarray(u, float), v, z); return np.stack([O[0] + u * np.sin(A) - v * np.cos(A), O[1] + u * np.cos(A) + v * np.sin(A), z], -1)
H, S = EAVE - G, [float(np.hypot(a, RIDGE - EAVE)) for a in (WIDE / 2, *IN)]; CHARTS = dict(south=(17.3, 5.5), north=(17.3, 5.5), west=(7, 5.5), east=(7, 5.5), nook=(5, 5.5), slopes=(17.6, 4.8), slopen=(17.6, 4.8), slopew=(7.4, 5.6), slopee=(7.4, 4.5), pipe=(1, .5))
def shape():
    m = Mesh(); f = lambda P, chart, uv: m.quad(at(*np.array(P, float).T), uv, chart); r = lambda a, b, z0, z1: [(a, z0 - G), (b, z0 - G), (b, z1 - G), (a, z1 - G)]; wall = lambda p, q, z0, z1, chart, a: f([(*p, z0), (*q, z0), (*q, z1), (*p, z1)], chart, r(a, a + float(np.hypot(*np.subtract(p, q))), z0, z1))
    wall((0, 0), (LONG, 0), G, EAVE, 'south', 0); wall((LONG, 0), (LONG, WIDE), G, EAVE, 'east', 0); wall((LONG, WIDE), (DEEP, WIDE), G, EAVE, 'north', 0); wall((DEEP, WIDE), (0, WIDE), HEAD, EAVE, 'north', LONG - DEEP)
    wall((0, OPEN), (0, 0), G, EAVE, 'west', WIDE - OPEN); wall((0, WIDE), (0, OPEN), HEAD, EAVE, 'west', 0); wall((DEEP, WIDE), (DEEP, OPEN), G, HEAD, 'nook', 0); wall((DEEP, OPEN), (0, OPEN), G, HEAD, 'nook', 2.4); f([(0, WIDE, HEAD), (DEEP, WIDE, HEAD), (DEEP, OPEN, HEAD), (0, OPEN, HEAD)], 'nook', [(0, 2.2), (2.4, 2.2), (2.4, 0), (0, 0)])   # (its ceiling, looking down)
    o, e = 0., EAVE; a, b, c = (IN[0], WIDE / 2, RIDGE), (LONG - IN[1], WIDE / 2, RIDGE), lambda u, v: (u, v, e)   # (a hipped roof: two long slopes, two short ones)
    f([c(-o, -o), c(LONG + o, -o), b, a], 'slopes', [(0, 0), (LONG, 0), (LONG - IN[1] + o, S[0]), (IN[0] + o, S[0])]); f([c(LONG + o, WIDE + o), c(-o, WIDE + o), a, b], 'slopen', [(0, 0), (LONG, 0), (LONG - IN[0] + o, S[0]), (IN[1] + o, S[0])])
    for P, chart, d in (([c(-o, WIDE + o), c(-o, -o), a], 'slopew', S[1]), ([c(LONG + o, -o), c(LONG + o, WIDE + o), b], 'slopee', S[2])): X = at(*np.array(P, float).T); n = np.cross(X[1] - X[0], X[2] - X[0]); m.tri(X, n / np.linalg.norm(n), [(0, 0), (WIDE, 0), (WIDE / 2 + o, d)], chart, [[0, 1, 2]])
    x, y = [at(*k, 0) - at(0, 0, 0) for k in ((1, 0), (0, 1))]
    for u in (6.4, 7.5, 10.9, 11.9): m.box(at(u, WIDE / 2 - .07, RIDGE - .1), x * .14, [0, 0, .4], -y * -.14, 'pipe', skip=('under',))
    return m
def pictures():
    P = {k: wood(*CHARTS[k], k != 'nook', PALE * .97, .145) for k in ('south', 'north', 'west', 'east', 'nook')}
    for k, x in (('south', (0, LONG)), ('north', (0, LONG)), ('west', (0, WIDE)), ('east', (0, WIDE))): [put(P[k], *CHARTS[k], s - .06, s + .06, 0, 5.5, PALE) for s in x]
    for k in ('slopes', 'slopen', 'slopew', 'slopee'):   # weathered shingles, brown where the rain runs down from the pipes
        c = roof(*CHARTS[k], 1., np.array([.40, .375, .355], 'f4')); w = np.clip(noise(c.shape[:2], .35, 9) * .55 + noise(c.shape[:2], .1, 6) * .35 - .25, 0, 1)[..., None]; P[k] = c * (1 - w * np.array([.38, .47, .6], 'f4'))
    c, (w, h) = P['west'], CHARTS['west']; ny, nx = c.shape[:2]; X, Y = np.meshgrid((np.arange(nx) + .5) * MM, h - (np.arange(ny) + .5) * MM); c[np.hypot(X - (WIDE - 1.45), Y - (15.12 - G)) < .1] = DARK   # (a lamp)
    for x in (4., 9.5): put(P['north'], *CHARTS['north'], x - .5, x + .5, .6, 2.7, np.array([.25, .27, .29]))
    P['pipe'] = np.tile(PALE * .85, (*size(*CHARTS['pipe']), 1)); return {k: np.clip(v, .004, .9).astype('f4') for k, v in P.items()}
if __name__ == '__main__':
    parts = write(sys.argv[1], 'house', shape(), CHARTS, pictures(), MM, dict(south=.45, west=.45, north=.9, east=.9, nook=.4, slopes=.7, slopew=.7, slopen=1.2, slopee=1.2, pipe=.5), (2048, 1280), O, sys.argv[2] if len(sys.argv) > 2 else None, int(os.environ.get('DIRS', 160)))
    if os.environ.get('PARTS'): np.savez(os.environ['PARTS'], **parts)
