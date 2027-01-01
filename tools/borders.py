"""Does the finished ground change along a dead straight line? From above (tools/above.mjs): lines of LONG metres and more running straight north or east, on which light or hue makes a step all along and all the same way, as at the edge of a map or a cut piece; those on the edge of one of the page's maps or boxes are named.
python tools/borders.py <pictures of tools/above.mjs> <data> [work folder: the ground from above at 5 cm, ground.npy and ground.jpg]
LIMIT: the least step (logarithm of light, or of red to blue); SHARE: how much of the line has it. All chosen, so that the grass's old border at E 40 comes out first. Exit code 1 when one lies on the edge of a map or a box."""
import sys, os, json, zlib, numpy as np, cv2; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import tone
shots, data = sys.argv[1:3]; work = sys.argv[3] if len(sys.argv) > 3 else None; LIMIT, SHARE, LONG, S = .16, .92, 2.5, .05
A = json.load(open(shots + '/above.json')); W, H = A['size']; q = round(S / A['step']); T = [t for t in A['tiles'] if os.path.exists(f"{shots}/{t['file']}")]; sx, sy = W * A['step'] / 2, H * A['step'] / 2
x0, x1 = [np.floor(f(t['at'][0] for t in T) + d) for f, d in ((min, -sx), (max, sx + 1))]; y0, y1 = [np.floor(f(t['at'][1] for t in T) + d) for f, d in ((min, -sy), (max, sy + 1))]; nx, ny = int((x1 - x0) / S), int((y1 - y0) / S); L = np.zeros((ny, nx, 3), 'f4'); best = np.full((ny, nx), 1e9, 'f4')
yy, xx = np.indices((H // q, W // q)); far = np.maximum(abs(xx + .5 - W / q / 2) / W, abs(yy + .5 - H / q / 2) / H).astype('f4')
for t in T:   # (each place from the picture that has it nearest its middle)
    p = cv2.resize(tone.inverse(tone.decode(cv2.imread(f"{shots}/{t['file']}")[..., ::-1] / 255.)).astype('f4'), (W // q, H // q), interpolation=cv2.INTER_AREA); i, j = round((t['at'][0] - sx - x0) / S), round((y1 - t['at'][1] - sy) / S); a, b = best[j:j + H // q, i:i + W // q], L[j:j + H // q, i:i + W // q]; k = far[:a.shape[0], :a.shape[1]] < a; a[k] = far[:a.shape[0], :a.shape[1]][k]; b[k] = p[:a.shape[0], :a.shape[1]][k]
M = json.load(open(data + '/walk/walk.json')); R = np.cumsum(np.frombuffer(zlib.decompress(open(data + '/walk/walk.bin', 'rb').read()), 'u1').reshape(-1, M['nx']), 1).astype('u1')[3 * M['nz']:4 * M['nz']]; X, Y = np.meshgrid(x0 + (np.arange(nx) + .5) * S, y1 - (np.arange(ny) + .5) * S); on = (cv2.remap((R > 0).astype('f4'), ((X - M['x0']) / M['step']).astype('f4'), ((-Y - M['z0']) / M['step']).astype('f4'), 1, borderValue=0) > .5) & (best < 1e8)
lum = np.log(np.maximum(L @ [.2126, .7152, .0722], .003)); hue = np.log(np.maximum(L[..., 0], .003) / np.maximum(L[..., 2], .003)); F = [np.where(on, a, np.nan).astype('f4') for a in (lum, hue)]
# every straight way along east or north on which the ground changes, whatever made it: at each place the step across (.1 to .5 m on its two sides), kept where the change is sharpest of the half metre on either side; then how much of LONG metres in one line has it, all the same way
seams = [sorted({round(t['at'][k], 3) for t in T}) for k in (0, 1)]; seams = [[(a + b) / 2 for a, b in zip(q, q[1:])] for q in seams]   # (where two of the pictures from above meet: not the page's)
B = []
for name, f in (('land', 'granite/granite.json'), ('beyond', 'beyond/beyond.json')):
    for k, m in json.load(open(f'{data}/{f}'))['maps'].items():
        if 'from' in m and 'size' in m: (a, c), (w, h) = m['from'], m['size']; B.append((f'{name} {k}', a, a + w * m['step'], c, c + h * m['step']))
if os.path.exists(data + '/grass/grass.json'): B.append(('grass', *json.load(open(data + '/grass/grass.json'))['box']))
t = json.load(open(data + '/turf/turf.json')); B.append(('turf', t['x0'], t['x0'] + t['nx'] * t['cell'], -t['z0'] - t['nz'] * t['cell'], -t['z0'])); rows = []
for across in (0, 1):
    for z, what in zip(F, ('light', 'hue')):
        z = z.T if across else z; ok = np.isfinite(z).astype('f4'); v = np.where(ok > 0, z, 0); one = lambda a, k: cv2.filter2D(a, -1, k, borderType=cv2.BORDER_CONSTANT); right = np.zeros((1, 21), 'f4'); right[0, 12:] = 1; left = right[:, ::-1].copy()
        a, b, na, nb = one(v, left), one(v, right), one(ok, left), one(ok, right); d = np.where((na > 6) & (nb > 6), b / np.maximum(nb, 1) - a / np.maximum(na, 1), 0); near = np.zeros((1, 5), 'f4'); n1 = one(v, np.array([[0, 0, 0, .5, .5]], 'f4')) - one(v, np.array([[.5, .5, 0, 0, 0]], 'f4')); g = np.abs(n1) * (na > 8) * (nb > 8)
        peak = (g >= cv2.dilate(g, np.ones((1, 21), 'u1')) - 1e-6) & (g > .04); n = int(LONG / S)
        for sign in (1, -1):
            q = (cv2.dilate((peak & (d * sign > LIMIT / 2)).astype('u1'), np.ones((1, 2), 'u1'))).astype('f4'); run = cv2.blur(q, (1, n), borderType=cv2.BORDER_CONSTANT); step = cv2.blur((d * q).astype('f4'), (1, n), borderType=cv2.BORDER_CONSTANT) / np.maximum(run, 1e-3); score = np.where((run > SHARE) & (abs(step) > LIMIT), run * abs(step), 0)
            while score.max() > 0:
                j, i = np.unravel_index(score.argmax(), score.shape); at, on_ = (y1 - (i + .5) * S, x0 + (j + .5) * S) if across else (x0 + (i + .5) * S, y1 - (j + .5) * S); s_ = float(score[j, i]); r_, st = float(run[j, i]), float(step[j, i]); score[max(0, j - 2 * n):j + 2 * n, max(0, i - 6):i + 7] = 0
                if min((abs(at - k) for k in seams[across]), default=9) < .12: continue
                e, n_ = (on_, at) if across else (at, on_); who = [f"{k} {'SN'[u] if across else 'WE'[u]}" for k, *b_ in B for u in (0, 1) if abs((b_[2 + u] if across else b_[u]) - at) < .16]; rows.append((s_, e, n_, 'east' if across else 'north', what, st, r_, ', '.join(who)))
rows.sort(key=lambda r: -r[0]); odd = [r for r in rows if r[7]]
print('%d straight steps of %g m and more on the walkable land, %d of them on the edge of a map or a box' % (len(rows), LONG, len(odd)))
for r in rows[:25]: print('%s E %.1f N %.1f  running %s, %.0f %% of it: %s changes by %+.0f %%%s' % ('EDGE' if r[7] else '    ', r[1], r[2], r[3], 100 * r[6], r[4], 100 * (np.exp(r[5]) - 1), '  (' + r[7] + ')' if r[7] else ''))
if work:
    os.makedirs(work, exist_ok=True); np.save(work + '/ground.npy', np.where(best[..., None] < 1e8, L, np.nan).astype('f2')); json.dump(dict(x0=x0, y1=y1, step=S), open(work + '/ground.json', 'w')); cv2.imwrite(work + '/ground.jpg', tone.to_photo(L)[..., ::-1])
sys.exit(1 if odd else 0)
