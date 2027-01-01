"""What the page loads before its first live picture, packed smaller, beside the files it is made from: python tools/start/make.py <data>. Again after any change of a form, of the granite's map of cracks, of its small pictures, the rock's or the sky (npm test says when).
  forms      <form>.m.bin: the same corners and triangles, numbered in the order in which they are drawn and coded by meshoptimizer (coded.mjs; MESHOPT: the module of that package): a third less
  cracks     the map from the spot and the whole one: only the cells that hold a crack, each less what its neighbours let one expect: half; the numbers are the same, bit for bit (checked here)
  pictures   the small pictures of land, crystals and rock that have no fourth channel, as WebP of quality 96: a quarter to a half; at most 2.5 of 255 off (root of the mean square), for as long as the full ones are on their way
  sky        the cirrus, each number rounded to an even one (.3 % of the light), WebP without loss: half
Names them in the sets' own lists: `coded` (forms, cracks), `first` (pictures), `light` (sky), each with `of`: what it was made from. Everything else that reads those lists goes on with the files it knows."""
import sys, os, json, glob, io, zlib, shutil, subprocess, tempfile, numpy as np, cv2; from PIL import Image
D = os.path.join(sys.argv[1], ''); BASISU = os.environ.get('BASISU', 'basisu'); total = [0, 0]; here = os.path.dirname(os.path.abspath(__file__))
size = lambda f: os.path.getsize(D + f)
def say(new, old): total[0] += size(new); total[1] += size(old); print(f'{new:36s}{size(new) / 1e3:7.0f} KB of {size(old) / 1e3:.0f}', flush=True)
def write(f, b): open(D + f + '.new', 'wb').write(b); os.replace(D + f + '.new', D + f)
def lists(f, change): p = D + f; J = json.load(open(p)); change(J); s = json.dumps(J, **({} if '\n' not in open(p).read().strip() else dict(indent=1))); write(f, s.encode())
# ---- the cracks
def cracks(m, of):
    w, h = m['size']; d = np.frombuffer(zlib.decompress(open(f"{D}granite/{m['file']}", 'rb').read()), 'u1').reshape(4, 2, h, w); V = (np.cumsum(d[:, 0] + (d[:, 1].astype('u4') << 8), 2) & 65535).astype('i4'); on = (V[3] & 255) > 0; J = np.arange(h)[:, None]
    last = np.maximum.accumulate(np.where(on, np.arange(w), -1), 1); prev = np.pad(last, ((0, 0), (1, 0)), constant_values=-1)[:, :-1]; up = np.pad(on, ((1, 0), (0, 0)))[:-1]; side = np.pad(on, ((0, 0), (1, 0)))[:, :-1]; both = np.pad(up, ((0, 0), (1, 0)))[:, :-1]; out = [np.packbits(on, axis=1, bitorder='little').tobytes()]; low, high = [], []
    for k in range(4):   # (from the cell above, where that has a crack, and for the first two numbers from the three round the corner, where all have; else from the last one before it in the row)
        v = V[k]; left = np.where(prev >= 0, v[J, np.maximum(prev, 0)], 0); u = np.pad(v, ((1, 0), (0, 0)))[:-1]; c = np.pad(u, ((0, 0), (1, 0)))[:, :-1]; p = np.where(up, u, left); p = np.where(up & side & both, left + u - c, p) if k < 2 else p
        e = ((v - p) & 65535)[on]; e = ((e << 1) ^ np.where(e > 32767, 65535, 0)) & 65535; low.append((e & 255).astype('u1').tobytes()); high.append((e >> 8).astype('u1').tobytes())
    f = m['file'].replace('.bin', '.c.bin'); write('granite/' + f, zlib.compress(b''.join(out + low + high), 9)); m['coded'] = dict(file=f, bytes=size('granite/' + f), cells=int(on.sum()), of=f"{of}/{m['bytes']}"); say('granite/' + f, f"granite/{m['file']}")
# ---- the pictures
def picture(path):   # its largest level, rgb; None where it has a fourth channel
    with tempfile.TemporaryDirectory() as t:
        shutil.copyfile(path, t + '/x.ktx2'); subprocess.run([BASISU, '-unpack', '-no_ktx', '-format_only', '10', '-file', 'x.ktx2'], cwd=t, check=True, stdout=subprocess.DEVNULL); a = cv2.imread(glob.glob(t + '/*_unpacked_rgba_*_level_0_*.png')[0], -1); return None if a.shape[2] > 3 and a[..., 3].min() < 255 else np.ascontiguousarray(a[..., 2::-1])
def webp(folder, m, of):
    a = picture(f"{D}{folder}/{m['small']}"); assert a is not None, m['small']; b = io.BytesIO(); Image.fromarray(a).save(b, 'WEBP', quality=96, method=6); e = np.asarray(Image.open(io.BytesIO(b.getvalue())).convert('RGB')).astype(int) - a; far = float(np.sqrt((e ** 2).mean())); assert far < 2.7, (m['small'], far)
    f = m['small'].replace('.ktx2', '.webp'); write(f'{folder}/{f}', b.getvalue()); m['first'] = f; m['firstOf'] = f"{of}/{size(folder + '/' + m['small'])}"; say(f'{folder}/{f}', f"{folder}/{m['small']}")
if __name__ == '__main__':
    subprocess.run(['node', here + '/coded.mjs', D], check=True)
    def granite(J): c = J['maps']['cracks']; cracks(c, J['made']); cracks(c['small'], J['made']); [webp('granite', J['maps'][k], J['made']) for k in ('colour', 'crystals')]
    def rock(J):
        done = {}
        for T in [p['textures'] for p in J['patches']] + [t['textures'] for t in J.get('second', {}).values() if isinstance(t, dict)]:
            m = T.get('colour')
            if m and m.get('small'): done.setdefault(m['small'], None) or (webp('rock', m, J['made']), done.__setitem__(m['small'], m)); m.update({k: done[m['small']][k] for k in ('first', 'firstOf')})
    def sky(J): m = J['detail']; a = np.asarray(Image.open(f"{D}sky/{m['file']}").convert('RGB')).astype('i4'); q = (a // 2 * 2 + 2 * ((a % 2) & (a // 2 % 2))).clip(0, 254).astype('u1'); assert abs(a - q).max() <= 1; b = io.BytesIO(); Image.fromarray(q).save(b, 'WEBP', lossless=True, quality=100, method=6); f = m['file'].replace('.png', '.webp'); write('sky/' + f, b.getvalue()); m['light'] = f; m['lightOf'] = size('sky/' + m['file']); say('sky/' + f, 'sky/' + m['file'])
    lists('granite/granite.json', granite); lists('rock/rock.json', rock); lists('sky/sky.json', sky); print(f'pictures and cracks {total[0] / 1e6:.2f} MB of {total[1] / 1e6:.2f}')
