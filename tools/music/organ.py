"""A cathedral organ made from nothing: every pipe is computed here, so its sound belongs to nobody. The kettledrums are CC0 recordings."""
import glob, os, subprocess
import numpy as np

SR = 44100
SPEECH = {'flute': (.055, .10), 'open': (.05, .05), 'principal': (.04, .085), 'string': (.09, .10), 'reed': (.022, .02)}      # seconds a pipe takes to speak, and its breathy start
BREATH = {'flute': .012, 'open': .012, 'principal': .008, 'string': .012, 'reed': .003}
# stops drawn together: semitones above or below the written note, kind of pipe, loudness
STOPS = {
    'soft': [(0, 'flute', .62), (0, 'string', .5), (.09, 'string', .44), (12, 'flute', .18)],      # the second rank of strings is a little sharp, so the two shimmer
    'flute': [(0, 'open', 1), (0, 'flute', .4), (12, 'open', .4), (0, 'string', .25)], 'oboe': [(0, 'principal', .75), (0, 'open', .7), (12, 'flute', .2)],
    'pedal': [(-12, 'flute', 1), (0, 'flute', .55)], 'thirtytwo': [(-12, 'flute', 1), (-12, 'principal', .5)],
    'run': [(0, 'principal', .7), (12, 'open', .4), (24, 'open', .16)],
    'great': [(0, 'principal', 1), (0, 'flute', .4), (12, 'principal', .6), (19, 'principal', .26), (24, 'principal', .32), (31, 'principal', .13)],
    'reeds': [(0, 'reed', .95), (0, 'principal', .7), (12, 'principal', .5), (12, 'reed', .3), (24, 'principal', .25)],
    'depths': [(-12, 'principal', .8), (-12, 'flute', .8), (0, 'principal', .7), (-12, 'reed', .5), (12, 'principal', .25)],
}


def spectrum(kind, f):
    """How loud each overtone of a steady pipe is, and which overtones it has."""
    k = np.arange(1, 41)
    if kind == 'flute': a = np.where(k % 2, 1.0 / k ** 2.6, .10 / k ** 1.8)                       # a stopped wooden pipe: odd overtones
    elif kind == 'open': a = np.exp(-.72 * (k - 1)) + .006 / k
    elif kind == 'principal': a = np.exp(-.42 * (k - 1) * (1 + .12 * np.log2(f / 260 + .5))) * np.where(k == 2, 1.25, 1)
    elif kind == 'string': a = 1 / k ** .85 * np.exp(-.11 * k) * np.where(k == 1, .55, 1)
    elif kind == 'reed': fr = f * k; a = (1 / k ** .45) * (.35 + np.exp(-((np.log2(fr / 900)) / 1.05) ** 2)) / (1 + (fr / 3800) ** 4)      # a brass tongue, coloured by its tube
    return a[f * k < 15000], k[f * k < 15000]


def waver(r, n, hz):
    m = max(4, int(n / SR * hz * 2) + 4); return np.interp(np.linspace(0, m - 1, n), np.arange(m), r.normal(0, 1, m)).astype(np.float32)


def pipe(m, kind, seconds, voice, touch):
    """One pipe. voice: the seed of this very pipe, the same each time it speaks. touch: a seed for this one time."""
    v, r = np.random.default_rng(voice), np.random.default_rng(touch); f = 440 * 2 ** ((m - 69 + v.normal(0, 1.7) / 100) / 12); a, k = spectrum(kind, f)
    a = a * 10 ** (v.normal(0, 1.8, len(a)) / 20); a /= np.sqrt((a ** 2).sum()); low = np.clip(2 ** ((60 - m) / 24), .5, 2.6); rise = SPEECH[kind][0] * low; rel = .05 * low
    n = int((seconds + 7 * rel) * SR); t = np.arange(n, dtype=np.float32) / SR
    bend = -(14 if kind != 'reed' else 5) * np.exp(-t / (rise * .7)) + .8 * waver(r, n, 2.2) + .5 * waver(r, n, 7)      # cents: the pipe finds its pitch, then the wind wavers
    z = np.exp(1j * np.cumsum(2 * np.pi * f * 2 ** (bend / 1200) / SR)).astype(np.complex64); p = np.ones(n, np.complex64); out = np.zeros(n, np.float32); off = np.clip(t - seconds, 0, None); last = 0; wind = .05 * waver(r, n, 3)
    for q, h in zip(a, k):
        for _ in range(int(h - last)): p = p * z
        last = h; speed = rise * (.55 if h == 2 else 1.0 + .10 * min(h, 8)) if kind != 'reed' else rise * (1 + .03 * h); over = 1 + (1.1 if h in (2, 3) and kind != 'reed' else 0) * np.exp(-t / (rise * 1.4)); th = v.uniform(0, 2 * np.pi)
        env = (1 - np.exp(-(t / speed) ** 1.6)) * over * np.exp(-off / (rel / (1 + .06 * h))) * (1 + wind * (1 + .12 * h))
        if h <= 10: env = env * (1 + .025 * waver(r, n, 5))
        out += q * env * (p.real * np.cos(th) - p.imag * np.sin(th))
    hz = np.fft.rfftfreq(n, 1 / SR); tube = sum(1 / (1 + ((hz - f * h) / (f * .10 + 25)) ** 2) / h ** .4 for h in range(1, 9)); air = np.fft.irfft(np.fft.rfft(r.normal(0, 1, n)) * (tube + .05 / (1 + hz / 3000)), n); air /= air.std() + 1e-9
    out += air.astype(np.float32) * (BREATH[kind] * (1 - np.exp(-t / rise)) + SPEECH[kind][1] * 1.6 * np.exp(-((t - rise * .6) / (rise * .6)) ** 2)) * np.exp(-off / rel)
    return out * 2 ** ((60 - m) / 48)


def bell(m, seconds=9):
    """A great bell: hum, prime, minor third, fifth, octave and the tones above, each with its own beat and decay."""
    t = np.arange(int(seconds * SR)) / SR; x = 0; f = 440 * 2 ** ((m - 69) / 12)
    for q, a, d in ((.5, .6, 6), (1, .8, 3.6), (1.189, .75, 2.8), (1.5, .3, 1.8), (2, 1, 2.2), (2.51, .3, 1.2), (3.01, .35, 1.0), (4.1, .25, .7), (5.4, .15, .4), (6.8, .1, .3)):
        x = x + a * np.exp(-t / d) * (np.sin(2 * np.pi * f * q * t) + .5 * np.sin(2 * np.pi * f * q * 1.0016 * t + 1))
    return x * (1 - np.exp(-t / .002))


def drums(folder):
    """The strokes on the kettledrum and the note each one sounds."""
    out = []
    for path in sorted(glob.glob(os.path.join(folder, 'Timpani1_Hit_v3_*.wav'))):
        y = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32); y = y[np.argmax(np.abs(y) > .02 * np.abs(y).max()):]
        s = y[int(.12 * SR):int(1.3 * SR)]; m = np.abs(np.fft.rfft(s * np.hanning(len(s)), 2 ** 19)); h = SR / 2 ** 19; lo = int(60 / h); out.append((69 + 12 * np.log2((lo + m[lo:int(230 / h)].argmax()) * h / 440), y / np.abs(y).max()))
    assert out, 'no Timpani1_Hit_v3_*.wav in ' + folder; return out


def stroke(drum, m):
    note, y = drum; return np.interp(np.arange(0, len(y) - 2, 2 ** ((m - note) / 12)), np.arange(len(y)), y)
