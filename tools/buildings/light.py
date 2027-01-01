"""That morning's light on a building, worked out at its corners: how much of the sun, of the sky and of the light thrown back from below each one gets, past the building's own parts (the page multiplies the three by their colours).
Measured beside the lighthouse in the phone's scene-linear small pictures: a shaded wall gets .06 to .10 (red) to .13 to .22 (blue) of what the south-eastern one gets, and that is what comes out here."""
import json, os, numpy as np; import paths
SUN = np.array((lambda d: [d[0], -d[2], d[1]])(json.load(open(os.path.join(paths.HERE, '../web/src/shared/place.json')))['sun']['dir'])); SUN /= np.linalg.norm(SUN)
def towards(d, P, T, X, N, step=.02, lift=.012):
    """for every point X whether anything of the mesh stands towards d: a picture of depth along d"""
    z = d / np.linalg.norm(d); x = np.cross([0, 0, 1.], z) if abs(z[2]) < .95 else np.cross([1., 0, 0], z); x /= np.linalg.norm(x); y = np.cross(z, x); B = np.stack([x, y, z], 1); q = P @ B; lo = q[:, :2].min(0) - .1; W, H = (np.ceil((q[:, :2].max(0) + .1 - lo) / step)).astype(int); Z = np.full((H, W), -1e9, 'f4'); a = q[T]; uv = (a[..., :2] - lo) / step
    for i in range(len(T)):
        t = uv[i]; x0, y0 = np.floor(t.min(0)).astype(int); x1, y1 = np.ceil(t.max(0)).astype(int) + 1; n = (t[1, 0] - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[2, 0] - t[0, 0]) * (t[1, 1] - t[0, 1])
        if abs(n) < 1e-6: continue
        gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); w1 = ((gx - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[2, 0] - t[0, 0]) * (gy - t[0, 1])) / n; w2 = ((t[1, 0] - t[0, 0]) * (gy - t[0, 1]) - (gx - t[0, 0]) * (t[1, 1] - t[0, 1])) / n; ok = (w1 >= -.02) & (w2 >= -.02) & (w1 + w2 <= 1.02)
        if ok.any(): z_ = a[i, 0, 2] + w1 * (a[i, 1, 2] - a[i, 0, 2]) + w2 * (a[i, 2, 2] - a[i, 0, 2]); s = Z[y0:y1, x0:x1]; s[ok] = np.maximum(s[ok], z_[ok].astype('f4'))
    p = (X + N * lift) @ B; g = (p[:, :2] - lo) / step; u, v = g[:, 0].astype(int), g[:, 1].astype(int); inside = (u >= 0) & (v >= 0) & (u < W) & (v < H); out = np.ones(len(X)); out[inside] = p[inside, 2] + lift * .5 >= Z[v[inside], u[inside]] - step * 1.2; return out
def around(n):   # directions spread evenly over the ball
    i = np.arange(n) + .5; z = 1 - 2 * i / n; a = i * np.pi * (1 + 5 ** .5); r = np.sqrt(1 - z * z); return np.stack([r * np.cos(a), r * np.sin(a), z], 1)
def light(P, T, X, N, dirs=160):
    s = np.zeros(len(X)); w = 0
    for a, b in ((0, 0), (.25, 0), (-.125, .21), (-.125, -.21)): d = SUN + .0175 * (a * np.array([SUN[1], -SUN[0], 0]) + b * np.array([0, 0, 1])); d /= np.linalg.norm(d); s += np.maximum(N @ d, 0) * towards(d, P, T, X, N, .012); w += 1
    sky, low, all_ = [np.zeros(len(X)) for _ in range(3)]; h = SUN[:2] / np.linalg.norm(SUN[:2])
    for d in around(dirs):
        c = np.maximum(N @ d, 0)
        if not c.any(): continue
        see = towards(d, P, T, X, N, .035); all_ += c
        if d[2] > 0: sky += c * see * (1 + .45 * (d[:2] @ h)); low += c * (1 - see) * .8
        else: low += c * (see + (1 - see) * .8) * min(1, .5 - d[2] * 2)
    return np.stack([s / w, sky / np.maximum(all_, 1e-6), low / np.maximum(all_, 1e-6)], -1)
