"""Pictures (.ktx2, zstandard inside) packed again as tightly as zstandard can, the picture itself the same bit for bit: tighter.py <in.ktx2> <out.ktx2> [...pairs]
Every level is taken out, packed at the highest setting with a window over the whole of it, taken out again and compared. ZSTD: the program."""
import sys, os, struct, subprocess
Z = os.environ.get('ZSTD', 'zstd'); run = lambda b, *a: subprocess.run([Z, '-q', '-c', *a], input=b, capture_output=True, check=True).stdout
def again(src, dst):
    b = open(src, 'rb').read(); levels, kind = struct.unpack_from('<2I', b, 40); assert b[1:7] == b'KTX 20' and kind == 2, src; at = 80; T = [list(struct.unpack_from('<3Q', b, at + 24 * i)) for i in range(levels)]; first = min(t[0] for t in T); out = bytearray(b[:first])
    for i in reversed(range(levels)):   # (the smallest picture first, as the format wants it)
        o, n, whole = T[i]; raw = run(b[o:o + n], '-d'); assert len(raw) == whole; p = min((run(raw, '--ultra', f'-{q}', f'--stream-size={len(raw)}', '--no-check') for q in (19, 22)), key=len); p = p if len(p) < n else b[o:o + n]
        assert run(p, '-d') == raw; struct.pack_into('<3Q', out, at + 24 * i, len(out), len(p), whole); out += p
    open(dst, 'wb').write(out); return len(b), len(out)
if __name__ == '__main__':
    A = sys.argv[1:]
    for s, d in zip(A[::2], A[1::2]): a, b = again(s, d); print(f'{os.path.basename(s):28s} {a:9d} -> {b:9d}  {100 * (b - a) / a:+.1f} %', flush=True)
