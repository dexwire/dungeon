"""Paints the glowing amber owl eye."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from util import noise, smooth, V, lerp

n = 512
y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
r = np.hypot(x, y); a = np.arctan2(y, x)
ph = np.stack([np.cos(a) * 9, np.sin(a) * 9, r * 2.2], -1)
fib = noise(ph, 1) * .6 + noise(ph * V(3, 3, 1.2), 1, 4) * .4
R = .86; pup = .33 + .012 * fib
k = smooth(pup, R, r)[..., None]
iris = lerp(V(1, .74, .10), V(.93, .30, .02), k) * (1 + .38 * fib[..., None])
iris = iris * (1 - .75 * smooth(R - .15, R, r)[..., None]) * (.45 + .55 * smooth(pup, pup + .09, r)[..., None])
m = (smooth(pup, pup + .025, r) * smooth(R + .02, R - .02, r))[..., None]
col = iris * m + V(.02, .012, .01) * (1 - m)
glow = iris ** 1.25 * m
col = col + (1 - m) * V(.05, .03, .025) * (r > R)[..., None]
f = lambda q: Image.fromarray((np.clip(q, 0, 1) * 255).astype(np.uint8)[::-1])
f(col).save(f'{sys.argv[1]}/eye_color.png'); f(glow).save(f'{sys.argv[1]}/eye_glow.png')
