"""Cuts the lions' and the owl's voices from recordings of real animals: python3 tools/voices/build.py PACKAGES

PACKAGES: a folder with three Ubuntu packages unpacked into it (dpkg-deb -x): chuck-data, tuxpaint-stamps-default and qabcs-data.
Needs numpy and ffmpeg. Writes assets/voices; assets/voices/CREDITS.md names the sources."""
import os, subprocess, sys
import numpy as np

SR, OUT = 44100, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/voices')
FROM = {'roar': 'doc/chuck-data/examples/special/scream-o-matic/data/scream-6-lion.wav', 'lion': 'tuxpaint/stamps/animals/mammals/cats/lion.ogg', 'snarl': 'qabcs/abcs/all/noises/lion.ogg', 'owl': 'qabcs/abcs/all/noises/eagle-owl.ogg'}


def load(name):
    path = os.path.join(sys.argv[1], 'usr/share', FROM[name])
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-af', 'highpass=f=35', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def cut(x, a, b, rise=.01, fall=.15):
    """Seconds a to b, eased in and out."""
    y = x[int(a * SR):int(b * SR)].copy(); r, f = int(rise * SR), int(fall * SR)
    y[:r] *= np.linspace(0, 1, r); y[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2; return y


def bend(x, *points):
    """Changes speed and pitch along the way, like a tape: (share of the recording, speed)."""
    at, speed = zip(*points); step = 1 / np.interp(np.linspace(0, 1, len(x)), at, speed); t = np.cumsum(step)
    return np.interp(np.arange(0, t[-1]), t, x)


def join(*parts):
    """(second it starts, loudness, sound)"""
    out = np.zeros(max(int(t * SR) + len(x) for t, _, x in parts))
    for t, g, x in parts: i = int(t * SR); out[i:i + len(x)] += g * x
    return out


def thud(seconds=.22):
    t = np.arange(int(seconds * SR)) / SR; return np.sin(2 * np.pi * (46 * t + 74 * .05 * (1 - np.exp(-t / .05)))) * np.exp(-t / .05) * np.linspace(1, 0, len(t))


def save(name, x):
    n = int(.3 * SR); loud = np.sqrt(np.convolve(x ** 2, np.ones(n) / n)[::200].max()); x = np.tanh(x * .3 / loud)      # the same loudness for all; tanh rounds off stray peaks
    path = os.path.join(OUT, name + '.mp3'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', path], input=x.astype('<f4').tobytes(), check=True)
    print(name, f'{len(x) / SR:.2f} s', os.path.getsize(path))


roar, lion, snarl, owl = (load(n) for n in FROM); hoots = [cut(owl, .03, .56, .008, .1), cut(owl, .76, 1.30, .008, .1)]
os.makedirs(OUT, exist_ok=True)
save('lion-roar-1', cut(roar, 0, 2.75))
save('lion-roar-2', cut(lion, .02, 1.82, .05, .5))
save('lion-snap-1', cut(roar, .02, .95, .01, .45))
save('lion-snap-2', bend(cut(lion, .75, 1.75, .03, .45), (0, 1.1), (1, .95)))
save('lion-growl-1', cut(snarl, .02, 1.25, .01, .3))
save('lion-growl-2', bend(cut(roar, 1.35, 2.7, .12, .4), (0, .95), (1, .85)))
save('lion-growl-3', bend(cut(lion, .02, .95, .06, .35), (0, .9), (1, .8)))
save('lion-dying', bend(cut(roar, .5, 2.75, .04, .5), (0, 1), (.5, .85), (1, .6)))
for i, (h, top) in enumerate([(hoots[0], 1.3), (hoots[1], 1.38), (hoots[1], 1.2)]): save(f'owl-hurt-{i + 1}', join((0, .5 * np.abs(h).max(), thud()), (.01, 1, bend(h, (0, 1.05), (.25, top), (1, .85)))))
save('owl-down', join((0, 1, bend(hoots[0], (0, 1.2), (.3, 1.1), (1, .55))), (1.05, .4, bend(hoots[1], (0, .85), (1, .65)))))
save('owl-revive', join((0, .55, hoots[0]), (.68, 1, bend(hoots[1], (0, 1), (1, .95)))))
