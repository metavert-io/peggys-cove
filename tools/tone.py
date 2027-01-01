"""The page's tone curve for numpy, from the same constants (web/src/shared/tone.json).
forward(x), inverse(y): linear to linear, per channel. from_photo(rgb8, 'p3' | 'srgb'): a photograph's 8-bit values to scene light in linear sRGB primaries;
to_photo(x): back to 8 bits, sRGB. Run it to prove it against the pairs in the file."""
import json, os
import numpy as np

T = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../web/src/shared/tone.json')))
a, s, w = (T['curve'][k] for k in 'asw')
_W = (s * w) ** a
C = np.sqrt(1 + _W * _W) / _W
# linear Display P3 -> linear sRGB (both D65)
P3 = np.array([[1.2249401762805598, -0.22494017628055996, 0.0], [-0.0420569547096881, 1.0420569547096881, 0.0], [-0.019637554590334432, -0.07863604555063188, 1.0982736001409663]])

def forward(x):
    u = (s * np.clip(x, 0, w)) ** a
    return np.minimum(1, C * u / np.sqrt(1 + u * u))
def inverse(y):
    q = np.clip(y, 0, 1) / C
    return np.minimum(w, (q / np.sqrt(1 - q * q)) ** (1 / a) / s)
def encode(l):
    l = np.asarray(l); return np.where(l <= 0.0031308, 12.92 * l, 1.055 * np.maximum(l, 1e-12) ** (1 / 2.4) - 0.055)
def decode(v):
    v = np.asarray(v); return np.where(v <= 0.04045, v / 12.92, ((np.maximum(v, 0) + 0.055) / 1.055) ** 2.4)
def from_photo(rgb, space='p3'):
    l = decode(np.asarray(rgb, 'f8') / 255)
    return inverse(np.clip(l @ P3.T if space == 'p3' else l, 0, 1))
def to_photo(x):
    return np.rint(255 * encode(forward(x))).astype('u1')

if __name__ == '__main__':
    p = np.array(T['pairs']); f = np.abs(forward(p[:, 0]) - p[:, 1]).max(); i = (np.abs(inverse(p[:, 1]) - p[:, 0]) / np.maximum(p[:, 0], 1e-3)).max()
    v = np.repeat(np.arange(256)[:, None], 3, 1); r = np.abs(to_photo(from_photo(v, 'srgb')).astype(int) - v).max()
    x = np.linspace(1e-4, w * .999, 20000); d = np.diff(forward(x)) / np.diff(x)
    print(f'pairs: forward off {f:.1e}, inverse off {i:.1e}; every 8-bit code comes back within {r}; rising everywhere: {bool((d > 0).all())}; slope over .1 up to code {255 * encode(forward(x[1:][d > .1].max())):.0f}')
    assert f < 1e-6 and i < 1e-6 and r == 0 and (d > 0).all()
