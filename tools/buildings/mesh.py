"""A building as the page takes it: a mesh whose pieces name their charts (Mesh), cut fine enough to hold the light at its corners (cut), all charts on one picture (pack), written with it (write).
  <name>.json: { meshes: { paint, glass, wire (where there is any) }, picture, axis }, <name>.bin: for each mesh position (float32 x 3), normal (snorm8 x 4), uv (unorm16 x 2), light (unorm8 x 4: sun, sky, thrown back), index (uint32)
  wire (rods of the kind 'wire', all of one radius, four sides): bands two corners wide along the rods' middle lines, for the page to spread towards the eye: position the middle line, normal its direction, light's fourth number the side, 0 or 1; radius in metres"""
import os, json, subprocess, time, numpy as np, cv2; import tone; from light import light
class Mesh:
    def __init__(s): s.P, s.N, s.UV, s.chart, s.T, s.kind = [], [], [], [], [], []; s.n = 0
    def tri(s, P, N, UV, chart, T, kind='paint'):
        P = np.asarray(P, float); m = len(P); s.P.append(P); s.N.append(np.broadcast_to(np.asarray(N, float), P.shape).copy()); s.UV.append(np.asarray(UV, float)); s.chart += [chart] * m; s.T.append(np.asarray(T) + s.n); s.kind += [kind] * len(T); s.n += m
    def quad(s, P, UV, chart, kind='paint', N=None):
        """four corners, seen from outside: lower left, lower right, upper right, upper left"""
        P = np.asarray(P, float); n = np.cross(P[1] - P[0], P[3] - P[0]) if N is None else np.asarray(N, float); 
        if np.linalg.norm(n) < 1e-9: n = np.cross(P[2] - P[1], P[3] - P[1])
        s.tri(P, n / np.linalg.norm(n), UV, chart, [[0, 1, 2], [0, 2, 3]], kind)
    def box(s, o, x, y, z, chart, at=(0, 0), kind='paint', skip=()):
        """a block: corner o, edges x (right), y (up), z (towards the viewer), each a vector; every side takes its paint from the chart at `at`, in metres"""
        o, x, y, z = [np.asarray(v, float) for v in (o, x, y, z)]; L = [np.linalg.norm(v) for v in (x, y, z)]; u, v = at
        S = dict(front=(o + z, x, y, L[0], L[1]), back=(o + x, -x, y, L[0], L[1]), left=(o, z, y, L[2], L[1]), right=(o + x + z, -z, y, L[2], L[1]), top=(o + z + y, x, -z, L[0], L[2]), under=(o, x, z, L[0], L[2]))
        for k, (a, b, c, w, h) in S.items():
            if k not in skip: s.quad([a, a + b, a + b + c, a + c], [(u, v), (u + w, v), (u + w, v + h), (u, v + h)], chart, kind)
def rod(m, a, b, r, chart, sides=6, at=(0, 0), kind='paint'):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L = np.linalg.norm(d); d /= L; u = np.cross(d, [0, 0, 1.] if abs(d[2]) < .9 else [1., 0, 0]); u /= np.linalg.norm(u); v = np.cross(d, u); an = np.arange(sides + 1) / sides * 2 * np.pi; R = np.cos(an)[:, None] * u + np.sin(an)[:, None] * v
    P = np.concatenate([a + R * r, b + R * r]); n = sides + 1; T = [t for i in range(sides) for t in ([i, i + 1, n + i + 1], [i, n + i + 1, n + i])]; UV = np.concatenate([np.stack([at[0] + an * r, np.full(n, at[1])], -1), np.stack([at[0] + an * r, np.full(n, at[1] + L)], -1)]); m.tri(P, np.concatenate([R, R]), UV, chart, T, kind)
def cut(P, N, UV, ch, T, kind, most):   # longest edge halved until it is short enough (both triangles beside an edge halve it alike)
    P, N, UV, T = [np.asarray(a) for a in (P, N, UV, T)]; ch = np.array(ch); kind = np.array(kind)
    for _ in range(12):
        L = np.stack([np.linalg.norm(P[T[:, i]] - P[T[:, (i + 1) % 3]], axis=1) for i in range(3)], 1); lim = np.array([most.get(c, 9.) for c in ch[T[:, 0]]]); long_ = L > lim[:, None]
        if not long_.any(): break
        E = {}; new = []; nt = []; nk = []
        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in E: E[k] = len(P) + len(new); new.append(k)
            return E[k]
        for t, l, k in zip(T, long_, kind):
            if not l.any(): nt.append(t); nk.append(k); continue
            e = [mid(t[i], t[(i + 1) % 3]) if l[i] else None for i in range(3)]; a, b, c = t; n = sum(x is not None for x in e)
            if n == 3: q = [(a, e[0], e[2]), (e[0], b, e[1]), (e[2], e[1], c), (e[0], e[1], e[2])]
            elif n == 2: i = [x is None for x in e].index(True); r0, r1, r2 = t[(i + 2) % 3], t[i], t[(i + 1) % 3]; m0, m1 = e[(i + 2) % 3], e[(i + 1) % 3]; q = [(r0, m0, m1), (m0, r1, r2), (m0, r2, m1)]   # (r0 the corner between the two halved edges)
            else: i = [x is not None for x in e].index(True); q = [(t[i], e[i], t[(i + 2) % 3]), (e[i], t[(i + 1) % 3], t[(i + 2) % 3])]
            nt += q; nk += [k] * len(q)
        M = np.array(new); P = np.concatenate([P, (P[M[:, 0]] + P[M[:, 1]]) / 2]); n = N[M[:, 0]] + N[M[:, 1]]; N = np.concatenate([N, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)]); UV = np.concatenate([UV, (UV[M[:, 0]] + UV[M[:, 1]]) / 2]); ch = np.concatenate([ch, ch[M[:, 0]]]); T = np.array(nt); kind = np.array(nk)
    return P, N, UV, ch, T, kind
def pack(sizes, W, pad=8, step=2):   # the tall ones first, each as low as the rim of what lies there already lets it
    rim, at = np.zeros(W // step, int), {}
    for k, (w, h) in sorted(sizes.items(), key=lambda q: -q[1][1]):
        n = -(-(w + pad) // step); y = np.lib.stride_tricks.sliding_window_view(rim, n).max(1); i = int(y.argmin()); at[k] = (i * step + pad // 2, int(y[i]) + pad // 2); rim[i:i + n] = y[i] + h + pad
    return at, int(rim.max())
def lit(m, fine, dirs, inset):
    """a mesh cut fine enough, with the light at its corners: P, N, UV, ch, T, kind, L"""
    whole, faces, kinds = np.concatenate(m.P), np.concatenate(m.T), np.array(m.kind); P, N, UV, ch, T, kind = cut(whole, np.concatenate(m.N), np.concatenate(m.UV), m.chart, faces, m.kind, fine)
    solid = np.isin(kinds, ['paint', 'lamp', 'glass', 'block']) & ~np.isin(np.array(m.chart)[faces[:, 0]], ['chain']); c, n = np.zeros_like(P), np.zeros(len(P)); [(np.add.at(c, T[:, i], P[T].mean(1)), np.add.at(n, T[:, i], 1)) for i in range(3)]; c = c / np.maximum(n, 1)[:, None] - P; L = light(whole, faces[solid], P + c * np.minimum(1, inset / np.maximum(np.linalg.norm(c, axis=1), 1e-9))[:, None], N, dirs)   # (asked a little inside each face, where no neighbour touches it)
    return P, N, UV, ch, T, kind, L
def poured(W, N, uv, L, I):   # a mesh as the page reads it, each part at a whole number of four bytes
    parts = dict(position=W.astype('<f4').tobytes(), normal=np.pad(np.rint(N * 127).clip(-127, 127).astype('i1'), ((0, 0), (0, 1))).tobytes(), uv=np.rint(uv.clip(0, 1) * 65535).astype('<u2').tobytes(), light=np.rint(L.clip(0, 1) * 255).astype('u1').tobytes(), index=I.astype('<u4').tobytes()); return {k: b + b'\0' * (-len(b) % 4) for k, b in parts.items()}
def write(out, name, m, charts, pics, mm, fine, size, axis, basisu=None, dirs=160, more=None, inset=.03, fourth=None, last=()):
    """m: Mesh, or a list of them, each lit by itself (houses that stand far apart); charts: { chart: (width, height) in metres }; pics: { chart: base colour, rows from the top }, mm metres a point; fine: { chart: longest edge }; more(P, N, ch, L): what else to do to the light;
    fourth(ch, L): the light's fourth number, 0 to 1 (else 0); last: charts whose triangles stand last in the index (meshes.paint.last: how many numbers of it). Returns the parts, for look.py"""
    t0 = time.time(); each = [lit(q, fine, dirs, inset) for q in (m if isinstance(m, list) else [m])]; first = np.cumsum([0] + [len(e[0]) for e in each]); P, N, UV, ch, kind, L = [np.concatenate([e[i] for e in each]) for i in (0, 1, 2, 3, 5, 6)]; T = np.concatenate([e[4] + k for e, k in zip(each, first)]); print(f'{name}: {len(P)} corners, {len(T)} triangles')
    at, high = pack({k: v.shape[1::-1] for k, v in pics.items()}, size[0]); assert high <= size[1], high; A = np.full((size[1], size[0], 3), .6, 'f4')
    for k, v in pics.items():   # (each chart carried a little past its own rim)
        x, y = at[k]; x0, y0 = max(x - 4, 0), max(y - 4, 0); e = np.pad(v, ((y - y0, 4), (x - x0, 4), (0, 0)), mode='edge'); e = e[:size[1] - y0, :size[0] - x0]; A[y0:y0 + e.shape[0], x0:x0 + e.shape[1]] = e
    uv = np.array([[(at[c][0] + u / mm) / size[0], (at[c][1] + (charts[c][1] - v) / mm) / size[1]] for c, (u, v) in zip(ch, UV)]); lim = np.array([[at[c][0], at[c][1], at[c][0] + pics[c].shape[1], at[c][1] + pics[c].shape[0]] for c in ch]) / np.array([size[0], size[1]] * 2); uv = np.clip(uv, lim[:, :2] + 1e-4, lim[:, 2:] - 1e-4)
    if more: more(P, N, ch, L)
    print('   light done after %.0f s' % (time.time() - t0)); os.makedirs(out, exist_ok=True); W = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1); Nw = np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1); blob, meta, off = [], {}, 0
    def put(e, W, N, uv, L, I):
        nonlocal off
        for k, b in poured(W, N, uv, L, I).items(): e[k] = off; blob.append(b); off += len(b)
    for part, sel in (('paint', np.isin(kind, ['paint', 'lamp'])), ('glass', np.isin(kind, ['glass', 'pane'])), ('wire', kind == 'wire')):
        if not sel.any(): continue
        if part == 'wire':
            r = np.unique(T[sel]).reshape(-1, 2, 5)[:, :, :4]; c = W[r].mean(2); d = c[:, 1] - c[:, 0]; d /= np.linalg.norm(d, axis=1, keepdims=True); n = len(r); two = lambda a: np.repeat(a.reshape(2 * n, -1), 2, 0); c4 = two(c)
            meta[part] = e = dict(vertices=4 * n, triangles=2 * n, radius=round(float(np.linalg.norm(W[r[0, 0]] - c[0, 0], axis=1).mean()), 5), box=dict(min=c4.min(0).round(3).tolist(), max=c4.max(0).round(3).tolist()))
            put(e, c4, two(np.repeat(d[:, None], 2, 1)), two(uv[r].mean(2)), np.c_[two(L[r].mean(2)), np.tile([0., 1.], 2 * n)], (np.array([0, 1, 3, 0, 3, 2]) + 4 * np.arange(n)[:, None]).reshape(-1, 3)); continue
        t = T[sel]; ids, inv = np.unique(t.ravel(), return_inverse=True); inv = inv.reshape(-1, 3); e = dict(vertices=len(ids), triangles=len(t), box=dict(min=W[ids].min(0).round(3).tolist(), max=W[ids].max(0).round(3).tolist()))
        if part == 'glass': pane = kind[sel] == 'pane'; e['panes'] = int(pane.sum()) * 3; inv = inv[np.argsort(pane, kind='stable')]   # (the panes one sees through last)
        if part == 'paint' and len(last): end = np.isin(ch[t[:, 0]], list(last)); e['last'] = int(end.sum()) * 3; inv = inv[np.argsort(end, kind='stable')]
        put(e, W[ids], Nw[ids], uv[ids], np.c_[L[ids], fourth(ch[ids], L[ids]) if fourth else np.zeros(len(ids))], inv); meta[part] = e
    open(f'{out}/{name}.bin', 'wb').write(b''.join(blob)); im = np.rint(tone.encode(A) * 255).clip(0, 255).astype('u1'); files = {}
    if basisu:
        for file, s in (('colour', 1), ('colour-small', 4)):
            p = f'{out}/{file}.png'; cv2.imwrite(p, cv2.resize(im, None, fx=1 / s, fy=1 / s, interpolation=cv2.INTER_AREA)[:, :, ::-1]); r = subprocess.run([basisu, '-ktx2', '-uastc', '-uastc_level', '1', '-uastc_rdo_l', '1.5', '-mipmap', '-mip_clamp', '-mip_srgb', '-file', p, '-output_file', f'{out}/{file}.ktx2'], capture_output=True, text=True); os.remove(p); assert os.path.exists(f'{out}/{file}.ktx2'), r.stdout[-800:]; files[file] = os.path.getsize(f'{out}/{file}.ktx2')
    json.dump(dict(about='x east, y up, z minus north; metres; the picture is base colour, the light (sun, sky, thrown back) stands at the corners', made=time.strftime('%Y-%m-%d %H:%M'), axis=[float(axis[0]), float(-axis[1])], file=f'{name}.bin', bytes=off, meshes=meta, picture=dict(file='colour.ktx2', small='colour-small.ktx2', size=list(size))), open(f'{out}/{name}.json', 'w'), indent=1); print('   written', off, files, '%.0f s' % (time.time() - t0))
    return dict(P=P, T=T, N=N, UV=UV, uv=uv, L=L, kind=kind, ch=ch, A=im)
