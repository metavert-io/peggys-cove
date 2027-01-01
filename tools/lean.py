"""The pictures as a phone keeps them: the same pictures, level for level, in blocks of 6 x 6 points (5 x 5 where that is not fine enough) instead of 4 x 4 (ASTC): 3.6 or 5.1 bits a point on the card instead of 8.
python tools/lean.py <data> <work folder> [set/name ...]     without names: every picture of LIST and, of the rock's patches and buildings, every one of more than LEAST bytes
  BASISU: the packer. Writes <data>/<set>/<name>.a6 (its levels one after the other, deflated) and <data>/lean.json { files: { "set/name.ktx2": { file, size, srgb, bytes, of } } }; web/src/shell/lean.js reads them.
Which blocks: measured on pieces of 480 x 480 points, as the root of the mean square of the difference, out of 255: colour of the land 0.8 in 6 x 6; the ground at the feet 3.5 in 6 x 6, 2.2 in 5 x 5; the light and the kinds of rock 6 and 4, 4 and 3: those stay in 4 x 4 (KEEP), and so does land-view, whose fourth number is a distance that is compared: in 5 x 5 its pieces came and went.
The foam (sea/foam.webp, sea/near.webp: four pictures in one, made here as place/foam.js makes them) in 4 x 4: differs by 2, 4.4 MB on the card instead of 17.5.
A side has to be a multiple of the block there: the picture is drawn anew at the next one (Lanczos; pictures that repeat, round their rim). Run again whenever one of the pictures has changed: `of` is the bytes of the one it was made from, npm test looks at it."""
import sys, os, json, glob, subprocess, zlib, struct, re
import numpy as np, cv2
data, work, names = sys.argv[1], sys.argv[2], sys.argv[3:]; BASISU = os.environ.get('BASISU', 'basisu'); LEAST = 100_000; REPEAT = {'granite/grain', 'granite/crystals', 'rim/grit'}; KEEP = r'/land-(light|kind|view)|^rock/.*-light$'; FINE = r'/land-(near|rear)|-normal$'
os.makedirs(work, exist_ok=True)

def levels(path):
    """every level of a .ktx2 as it stands, RGBA; whether its numbers are colours"""
    stem = os.path.basename(path)[:-5]; at = f'{work}/{stem}'; os.makedirs(at, exist_ok=True); p = f'{at}/{stem}.ktx2'
    if os.path.exists(p): os.remove(p)
    os.symlink(os.path.abspath(path), p); subprocess.run([BASISU, '-unpack', '-no_ktx', '-format_only', '10', '-file', f'{stem}.ktx2'], cwd=at, check=True, stdout=subprocess.DEVNULL); out = []
    for l in range(20):
        f = glob.glob(f'{at}/*_rgba_ASTC_LDR_4X4_RGBA_level_{l}_*.png')
        if not f: break
        c = cv2.imread(f[0], cv2.IMREAD_UNCHANGED); out.append(c if c.shape[2] == 4 else np.dstack([c, np.full(c.shape[:2], 255, 'u1')]))
    info = subprocess.run([BASISU, '-info', '-file', path], capture_output=True, text=True).stdout
    for f in glob.glob(f'{at}/*'): os.remove(f)
    return out, 'transfer func: 1 ' not in info

def fit(im, w, h, wrap):
    H, W = im.shape[:2]
    if (W, H) == (w, h): return im
    if W < 4 or H < 4: return cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)
    k = 8; b = cv2.BORDER_WRAP if wrap else cv2.BORDER_REPLICATE; p = cv2.copyMakeBorder(im, k, k, k, k, b); x = (np.arange(w) + .5) * W / w - .5 + k; y = (np.arange(h) + .5) * H / h - .5 + k
    # (cv2.remap takes at most 32767 points a side)
    X, Y = np.meshgrid(x.astype('f4'), y.astype('f4')); return cv2.remap(p, X, Y, cv2.INTER_LANCZOS4)

def pack(im, at, block):
    cv2.imwrite(at + '.png', im); subprocess.run([BASISU, f'-ldr_{block}x{block}', '-ktx2', '-ktx2_no_zstandard', '-effort', os.environ.get('EFFORT', '5'), '-linear', '-file', at + '.png', '-output_file', at + '.ktx2'], check=True, stdout=subprocess.DEVNULL)
    b = open(at + '.ktx2', 'rb').read(); o, n = struct.unpack('<QQ', b[80:96]); h, w = im.shape[:2]; assert n == ((w + block - 1) // block) * ((h + block - 1) // block) * 16, (n, w, h); os.remove(at + '.png'); os.remove(at + '.ktx2'); return b[o:o + n]

def one(name):
    path = f'{data}/{name}.ktx2'; L, srgb = levels(path); H, W = L[0].shape[:2]; block = 5 if re.search(FINE, name) else 6; w, h = [max(block, int(np.ceil(v / block)) * block) for v in (W, H)]; raw = b''; n = 0
    while max(w >> n, h >> n) >= 1:
        lw, lh = max(1, w >> n), max(1, h >> n); src = L[min(n, len(L) - 1)]; raw += pack(fit(src, lw, lh, name in REPEAT), f'{work}/{name.replace("/", "_")}-{n}', block); n += 1
        if n >= len(L) or max(w >> n, h >> n) < 1: break
    c = zlib.compressobj(9, zlib.DEFLATED, -15); z = c.compress(raw) + c.flush(); open(f'{data}/{name}.a{block}', 'wb').write(z); print(f'{name:32s}{W:6d} x {H:<6d}{w:6d} x {h:<6d} levels {n:2d}  {os.path.getsize(path) / 1e6:6.2f} -> {len(z) / 1e6:5.2f} MB, on the card {len(raw) / 1e6:5.1f}', flush=True)
    return f'{name}.ktx2', dict(file=f'{name}.a{block}', size=[w, h], levels=n, block=block, srgb=srgb, bytes=len(z), of=os.path.getsize(path))

def foam(name, out):
    """layer 0, foam.webp as four channels; layer 1, near.webp and single bubbles (place/foam.js, near(): the same numbers by chance), each with its smaller copies"""
    path = f'{data}/sea/{name}.webp'; p = cv2.imread(path)[:, :, 2]; n = json.load(open(f'{data}/sea/water.json'))['foam']['size']
    if name == 'foam': a = np.dstack([p[:n, :n], p[:n, n:], p[n:, :n], p[n:, n:]])
    else:
        w = p.shape[1]; a = np.zeros((n, n, 4), 'u1'); h = np.zeros((n, n)); seed = 11; mm = n / 1.6 / 1000
        for k in range(3): a[:, :, k] = cv2.resize(p[k * w:(k + 1) * w], (n, n), interpolation=cv2.INTER_CUBIC)
        def rnd(): nonlocal seed; seed = seed * 16807 % 2147483647; return seed / 2147483647
        for count, least, most in ((900, 5, 8), (6000, 3, 5), (40000, 1.4, 3)):
            for _ in range(count):
                R = (least + (most - least) * rnd() ** 2) * mm; x = rnd() * n; y = rnd() * n; q = int(np.ceil(R)); high = min(1, .45 + R / mm / 10)
                if h[int(y), int(x)] > .5: continue
                v = int(y) + np.arange(-q, q + 1); u = int(x) + np.arange(-q, q + 1); d = ((u + .5 - x)[None] ** 2 + (v + .5 - y)[:, None] ** 2) / (R * R); at = np.ix_(v % n, u % n); h[at] = np.maximum(h[at], high * np.sqrt(np.maximum(0, 1 - d)))
        a[:, :, 3] = 255 * h
    raw = b''; l = 0
    while n >> l: raw += pack(cv2.cvtColor(cv2.resize(a, (n >> l, n >> l), interpolation=cv2.INTER_AREA) if l else a, cv2.COLOR_RGBA2BGRA), f'{work}/{name}-{l}', 4); l += 1
    c = zlib.compressobj(9, zlib.DEFLATED, -15); z = c.compress(raw) + c.flush(); open(f'{data}/sea/{name}.a4', 'wb').write(z); print(f'sea/{name}: {os.path.getsize(path) / 1e6:.2f} -> {len(z) / 1e6:.2f} MB, on the card {len(raw) / 1e6:.1f}', flush=True)
    out[f'sea/{name}.webp'] = dict(file=f'sea/{name}.a4', size=[n, n], levels=l, block=4, srgb=False, bytes=len(z), of=os.path.getsize(path))

if __name__ == '__main__':
    LIST = json.load(open(f'{data}/granite/granite.json'))['maps']
    if not names:
        half = lambda m: {**m, **m.get('half', {})}; names = [f"granite/{half(m)['file'][:-5]}" for m in LIST.values() if m['file'].endswith('.ktx2')] + [f"granite/{m['mid']['file'][:-5]}" for m in LIST.values() if m.get('mid')]
        for s in ('rock', *json.load(open(f'{data}/rock/rock.json')).get('forms', []), 'stones', 'rim', 'lighthouse', 'deck', 'house', 'restaurant', 'village', 'beyond'): names += [f'{s}/{os.path.basename(f)[:-5]}' for f in sorted(glob.glob(f'{data}/{s}/*.ktx2')) if os.path.getsize(f) > LEAST and not re.search(r'-(s|small)\.ktx2$', f)]
        names = [n for n in names if not re.search(KEEP, n)] + ['sea/foam', 'sea/near']
    p = f'{data}/lean.json'; doc = json.load(open(p)) if os.path.exists(p) else dict(files={}); doc['files'] = {f: m for f, m in doc['files'].items() if os.path.exists(f'{data}/{f}')}   # (what is no longer there goes)
    for n in dict.fromkeys(names):
        if n.startswith('sea/'): foam(n[4:], doc['files']); continue
        k, v = one(n); doc['files'][k] = v
    json.dump(doc, open(p, 'w')); print(f"{len(names)} pictures, {sum(v['bytes'] for v in doc['files'].values()) / 1e6:.1f} MB for {sum(v['of'] for v in doc['files'].values()) / 1e6:.1f}")
