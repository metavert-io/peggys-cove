"""The solved water laid over another calm sea.   python tools/level.py <data folder> <metres: the calm sea's height in the survey>
sea/water.bin holds the rock and the sea floor as heights over the calm sea (`innerBed`, `outerBed`; the levels of the start are over it too and stay): both are moved by the difference, in whole steps, nothing else is touched.
The height itself stands in web/src/shared/place.json (`sea`) and, so that the two can't part, in sea/water.json; water.js asks that they agree. What else goes by it and has to be made after it: tools/shore.py, tools/wash.mjs, tools/walk.py, tools/first.mjs."""
import json, os, sys, zlib
import numpy as np
D, NEW = sys.argv[1] + '/sea/', float(sys.argv[2]); M = json.load(open(D + 'water.json')); OLD = M.get('sea', float(sys.argv[3]) if len(sys.argv) > 3 else None)
if OLD is None: sys.exit('water.json does not say what calm sea its beds are over: give it as a third number')
b = np.frombuffer(zlib.decompress(open(D + 'water.bin', 'rb').read(), -15), 'u1').copy()
for p in M['parts']:
    if not p['name'].endswith('Bed'): continue
    n = p['nx'] * p['nz']; at = p['at']; first = int(b[at]) | int(b[at + n]) << 8; q = -((first + 1) >> 1) if first & 1 else first >> 1
    move = (NEW - OLD) / p['step']; assert abs(move - round(move)) < 1e-6, (p['name'], 'the difference is no whole number of steps', move)
    # (every row is kept as differences from the cell before, its first cell as the difference from the row before: one number carries the height of all)
    q -= round(move); z = 2 * q if q >= 0 else -2 * q - 1; assert z < 65536; b[at], b[at + n] = z & 255, z >> 8; print(f"{p['name']}: {-(NEW - OLD):+.3f} m")
c = zlib.compressobj(9, zlib.DEFLATED, -15); z = c.compress(b.tobytes()) + c.flush(); open(D + 'water.bin', 'wb').write(z); M['sea'] = NEW; json.dump(M, open(D + 'water.json', 'w'), separators=(',', ':')); print(f'calm sea {OLD} -> {NEW} m, water.bin {len(z) / 1000:.0f} kB')
