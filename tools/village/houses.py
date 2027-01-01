"""The village's houses as simple bodies: which of the map's buildings one sees from where one may walk, each cut into up to three blocks with a gabled or a flat roof, its heights from the survey.
  python tools/village/houses.py <openstreetmap.json> <heights.npz: top, ground [rows from the south, metres], x0, y0 (south-west corner)> <data/walk> <out.json>
out: [{ id, church, blocks: [{ o: middle [E, N], a: the ridge's bearing (degrees), long, wide, ground, eave, ridge }], far: metres from the lighthouse }]"""
import json, os, sys, numpy as np, cv2; from pyproj import Transformer
HERE = os.path.dirname(os.path.abspath(__file__)); place = json.load(open(os.path.join(HERE, '../../web/src/shared/place.json'))); OWN = {358581448, 358581268, 1541066986}   # (the lighthouse, the restaurant, the white building: built one by one)
def outlines(file):
    T = Transformer.from_crs(4326, place['origin']['epsg'], always_xy=True); O = np.array([place['origin']['east'], place['origin']['north']]); E = json.load(open(file))['elements']; N = {e['id']: (e['lon'], e['lat']) for e in E if e['type'] == 'node'}
    for e in E:
        t = e.get('tags', {})
        if e['type'] != 'way' or 'building' not in t or e['id'] in OWN: continue
        g = [(p['lon'], p['lat']) for p in e['geometry']] if e.get('geometry') else [N[n] for n in e['nodes'] if n in N]; yield e['id'], t, np.array([T.transform(*q) for q in g[:-1]]) - O
def blocks(P, most=3, st=.25):
    """an outline as rectangles along its longest side, the largest first: [(u0, u1, v0, v1)], the frame"""
    d = np.roll(P, -1, 0) - P; k = np.hypot(*d.T).argmax(); a = np.arctan2(d[k, 0], d[k, 1]); X, Y = np.array([np.sin(a), np.cos(a)]), np.array([-np.cos(a), np.sin(a)]); c = P.mean(0); Q = np.stack([(P - c) @ X, (P - c) @ Y], 1); lo = Q.min(0) - st; n = np.ceil((Q.max(0) + st - lo) / st).astype(int)
    m = np.zeros((n[1], n[0]), 'u1'); cv2.fillPoly(m, [np.rint((Q - lo) / st * 16 - 8).astype('i4')], 1, shift=4); out, all_ = [], m.sum()
    while len(out) < most and m.sum() > max(.08 * all_, 4 / st ** 2 * .5):
        h, best = np.zeros(n[0], int), (0,)
        for j in range(n[1]):   # (the largest rectangle of ones: a stack of rising columns)
            h = (h + 1) * m[j]; s = []
            for i in range(n[0] + 1):
                x = h[i] if i < n[0] else 0; b = i
                while s and s[-1][1] >= x: b, y = s.pop(); best = max(best, (y * (i - b), b, i, j - y + 1, j + 1))
                s.append((b, x))
        A, i0, i1, j0, j1 = best
        if min(i1 - i0, j1 - j0) * st < 1.6: break
        out.append((lo[0] + i0 * st, lo[0] + i1 * st, lo[1] + j0 * st, lo[1] + j1 * st)); m[j0:j1, i0:i1] = 0
    return out, c, X, Y, a
if __name__ == '__main__':
    osm, heights, walk, out = sys.argv[1:5]; D = np.load(heights); top, gnd, x0, y0 = np.nan_to_num(D['top'], nan=-9.), D['ground'], float(D['x0']), float(D['y0']); cell = lambda E, N: (np.clip((np.asarray(N) - y0).astype(int), 0, top.shape[0] - 1), np.clip((np.asarray(E) - x0).astype(int), 0, top.shape[1] - 1))
    w = json.load(open(walk + '/walk.json')); d = np.frombuffer(open(walk + '/walk.bin', 'rb').read(), 'u1')[w['nx'] * w['nz'] * 2:].reshape(w['nz'], w['nx']); h = np.frombuffer(open(walk + '/walk.bin', 'rb').read(), '<u2', w['nx'] * w['nz']).reshape(w['nz'], w['nx']) / 1000 + w['low']
    j, i = np.where(d > 15); k = np.random.default_rng(3).choice(len(j), 90, replace=False); eyes = [(w['x0'] + i[q] * w['step'], -(w['z0'] + j[q] * w['step']), h[j[q], i[q]] + 1.5) for q in k]; found = []
    def seen(p, z):   # from how many of the places one sees a point
        n = 0
        for e in eyes: L = np.hypot(p[0] - e[0], p[1] - e[1]); t = np.arange(3, L - 9, .8) / L; r = top[cell(e[0] + (p[0] - e[0]) * t, e[1] + (p[1] - e[1]) * t)]; n += bool((r < e[2] + (z - e[2]) * t).all())
        return n
    for id, tag, P in outlines(osm):
        c = P.mean(0)
        if np.hypot(*c) > 640 or len(P) < 4: continue
        parts, c, X, Y, a = blocks(P); B = []
        for u0, u1, v0, v1 in parts:
            turned = v1 - v0 > (u1 - u0) * 1.02; L, W = (v1 - v0, u1 - u0) if turned else (u1 - u0, v1 - v0); o = c + X * (u0 + u1) / 2 + Y * (v0 + v1) / 2; ax, ay = (Y, -X) if turned else (X, Y)
            g = np.mgrid[-L / 2 + .6:L / 2 - .59:max(3, int(L)) * 1j, -W / 2 + .6:W / 2 - .59:max(3, int(W)) * 1j].reshape(2, -1); q = o + g[0][:, None] * ax + g[1][:, None] * ay; z = top[cell(*q.T)]
            ring = o + np.array([[x, y] for x in (-L / 2 - 1.5, 0, L / 2 + 1.5) for y in (-W / 2 - 1.5, 0, W / 2 + 1.5) if x or y]) @ np.stack([ax, ay]); ground = float(np.nanpercentile(gnd[cell(*ring.T)], 25)); ridge = float(np.percentile(z, 96)); s = float(np.clip(-np.polyfit(np.abs(g[1]), z, 1)[0], 0, 1.3))   # (how steeply it falls away from its middle line)
            if ridge - ground < 1.8: continue
            eave = max(ridge - s * W / 2, ground + 1.9, ridge - 6) if s > .16 else ridge; B.append(dict(o=o.round(2).tolist(), a=round(float(np.degrees(np.arctan2(ax[0], ax[1]))), 2), long=round(L, 2), wide=round(W, 2), ground=round(ground, 2), eave=round(eave, 2), ridge=round(ridge, 2)))
        if not B: continue
        n = seen(np.array(B[0]['o']), max(b['ridge'] for b in B) - .3)
        if n: found.append(dict(id=id, church=tag.get('building') == 'church' or tag.get('amenity') == 'place_of_worship', far=round(float(np.hypot(*c)), 0), seen=n, blocks=B))
    found.sort(key=lambda h: h['far']); json.dump(found, open(out, 'w'), indent=0); print(len(found), 'houses,', sum(len(f['blocks']) for f in found), 'blocks')
