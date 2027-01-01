"""The rain's map for the page (web/src/place/soaked.js), from hollows.npz: python tools/rain/pack.py <work folder> <data>   -> <data>/rain/ground.bin, ground.json
Cells of 10 cm, four bytes each: the water's level where its hollow is as full as FALLS of rain make it (two bytes, UNIT m over LOW; 0: none), how deep the hollow is there at the most (one byte, 2 mm; the whole hollow has one number: from its lowest place up it fills), and how much ground drains through (one byte, log2)."""
import sys, os, json, zlib, numpy as np
from scipy import ndimage as nd
FALLS, UNIT, LOW, DEEP, LEAST, STEP = .06, .002, 0., .002, .04, 2   # (m of rain a hollow has caught at the most, half a night of heavy rain: a large hollow with little ground above it stays half empty; all chosen. LEAST: m2, smaller ones are left to the page's own small pits)
work, data = sys.argv[1:3]; z = np.load(work + '/hollows.npz'); F, L, Q, st, x0, y0 = z['F'].astype('f8'), z['L'].astype('f8'), z['Q'], float(z['st']), float(z['x0']), float(z['y0']); ny, nx = F.shape
# ---- the pools that are there anyway keep their own sheets
M = json.load(open(data + '/pools/pools.json')); raw = open(data + '/pools/pools.bin', 'rb').read(); n = M['vertices']; p = np.frombuffer(raw, '<u2', n * 4).reshape(n, 4); I = np.frombuffer(raw, '<u2', M['indices'], n * 12).reshape(-1, 3); pool = np.zeros((ny, nx), bool)
import cv2
e = (p[:, 0] * M['unit'][0] + M['base'][0] - x0) / st - .5; m = (-(p[:, 2] * M['unit'][2] + M['base'][2]) - y0) / st - .5; t = np.zeros((ny, nx), 'u1')
for a in I[(p[I, 3] > 30000).all(1)]: cv2.fillConvexPoly(t, np.round(np.stack([e[a], m[a]], 1)).astype('i4'), 1)
pool = t > 0
# ---- hollow by hollow
W = (L - F > .002) & (F > .6); lab, k = nd.label(W, np.ones((3, 3))); out = np.zeros((ny, nx)); deep = np.zeros((ny, nx)); kept = poor = 0; area = volume = 0.
for q, s in enumerate(nd.find_objects(lab), 1):
    own = lab[s] == q; f = F[s][own]; full = float(np.median(L[s][own]))
    if own.sum() * st * st < LEAST or pool[s][own].mean() > .1: continue
    supply = max(float(Q[s][own].max()), own.sum() * st * st) * FALLS; h = np.sort(f); level = full; v = np.cumsum(full - h) * st * st
    if v[-1] > supply:   # (the level at which it holds just what it got)
        a, b = h[0], full
        for _ in range(30): c = (a + b) / 2; a, b = (c, b) if np.maximum(c - h, 0).sum() * st * st < supply else (a, c)
        level = a; poor += 1
    wet = own & (F[s] < level); d = level - h[0]
    if wet.sum() * st * st < LEAST or d < .004: continue
    out[s][wet] = level; deep[s][wet] = d; kept += 1; area += wet.sum() * st * st; volume += np.maximum(level - f, 0).sum() * st * st
# ---- on under the rock beside it, but not out over ground that lies lower: the drawn rock cuts the edge
wet = out > 0
for _ in range(5):
    big, bd = nd.maximum_filter(out, 3), nd.maximum_filter(deep * (out > 0), 3); more = (out == 0) & (big > 0) & (F > big - .001); out[more] = big[more]; deep[more] = bd[more]
def cells(a, f): return f(a[:ny // STEP * STEP, :nx // STEP * STEP].reshape(ny // STEP, STEP, nx // STEP, STEP), (1, 3))
g, gd = cells(out, np.max), cells(deep, np.max); lower = cells(np.where((out == 0) & (F < nd.maximum_filter(out, 5) - .004), 1., 0.), np.sum); g[(lower > 1)] = 0
flow = cells(np.where(F > .6, Q, 0), np.max) / st   # (m2 of ground a metre of breadth)
lv = np.where(g > 0, np.clip(np.round((g - LOW) / UNIT), 1, 65535), 0).astype('u2'); dd = np.where(g > 0, np.clip(np.ceil(gd / DEEP), 1, 255), 0).astype('u1'); fl = np.where(flow > 8, np.clip(np.round(np.log2(np.maximum(flow, 1)) * 12), 0, 255) // 6 * 6, 0).astype('u1')
planes = b''.join(np.diff(a.astype('i4'), axis=1, prepend=0).astype('u1').tobytes() for a in (lv & 255, lv >> 8, dd, fl)); b = zlib.compress(planes, 9); os.makedirs(data + '/rain', exist_ok=True); open(data + '/rain/ground.bin', 'wb').write(b)
json.dump(dict(file='ground.bin', bytes=len(b), size=[g.shape[1], g.shape[0]], step=st * STEP, **{'from': [x0, y0]}, unit=UNIT, low=LOW, deep=DEEP, flow=12), open(data + '/rain/ground.json', 'w'))
print(f'{kept} hollows ({poor} not full), {area:.0f} m2, {volume:.1f} m3; packed {len(b) / 1e3:.0f} KB', g.shape, 'cells with flow %.3f' % (fl > 0).mean())
