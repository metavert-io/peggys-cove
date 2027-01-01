#!/usr/bin/env python3
"""link.py <folder of tools/link.mjs> [<see: a reader made with macOS's Vision, see.swift's kind>]: reads the code on our sticker out of the finished page's pictures with cv2, and how light and dark its modules are there. Exit code 1 when one is not read."""
import sys, glob, os, subprocess, json, cv2, numpy as np
URL = 'https://github.com/metavert-io/daedala'; d = sys.argv[1]; bad = 0; D = cv2.QRCodeDetector(); near = [f for f in sorted(glob.glob(f'{d}/*.png')) if not f.endswith('-end.png')]
for f in near:
    im = cv2.imread(f); t, box, straight = D.detectAndDecode(im); ok = t == URL; bad += not ok; note = ''
    if ok:
        q = box.reshape(4, 2); M = cv2.getPerspectiveTransform(np.array([[0, 0], [290, 0], [290, 290], [0, 290]], 'f4'), q.astype('f4')); flat = cv2.warpPerspective(im, M, (290, 290), flags=cv2.WARP_INVERSE_MAP | cv2.INTER_AREA).astype('f8') / 255
        lin = np.where(flat <= .04045, flat / 12.92, ((flat + .055) / 1.055) ** 2.4) @ [.0722, .7152, .2126]; cell = lin.reshape(29, 10, 29, 10)[:, 3:7, :, 3:7].mean((1, 3)); s = straight if straight is not None and straight.shape == (29, 29) else None; dark = cell < (cell.min() + cell.max()) / 2 if s is None else s == 0
        w, k = np.median(cell[~dark]), np.median(cell[dark]); wide = np.linalg.norm(q[1] - q[0]); note = f', {wide:.0f} points wide, light to dark {w / k:.1f} : 1 as light, {(w + .05) / (k + .05):.1f} : 1 as contrast is reckoned for text'; bad += w / k < 5
    print('ok   ' if ok else 'FAIL ', os.path.basename(f), 'cv2 reads the address' if ok else 'cv2 reads nothing', note)
if len(sys.argv) > 2:
    subprocess.run([sys.argv[2], f'{d}/see.json', '1', *near], check=True, stdout=subprocess.DEVNULL); F = json.load(open(f'{d}/see.json'))
    for f in near: ok = any(a['t'] == URL and a['k'] != 'text' and os.path.basename(a['f']) == os.path.basename(f) for a in F); bad += not ok; print('ok   ' if ok else 'FAIL ', os.path.basename(f), 'Vision reads the address' if ok else 'Vision reads nothing')
sys.exit(1 if bad else 0)
