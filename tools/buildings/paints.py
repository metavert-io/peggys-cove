"""Paint for wooden houses, 2 cm a point, base colour: shingled roofs, clapboard, boards, windows; every shingle and board by itself. Rows from the top, places in a chart's metres (y from below)."""
import numpy as np, cv2
MM = .02; RNG = np.random.default_rng(11); ROOF, WOOD, PALE, DARK = [np.array(c, 'f4') for c in ([.094, .095, .098], [.42, .435, .44], [.80, .80, .78], [.022, .025, .028])]
def size(w, h): return int(round(h / MM)), int(round(w / MM))
def noise(shape_, s, aspect=1.): q = cv2.GaussianBlur(RNG.standard_normal(shape_).astype('f4'), (0, 0), sigmaX=max(s / MM, .3), sigmaY=max(s * aspect / MM, .3), borderType=cv2.BORDER_REFLECT); return (q - q.mean()) / q.std()
def courses(ny, nx, high, wide, offset=None):
    """rows of shingles from below: which one each point lies in, how far up it, and whether a joint runs there"""
    y = (np.arange(ny)[::-1] + .5) * MM; row = np.floor(y / high).astype(int); up = y / high - row; ids = np.zeros((ny, nx), int); joint = np.zeros((ny, nx), 'f4'); k = 0
    for r in range(row.max() + 1):
        e = np.arange(-wide[0] * (r % 2) * .5, nx * MM + wide[1], wide[0]) if offset else np.cumsum(RNG.uniform(*wide, int(nx * MM / wide[0]) + 4)) - wide[1] * RNG.random(); x = (np.arange(nx) + .5) * MM; i = np.searchsorted(e, x); d = np.minimum(np.abs(x - e[np.clip(i, 0, len(e) - 1)]), np.abs(x - e[np.clip(i - 1, 0, len(e) - 1)])); q = row == r
        ids[q] = i + k; joint[q] = np.clip(1 - d / (MM * .8), 0, 1); k += len(e) + 2
    return ids, up[:, None], joint
def roof(w, h, weather=1., colour=ROOF):
    ny, nx = size(w, h); ids, up, joint = courses(ny, nx, .14, (.305, .305), True); each = RNG.normal(0, .085, ids.max() + 1).astype('f4')[ids]; grain = RNG.normal(0, .05, (ny, nx)).astype('f4'); broad = noise((ny, nx), .9, 1.6) * .06 + noise((ny, nx), .12, 5) * .05   # (rain draws its streaks down the slope)
    b = np.exp(each + grain + broad * weather) * (1 - .34 * np.clip(1 - up / .16, 0, 1)) * (1 - .22 * joint); c = colour * b[..., None]; return c
def wood(w, h, foot=True, colour=WOOD, high=.105):   # clapboard: long boards lapped over each other, painted
    ny, nx = size(w, h); ids, up, joint = courses(ny, nx, high, (2.4, 4.8)); m = ids.max() + 1; each = RNG.normal(0, .028, m).astype('f4')[ids]; Y = ((np.arange(ny)[::-1] + .5) * MM)[:, None]
    b = np.exp(each + noise((ny, nx), .02, .3) * .02 + noise((ny, nx), .7) * .04 - .05 * np.clip(noise((ny, nx), .12, 6) - .8, 0, 2)) * (1 - .38 * np.clip(1 - up / .2, 0, 1)) * (1 - .16 * joint); c = colour * b[..., None]
    return c * (1 - .22 * np.exp(-Y / .25)[..., None] * np.array([.8, 1, 1.1])) if foot else c   # (damp and dust at the foot)
def put(c, w, h, x0, x1, y0, y1, colour, soft_=0.):   # a rectangle in the chart's metres (y from below)
    ny, nx = c.shape[:2]; X, Y = np.meshgrid((np.arange(nx) + .5) * MM, h - (np.arange(ny) + .5) * MM); a = np.clip(np.minimum(np.minimum(X - x0, x1 - X), np.minimum(Y - y0, y1 - Y)) / MM + .5, 0, 1)[..., None]; c[:] = c * (1 - a) + np.asarray(colour, 'f4') * a
def edge(c, w, h, a, b, wide, colour=None):   # a white board under the line from a to b
    ny, nx = c.shape[:2]; X, Y = np.meshgrid((np.arange(nx) + .5) * MM, h - (np.arange(ny) + .5) * MM); d = np.subtract(b, a); L = np.hypot(*d); d = d / L; t = (X - a[0]) * d[0] + (Y - a[1]) * d[1]; s = (X - a[0]) * d[1] - (Y - a[1]) * d[0]; s = s if d[0] >= 0 else -s
    k = (np.clip((s + .03) / MM, 0, 1) * np.clip((wide - s) / MM + .5, 0, 1) * np.clip((t + wide) / MM, 0, 1) * np.clip((L + wide - t) / MM, 0, 1))[..., None]; c[:] = c * (1 - k) + (PALE if colour is None else colour) * k
def window(c, w, h, x, wide, y0, y1, glass=False, frame=.09):   # the frame, a little shadow of its head on the wall; the panes stand before it as pieces of their own unless `glass`
    put(c, w, h, x - wide / 2 - frame, x + wide / 2 + frame, y0 - frame - .05, y1 + frame, PALE * .92); put(c, w, h, x - wide / 2 - frame - .03, x + wide / 2 + frame + .03, y0 - frame - .06, y0 - frame - .02, PALE * .55)
    if glass:
        for s in (-1, 1): put(c, w, h, x + s * wide / 4 - wide / 4 + .03, x + s * wide / 4 + wide / 4 - .03, y0 + .03, y1 - .03, DARK)
