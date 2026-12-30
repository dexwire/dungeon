"""Plays the pieces in scores/ on a real pipe organ, pipe by pipe, inside a cathedral: python3 tools/music/build.py PIPES SOUNDFONT [PIECE ...]

PIPES: the GrandOrgue demo organ (Debian package grandorgue-demo; unzip the .orgue file and wvunpack every sample), recorded by Lars Palo.
SOUNDFONT: MuseScore_General (package musescore-general-soundfont) for the timpani and bells.
Needs numpy, fluidsynth and ffmpeg. Writes three layers of each piece to assets/music/PIECE, or of the named ones only; all of them also gives the opening chord."""
import glob, json, os, struct, subprocess, sys, tempfile, wave
from concurrent.futures import ProcessPoolExecutor
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../assets/music')
SR, TAIL, PAD = 44100, 9, 0.25                                            # PAD: what the game skips at both ends of a file
PIPES, FONT = sys.argv[1:3]; ALL = ['dies-irae', 'pange-lingua', 'lament', 'mirror-waltz']
LOUD = {'calm': -14.6, 'drive': -15.1, 'full': -15.2}                      # the same for every piece, so the game can treat them alike

# ---------------------------------------------------------------- time: each phrase broadens a little at its end, like a player breathing with the room
def pick(name):
    global S, LENGTH, N, _b, _t
    S = json.load(open(os.path.join(HERE, 'scores', name + '.json'))); LENGTH = S['seconds']; N = int((LENGTH + TAIL) * SR)
    _b = np.linspace(0, S['beats'], 6401); slow = np.ones_like(_b)
    for p in S['phrases']:
        end = p['at'] + sum(p['beats']); slow += .22 * np.exp(-((_b - end + .8) / 1.3) ** 2)
    _t = np.concatenate([[0], np.cumsum((slow[1:] + slow[:-1]) / 2)]); _t *= LENGTH / _t[-1]
when = lambda beat: float(np.interp(beat, _b, _t)) if beat <= S['beats'] else LENGTH + when(beat - S['beats'])



class Pipe:
    """One recorded pipe: its speech, its loops and its own release."""
    def __init__(self, path):
        d = open(path, 'rb').read(); p = 12; self.loops = []; cues = []
        while p + 8 <= len(d):
            tag, n = d[p:p + 4], struct.unpack('<I', d[p + 4:p + 8])[0]; b = d[p + 8:p + 8 + n]
            if tag == b'fmt ': _, ch, self.rate, _, _, bits = struct.unpack('<HHIIHH', b[:16])
            elif tag == b'data':
                raw = np.frombuffer(b[:len(b) // (bits // 8 * ch) * (bits // 8 * ch)], np.uint8)
                x = np.frombuffer(raw.tobytes(), '<i2').astype(np.float32) / 32768 if bits == 16 else (raw.reshape(-1, 3).astype(np.int32) @ np.array([1, 256, 65536]) + 2 ** 23) % 2 ** 24 / 2.0 ** 23 - 1
                self.x = x.reshape(-1, ch).mean(1).astype(np.float32)
            elif tag == b'smpl': self.loops = [struct.unpack('<II', b[44 + 24 * i:52 + 24 * i]) for i in range(struct.unpack('<I', b[28:32])[0])]
            elif tag == b'cue ': cues = [struct.unpack('<I', b[4 + 24 * i + 20:28 + 24 * i])[0] for i in range(struct.unpack('<I', b[:4])[0])]
            p += 8 + n + (n & 1)
        self.end = max([c for c in cues if c] or [max(l[1] for l in self.loops)]); self.note = int(os.path.basename(path)[:3])
        # the ranks come from different organs, so each pipe is measured and brought to one pitch and an even strength
        a, b = max(self.loops, key=lambda l: l[1] - l[0]); y = self.x[max(0, b - 60000):b]; n = 2 ** 20; m = np.abs(np.fft.rfft(y * np.hanning(len(y)), n)); f0 = 440 * 2 ** ((self.note - 69) / 12) * (4 if 'Octavin2' in path else 1); best = (0, 0)
        for h in (1, 2, 3):
            lo, hi = (int(f0 * h * 2 ** (k / 20) * n / self.rate) for k in (-1, 1))
            if hi < len(m): k = lo + int(m[lo:hi].argmax()); best = max(best, (m[k], np.log2(k * self.rate / n / (f0 * h))))
        self.tune = 2 ** -best[1]; self.x *= .05 / np.sqrt((y ** 2).mean()) * 2 ** ((60 - self.note) / 40)

    def play(self, ratio, seconds):
        ratio *= self.tune
        need = int(seconds * self.rate * ratio) + 8; a, b = max(self.loops, key=lambda l: l[1] - l[0]); parts = [self.x[:b + 1]]; have = b + 1
        while have < need: parts.append(self.x[a:b + 1]); have += b + 1 - a
        held, off = np.concatenate(parts)[:need], self.x[self.end:]; f = min(len(off), int(.05 * self.rate), need); k = np.linspace(0, 1, f)
        y = np.concatenate([held, off[f:]]); y[need - f:need] = held[need - f:] * np.cos(k * np.pi / 2) + off[:f] * np.sin(k * np.pi / 2)
        pos = np.arange(int(len(y) * SR / self.rate / ratio) - 4) * self.rate * ratio / SR + 1; i = pos.astype(int); i = np.minimum(i, len(y) - 3); u = (pos - i).astype(np.float32); p0, p1, p2, p3 = y[i - 1], y[i], y[i + 1], y[i + 2]
        return p1 + .5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0)))


# stops: rank, octaves above or below the written note, loudness
STOPS = {
    'soft': [('Bourdon8', 0, 1), ('Gamba8', 0, .7)], 'flute': [('FlHarm8', 0, 1), ('Bourdon8', 0, .4)], 'oboe': [('Hautbois8', 0, .9), ('FlHarm8', 0, .6)],
    'pedal': [('Bourdon8', -12, 1.2), ('Bourdon8', 0, .5)], 'great': [('Montre8', 0, 1), ('Bourdon8', 0, .4), ('Montre8', 12, .65), ('Octavin2', 0, .35), ('Trompette8', 0, .6)],
    'reeds': [('Trompette8', 0, 1.3), ('Montre8', 0, .6), ('Montre8', 12, .5), ('Octavin2', 0, .4)], 'depths': [('Montre8', -12, .9), ('Bourdon8', -12, .7), ('Trompette8', -12, 1), ('Montre8', 0, .6)],
    'run': [('Montre8', 0, .7), ('FlHarm8', 12, .55), ('Octavin2', 0, .35)], 'thirtytwo': [('Bourdon8', -12, 1), ('Montre8', -12, .6)],
}


def notes_calm():
    """A flute sings the tune over held stopped pipes."""
    out = []
    for p in S['phrases']:
        out += tune(p, p.get('solo', 'flute'), .62, p.get('lift', 0))
    for v, stop, level in ((0, 'pedal', .55), (1, 'soft', .34), (2, 'soft', .34)): out += held(v, stop, level)
    return out

def notes_drive():
    """Running figures in the hands over a deep pedal: what makes a fight feel like one."""
    out = held(0, 'thirtytwo', .6); k = S['figure']['notes']
    for b, n, c in chords():
        up = sorted({c[1], c[2], c[3], c[1] + 12, c[2] + 12}); path = up + up[-2:0:-1]
        for i in range(round(n * k)): out.append((when(b + i / k), when(b + (i + .92) / k), path[(i + int(b * k)) % len(path)], 'run', .42 if i % k else .55))
        if S['figure'].get('waltz'): out += [(when(b + i), when(b + i + .5), m, 'great', .3) for i in range(int(n)) if i % 3 for m in c[1:]]
    return out

def notes_full():
    """Everything drawn: the tune on trumpets, great chords, and the lowest pipes underneath."""
    out = held(0, 'depths', .6) + held(1, 'great', .42) + held(2, 'great', .42)
    for p in S['phrases']:
        out += tune(p, 'reeds', .95, p.get('lift', 0))
        if p.get('lift'): out += tune(p, 'great', .5, 0)
    return out

def tune(p, stop, level, lift):
    out, b = [], p['at']
    for m, d in zip(p['tune'], p['beats']):
        ms = m if isinstance(m, list) else [m]
        for i, q in enumerate(ms): out.append((when(b + i * d / len(ms)), when(b + (i + 1) * d / len(ms)) - .07, q + lift, stop, level))
        b += d
    return out

def chords():
    out = [(b, n, c) for b, n, c in S['chords']]
    grand = [p for p in S['phrases'] if 'under' in p]
    for p, z in zip(grand, [p['at'] for p in grand[1:]] + [S['beats']]):
        b = p['at']
        for i, u in enumerate(p['under']): last = i == len(p['under']) - 1; n = z - b if last else p['beats'][i]; t = p['tune'][i]; out.append((b, n, u + [t])); b += p['beats'][i]
    return out

def held(v, stop, level):
    """One inner voice, tied over wherever the note stays the same."""
    out = []; fresh = [p['at'] for p in S['phrases'] if 'under' in p]
    for b, n, c in chords():
        if out and out[-1][2] == c[v] and abs(out[-1][1] - b) < 1e-6 and b not in fresh: out[-1][1] = b + n
        else: out.append([b, b + n, c[v]])
    return [(when(a), when(z) - .05, m, stop, level) for a, z, m in out]


RANKS = {}
def ring(a):
    """One key pressed: every drawn stop speaks, slightly apart, from its own side of the case."""
    i, (t, off, m, stop, level) = a; r = np.random.default_rng(i); out = []
    for rank, shift, k in STOPS[stop]:
        q = m + shift; pipe = min(RANKS[rank], key=lambda p: (abs(p.note - q), p.note)); cents = np.random.default_rng(q * 131 + sum(map(ord, rank))).normal(0, 1.5)
        x = pipe.play(2 ** ((q - pipe.note) / 12 + cents / 1200), off - t); side = (.45 if q % 2 else -.45) * (1 if rank != 'Hautbois8' else .4); g = (side + 1) * np.pi / 4
        out.append((int((t + abs(r.normal(0, .006)) + .012) * SR), x * k * level, np.cos(g), np.sin(g)))
    return out


def cathedral(seed, seconds=8.5):
    """The echo of a great stone church: first reflections, then a tail whose bass rings for seven seconds and whose treble dies in two."""
    r = np.random.default_rng(seed); n = int(seconds * SR); t = np.arange(n) / SR; out = np.zeros((n, 2)); hz = np.fft.rfftfreq(n, 1 / SR)
    edges = [0, 90, 180, 350, 700, 1400, 2800, 5600, 22050]; rt = [6.0, 7.0, 6.8, 6.2, 5.2, 3.9, 2.3, 1.1]; tone = [.6, .8, 1, 1, 1, .95, .75, .4]
    for c in range(2):
        for lo, hi, d, g in zip(edges, edges[1:], rt, tone):
            m = np.clip((hz - lo * .8) / (lo * .4 + 1), 0, 1) * np.clip((hi * 1.2 - hz) / (hi * .4), 0, 1); y = np.fft.irfft(np.fft.rfft(r.normal(0, 1, n)) * m, n); y /= np.sqrt(np.mean(y ** 2)) + 1e-9
            out[:, c] += y * g * 10 ** (-3 * t / d) * (1 - np.exp(-t / .07)) * np.sqrt((hi - lo) / 22050 + .02)
        for k in range(26):
            at = int((.018 + .15 * (k / 26) ** 1.3 + r.uniform(0, .006)) * SR); w = int(r.integers(20, 90)); out[at:at + w, c] += np.hanning(w) * r.choice([-1, 1]) * 9 * np.exp(-k / 11) / np.sqrt(w)
    return out / np.sqrt((out ** 2).sum(0))


def place(dry, wet, direct):
    n = 1 << int(np.ceil(np.log2(len(dry) + 9 * SR))); ir = cathedral(7); out = np.empty_like(dry)
    for c in range(2): out[:, c] = np.fft.irfft(np.fft.rfft(dry[:, c] * .8 + dry[:, 1 - c] * .2, n) * np.fft.rfft(ir[:, c], n), n)[:len(dry)]
    return dry * direct + out * wet


def struck(events, prog):
    """Timpani and bells: (seconds, note, velocity) through fluidsynth."""
    ev = b''; last = 0; var = lambda v: bytes([v >> 14 & 127 | 128, v >> 7 & 127 | 128, v & 127]); marks = sorted([(int(t * 960), 0x90, n, v) for t, n, v in events] + [(int((t + 4) * 960), 0x80, n, 0) for t, n, v in events])
    for t, s, n, v in marks: ev += var(t - last) + bytes([s, n, v]); last = t
    trk = b'\0\xff\x51\x03\x0f\x42\x40' + b'\0' + bytes([0xc0, prog]) + ev + b'\0\xff\x2f\0'
    with tempfile.TemporaryDirectory() as d:
        open(f'{d}/a.mid', 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 960) + b'MTrk' + struct.pack('>I', len(trk)) + trk)
        subprocess.run(['fluidsynth', '-ni', '-R', '0', '-C', '0', '-g', '0.6', '-r', str(SR), '-F', f'{d}/a.wav', FONT, f'{d}/a.mid'], check=True, capture_output=True)
        w = wave.open(f'{d}/a.wav'); x = np.frombuffer(w.readframes(w.getnframes()), '<i2').reshape(-1, 2) / 32768
    out = np.zeros((N, 2)); k = min(N, len(x)); out[:k] = x[:k]; return out / np.abs(out).max()


def voice(x):
    """Small speakers drown in pedal notes, so the lowest octaves step back and the upper pipes come forward."""
    hz = np.fft.rfftfreq(len(x), 1 / SR); gain = np.interp(np.log2(hz + 1), np.log2([20, 40, 90, 180, 350, 900, 2500, 9000, 22050]), [-24, -12, -9, -5, -1, 2, 6, 6, 0])
    return np.fft.irfft(np.fft.rfft(x, axis=0) * 10 ** (gain / 20)[:, None], len(x), axis=0)


def level(y, want):
    """Brings a layer to its loudness; the few peaks that would not fit are rounded off."""
    log = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], input=y.astype('<f4').tobytes(), capture_output=True, check=True).stderr.decode()
    y = y * 10 ** ((want - float(log.rsplit('I:', 1)[1].split()[0])) / 20); a = np.abs(y); return np.where(a > .7, np.sign(y) * (.7 + .25 * np.tanh((a - .7) / .25)), y)


def ride(y):
    """A hand on the swell pedal: evens out half of the difference between loud and soft stretches, then holds back any note that would stand out. Round and round, like the loop itself."""
    def loud(seconds):
        k = int(seconds * SR); w = np.zeros(len(y)); w[:k] = np.hanning(k); w = np.roll(w / w.sum(), -k // 2); return np.sqrt(np.maximum(np.fft.irfft(np.fft.rfft((y ** 2).mean(1)) * np.fft.rfft(w), len(y)), 1e-9))
    now = loud(4); y = y * np.sqrt(np.median(now) / now)[:, None]
    now = loud(.8); return y * np.minimum(1, 1.15 * np.sqrt((y ** 2).mean()) / now)[:, None]


def layer(job):
    piece, name = job; pick(piece)
    dry = np.zeros((N, 2)); keys = {'calm': notes_calm, 'drive': notes_drive, 'full': notes_full}[name]()
    for a in enumerate(keys):
        for at, x, l, r in ring(a): e = min(N, at + len(x)); dry[at:e, 0] += x[:e - at] * l; dry[at:e, 1] += x[:e - at] * r
    dry /= np.sqrt((dry[:LENGTH * SR] ** 2).mean()) * 8
    on = lambda marks: [(when(b), n, v) for b, n, v in marks]
    if name == 'calm': dry += .16 * struck(on(S['bells']), 14)
    if name == 'drive': dry += .30 * struck(on(S['drums']), 47)
    if name == 'full':
        roll = [(when(a + i / 8), n, int(30 + 60 * i / 8 / (b - a))) for a, b, n in S['rolls'] for i in range(round((b - a) * 8))]
        dry += .34 * struck(roll + on(S['strokes']), 47) + .10 * struck(on(S['peals']), 14)
    x = place(dry, *{'calm': (1.0, .28), 'drive': (.55, .55), 'full': (.85, .5)}[name]); x = voice(x); n = LENGTH * SR; y = x[:n].copy(); y[:N - n] += x[n:]      # the last echo falls over the start, so the loop has no seam
    y = ride(y); y *= .8 / np.abs(y).max(); p = int(PAD * SR); y = np.concatenate([y[-p:], y, y[:p]]); y = level(y, LOUD[name] + S.get('trim', {}).get(name, 0)); os.makedirs(os.path.join(OUT, piece), exist_ok=True); out = os.path.join(OUT, piece, name + '.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '112k', out], input=(y * 32767).astype('<i2').tobytes(), check=True); return piece, name, len(keys), os.path.getsize(out)


def opening():
    """Before the piece begins: one low pipe, then a chord of D minor that builds upwards and is let go into the echo."""
    keys = [(0, 6.4, 38, 'pedal', .8), (.9, 6.4, 50, 'soft', .5), (1.7, 6.3, 57, 'soft', .5), (2.5, 6.3, 62, 'soft', .5), (3.2, 6.2, 65, 'flute', .5), (3.9, 6.2, 69, 'flute', .55), (4.5, 6.1, 74, 'oboe', .4)]; n = 20 * SR; dry = np.zeros((n, 2))
    for a in enumerate(keys):
        for at, x, l, r in ring(a): e = min(n, at + len(x)); dry[at:e, 0] += x[:e - at] * l; dry[at:e, 1] += x[:e - at] * r
    y = voice(place(dry, 1.0, .28))[:11 * SR]; y *= .6 / np.abs(y).max(); y[-3 * SR:] *= np.linspace(1, 0, 3 * SR)[:, None] ** 2; out = os.path.join(OUT, 'opening.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '112k', out], input=(y * 32767).astype('<i2').tobytes(), check=True); return 'opening', len(keys), os.path.getsize(out)


if __name__ == '__main__':
    for d in sorted(glob.glob(os.path.join(PIPES, '*8')) + glob.glob(os.path.join(PIPES, '*2'))): RANKS[os.path.basename(d)] = [Pipe(f) for f in sorted(glob.glob(d + '/*.wav'))]
    if not sys.argv[3:]: print(*opening())
    with ProcessPoolExecutor(3) as ex:
        for r in ex.map(layer, [(p, n) for p in sys.argv[3:] or ALL for n in ('calm', 'drive', 'full')]): print(*r)
