"""Where rain would stand and where it would run, from the ground as the page draws it (tools/floor.mjs, 5 cm): every hollow filled to its rim, and how much ground drains through each place.
python tools/rain/hollows.py <the ground's folder> <work folder>   -> <work>/hollows.npz: F the ground, L the water's level where a hollow is full (m; else the ground itself), Q the ground that drains through a cell, m2"""
import sys, json, heapq, numpy as np, numba as nb
SEA = .6   # (what lies lower is the sea: there it all ends)
@nb.njit(cache=True)
def fill(F, sea):
    """Priority flood (Barnes, Lehman and Mulla 2014): from the outlets inwards, always the lowest cell next -> level, and for each cell the one it drains into and the order"""
    ny, nx = F.shape; L = F.copy(); to = np.full(ny * nx, -1, np.int64); done = np.zeros((ny, nx), np.uint8); order = np.empty(ny * nx, np.int64); n = 0; heap = [(0., np.int64(0), np.int64(0))]; heap.pop(); k = 0
    for i in range(ny):
        for j in range(nx):
            if F[i, j] < sea or i == 0 or j == 0 or i == ny - 1 or j == nx - 1:
                edge = i == 0 or j == 0 or i == ny - 1 or j == nx - 1
                if not edge:   # (only the sea's own rim needs to stand in the heap)
                    done[i, j] = 1
                    if not (F[i - 1, j] >= sea or F[i + 1, j] >= sea or F[i, j - 1] >= sea or F[i, j + 1] >= sea): order[n] = i * nx + j; n += 1; continue
                done[i, j] = 1; heapq.heappush(heap, (float(F[i, j]), np.int64(k), np.int64(i * nx + j))); k += 1
    while heap:
        h, _, c = heapq.heappop(heap); order[n] = c; n += 1; i = c // nx; j = c % nx
        for di in range(-1, 2):
            for dj in range(-1, 2):
                a = i + di; b = j + dj
                if a < 0 or b < 0 or a >= ny or b >= nx or done[a, b]: continue
                done[a, b] = 1; to[a * nx + b] = c; L[a, b] = max(F[a, b], h); heapq.heappush(heap, (float(L[a, b]), np.int64(k), np.int64(a * nx + b))); k += 1
    return L, to, order[:n]
@nb.njit(cache=True)
def drain(L, to, order, cell):
    """Each cell's ground and all that comes from above, passed on: over a slope to all lower neighbours by how steep it goes there (Quinn 1991, power 1.5: no straight threads eight ways only), in a full hollow the way the flood came"""
    ny, nx = L.shape; Q = np.full(ny * nx, cell); w = np.empty(8)
    for m in range(len(order) - 1, -1, -1):
        c = order[m]; i = c // nx; j = c % nx
        if to[c] < 0: continue
        s = 0.; k = 0
        for di in range(-1, 2):
            for dj in range(-1, 2):
                if di == 0 and dj == 0: continue
                a = i + di; b = j + dj; d = 0.
                if 0 <= a < ny and 0 <= b < nx: d = (L[i, j] - L[a, b]) / (1.41421356 if di and dj else 1.)
                w[k] = d ** 1.5 if d > 1e-4 else 0.; s += w[k]; k += 1
        if s <= 0: Q[to[c]] += Q[c]; continue
        k = 0
        for di in range(-1, 2):
            for dj in range(-1, 2):
                if di == 0 and dj == 0: continue
                if w[k] > 0: Q[(i + di) * nx + j + dj] += Q[c] * w[k] / s
                k += 1
    return Q.reshape(ny, nx)
if __name__ == '__main__':
    floor, work = sys.argv[1:3]; g = json.load(open(floor + '/floor.json')); F = np.fromfile(floor + '/floor.f32', 'f4').reshape(g['ny'], g['nx']).astype('f8')
    L, to, order = fill(F, SEA); Q = drain(L, to, order, g['st'] ** 2); d = L - F; st = g['st']; land = F > SEA
    print('land m2 %.0f, under water %.0f m2, %.1f m3; deeper than 1, 2, 5, 10 cm: %s m2' % (land.sum() * st * st, (d > .002).sum() * st * st, d.sum() * st * st, [(d > t).sum() * st * st // 1 for t in (.01, .02, .05, .1)]), 'drains, m2, 50 90 99 99.9 %', np.percentile(Q[land], [50, 90, 99, 99.9]).round(2))
    np.savez(work + '/hollows.npz', F=F.astype('f4'), L=L.astype('f4'), Q=Q.astype('f4'), x0=g['x0'], y0=g['y0'], st=st)
