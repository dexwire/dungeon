"""Sings the Latin of score.json: python3 choir.py OUT_DIR  (needs numpy, and festival with festvox-itapc16k and festvox-italp16k)

Two recorded Italian voices speak each line in the rhythm of the music on one flat pitch. Their changing mouth shapes are
measured, and every singer is then rebuilt from scratch with those shapes and a pitch, vibrato, timing and throat of their own.
Writes far.wav (a small group of monks, then a distant choir) and near.wav (the full choir), dry, in stereo."""
import json, os, subprocess, sys, tempfile, wave
from concurrent.futures import ProcessPoolExecutor
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); S = json.load(open(os.path.join(HERE, 'score.json')))
SR, HOP, BEAT = 32000, 160, 60 / S['bpm']                                # 5 ms frames
N = int((S['beats'] * BEAT + S['tail']) * SR); F = N // HOP + 1
LEAD = 0.35                                                             # room before a line for its first consonants
VOICES = {'m': ('voice_pc_diphone', 120.0), 'f': ('voice_lp_diphone', 200.0)}
LONG = {'s': .13, 'f': .11, 'k': .085, 't': .08, 'r': .075, 'v': .07, 'w': .06, 'j': .06, 'l': .075, 'm': .09, 'n': .085, 'd': .06, 'b': .06}
NOISY = set('sfkt'); BINS = np.arange(0, 8001, 40.0)
GAIN = {'s': .45, 'f': .6, 'k': .8, 't': .8}


def phones(line):
    """(phone, start, length) with every vowel starting on its beat and its consonants tucked in before."""
    t = line['at'] * BEAT; marks = []
    for (pre, v, post), b in zip(line['syllables'], line['beats']): marks.append((t, pre.split(), v, post.split(), b * BEAT)); t += b * BEAT
    out = []
    for i, (t, pre, v, post, d) in enumerate(marks):
        for k, c in enumerate(pre): out.append((c, t - sum(LONG[q] for q in pre[k:]), LONG[c]))
        nxt = sum(LONG[q] for q in marks[i + 1][1]) if i + 1 < len(marks) else 0
        end = t + d - nxt - sum(LONG[q] for q in post); out.append((v, t, end - t)); u = end
        for c in post: out.append((c, u, LONG[c])); u += LONG[c]
    return out


def speak(line, sex):
    voice, f0 = VOICES[sex]; ph = phones(line); start = line['at'] * BEAT - LEAD; short = [(p, min(d, .26)) for p, _, d in ph]      # spoken at a natural pace, stretched later
    segs = ['(# 0.2)'] + [f'({p} {d:.4f} (0 {f0}) ({d * .9:.4f} {f0}))' for p, d in short] + ['(# 0.3)']
    with tempfile.TemporaryDirectory() as tmp:
        scm, wav = os.path.join(tmp, 'a.scm'), os.path.join(tmp, 'a.wav')
        open(scm, 'w').write(f"({voice})\n(set! u (utt.synth (Utterance Segments ({' '.join(segs)}))))\n(utt.save.wave u \"{wav}\" 'riff)\n")
        said = subprocess.run(['festival', '-b', scm], check=True, capture_output=True, text=True); assert 'default diphone' not in said.stdout + said.stderr, said.stdout + said.stderr
        w = wave.open(wav); assert w.getframerate() == 16000; x = np.frombuffer(w.readframes(w.getnframes()), np.int16) / 32768
    return x, ph, short, start, f0


def shapes(line, sex):
    """Per 5 ms frame: the voiced spectrum and the noise spectrum over BINS."""
    x, ph, short, start, f0 = speak(line, sex); hop, size = 80, 1024; win = np.hanning(size); x = np.pad(x, (size // 2, size)); n = (len(x) - size) // hop
    mag = np.abs(np.fft.rfft(np.stack([x[i * hop:i * hop + size] * win for i in range(n)]), 2048)) / win.sum() * 2; hz = np.arange(1025) * 16000 / 2048
    harm = np.arange(1, int(7600 / f0)); w = int(f0 * .35 / 7.8)
    peaks = np.stack([mag[:, max(0, int(h * f0 / 7.8125) - w):int(h * f0 / 7.8125) + w + 1].max(1) for h in harm], 1)
    env = np.stack([np.interp(BINS, harm * f0, np.log(p + 1e-6)) for p in peaks]); rms = np.sqrt((mag ** 2).mean(1))
    noise = np.stack([np.interp(BINS, hz, np.convolve(m, np.ones(15) / 15, 'same')) for m in mag])
    # lay the spoken frames out in singing time: the ends of each sound keep their pace, and the middle of a vowel is drawn out
    n = int((ph[-1][1] + ph[-1][2] - start + .3) * 200); src = np.zeros(n); u = .2; src[:] = np.interp(np.arange(n) / 200 + start, [ph[0][1] - .2, ph[0][1]], [0, .2])
    for (p, t, d), (_, k) in zip(ph, short):
        q = np.arange(n) / 200 + start - t; on = (q >= 0) & (q < d); src[on] = np.interp(q[on], [0, k * .62, d - k * .2, d], [u, u + k * .62, u + k * .8, u + k]); u += k; src[q >= d] = u + np.minimum(q[q >= d] - d, .2)
    at = np.clip(src * 200, 0, len(peaks) - 1.001); i = at.astype(int); f = (at - i)[:, None]; lay = lambda m: m[i] * (1 - f) + m[i + 1] * f
    env, noise, rms = lay(env), lay(noise), lay(rms[:, None])[:, 0]
    voiced, hiss = np.zeros(n), np.zeros(n)
    for p, t, d in ph:
        a, b = int((t - start) * 200), int((t - start + d) * 200); (hiss if p in NOISY else voiced)[a:b] = GAIN.get(p, 1)
        if p in 'aeiouEO' or p[-1] == '1':                                                # hold each vowel at an even strength, with a slight fall
            seg = slice(a + 3, max(a + 4, b - 3)); level = np.log(rms[seg] + 1e-6); env[seg] -= (level - np.median(level))[:, None] * .8
    k = np.hanning(9); k /= k.sum(); voiced, hiss = np.convolve(voiced, k, 'same'), np.convolve(hiss, np.hanning(5) / 2, 'same')
    env = np.apply_along_axis(lambda c: np.convolve(np.pad(c, 3, 'edge'), np.ones(7) / 7, 'valid'), 0, env)
    ref = np.sqrt(np.median(rms[voiced > .9] ** 2)); return np.exp(env) / ref, noise / ref, voiced, hiss, start


def singer(a):
    """One person singing one line. notes: MIDI per syllable (or several to slide through)."""
    li, sex, notes, seed, wobble, level = a; line = S['lines'][li]; r = np.random.default_rng(seed); env, noise, voiced, hiss, start = SHAPES[li, sex]
    n = len(env); T = n * HOP; t = np.arange(n) / 200 + start; pitch = np.zeros(n); b = line['at'] * BEAT; f = None
    for m, d in zip(notes, line['beats']):
        ms = m if isinstance(m, list) else [m]
        for i, q in enumerate(ms): pitch[t >= b + i * d * BEAT / len(ms) - .03] = q + 0.0
        if f is None: pitch[t < b] = ms[0]
        b += d * BEAT
    k = np.hanning(19 + int(r.integers(0, 10))); pitch = np.convolve(np.pad(pitch, len(k) // 2, 'edge'), k / k.sum(), 'valid')[:n]
    drift = np.convolve(r.normal(0, 1, n + 200), np.hanning(201) / 10, 'valid')[:n]; since = np.minimum(1, np.maximum(0, (t - line['at'] * BEAT) / .6))
    pitch = pitch + r.normal(0, .07) + .035 * drift + wobble * since * np.sin(2 * np.pi * (r.uniform(4.7, 5.8) * t + r.random()))
    f0 = 440 * 2 ** ((pitch - 69) / 12); throat = r.normal(1.0, .035) * (1.04 if sex == 'm' else 1.0)
    up = lambda c: np.interp(np.arange(T) / HOP, np.arange(n), c); phase = 2 * np.pi * np.cumsum(up(f0)) / SR; out = np.zeros(T, np.float32); amps = []
    frames = np.arange(n)
    for h in range(1, int(9000 / f0.min()) + 1):
        q = h * f0 / throat / 40; i = np.minimum(q.astype(int), len(BINS) - 2); u = np.minimum(q - i, 1); a = env[frames, i] * (1 - u) + env[frames, i + 1] * u
        amps.append(a * voiced * np.clip((8200 - h * f0) / 1200, 0, 1) * (1 + .5 * np.exp(-((h * f0 - 2900) / 500) ** 2)))
    amps = np.stack(amps); power = np.sqrt((amps ** 2).sum(0) / 2) + 1e-6; amps *= (np.maximum(power, .02) ** -.55)[None]      # high notes miss the formants, so even out the strength
    for h, a in enumerate(amps, 1):
        if a.max() > 1e-4: out += (up(a) * np.sin(h * phase + r.random() * 6.283)).astype(np.float32)
    # consonants and breath: noise shaped frame by frame
    size = 2 * HOP; win = np.hanning(size + 1)[:size]; hz = np.fft.rfftfreq(size, 1 / SR); air = np.zeros(T + size)
    for j in range(n):
        g = hiss[j] * noise[j] * 14 + voiced[j] * env[j] * .035
        if g.max() > 1e-4: air[j * HOP:j * HOP + size] += np.fft.irfft(np.interp(hz, BINS, g, right=float(g[-1]) * .3) * np.exp(1j * r.random(len(hz)) * 6.283) * np.sqrt(size) * .5, size) * win
    late = int(r.normal(0, .016) * SR); at = int(start * SR) + late; return at, (out + air[:T]) * level, r.uniform(-1, 1)


SHAPES = {}
def prep(k): return k, shapes(S['lines'][k[0]], k[1])


def main(out):
    keys = [(i, s) for i in range(6) for s in 'mf']
    with ProcessPoolExecutor() as ex: SHAPES.update(ex.map(prep, keys))
    jobs = {'far': [], 'near': []}; seed = 0
    def group(name, li, sex, notes, many, wobble, level, seat):
        nonlocal seed
        for _ in range(many): seed += 1; jobs[name].append(((li, sex, notes, seed, wobble, level / np.sqrt(many)), seat))
    lift = lambda ns, d: [[x + d for x in n] if isinstance(n, list) else n + d for n in ns]
    for li, line in enumerate(S['lines']):
        if 'chant' in line:
            c = line['chant']; group('far', li, 'm', c, 5, .06, 1, -.1); group('near', li, 'm', c, 9, .10, 1.2, -.25)
            group('near', li, 'm', lift(c, -12) if li == 0 else c, 4, .08, .7, .3)
            if li == 1: group('near', li, 'm', lift(c, 7), 5, .10, .65, .35)      # the old way of adding a second voice: the same tune a fifth above
            if li == 2: group('near', li, 'f', lift(c, 12), 8, .14, 1.0, .3)
        else:
            for v, (sex, seat, k) in enumerate([('m', -.55, 1.1), ('m', -.2, .9), ('f', .25, .85), ('f', .55, .9)]):
                ns = [p[v] for p in line['parts']]; group('near', li, sex, ns, 7, .16, k, seat)
                if v: group('far', li, sex, ns, 4, .10, .5, seat * .8)
    everyone = [(n, a, s) for n in jobs for a, s in jobs[n]]; mix = {n: np.zeros((N, 2)) for n in jobs}
    with ProcessPoolExecutor() as ex:                                    # forked after SHAPES is filled, so the singers can read it
        for (name, _, seat), (at, x, side) in zip(everyone, ex.map(singer, [a for _, a, _ in everyone], chunksize=2)):
            p = (np.clip(seat + side * .25, -1, 1) + 1) * np.pi / 4; e = min(N, at + len(x)); s = max(0, at); y = x[s - at:e - at]; mix[name][s:e, 0] += y * np.cos(p); mix[name][s:e, 1] += y * np.sin(p)
            if at < 0: y = x[:-at]; q = int(S['beats'] * BEAT * SR) + at; mix[name][q:q + len(y), 0] += y * np.cos(p); mix[name][q:q + len(y), 1] += y * np.sin(p)      # the first consonant belongs to the end of the loop
    os.makedirs(out, exist_ok=True)
    for n, m in mix.items():
        m *= .9 / np.abs(m).max(); w = wave.open(os.path.join(out, n + '.wav'), 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((m * 32767).astype('<i2').tobytes()); w.close(); print(n, 'done')


if __name__ == '__main__': main(sys.argv[1])
