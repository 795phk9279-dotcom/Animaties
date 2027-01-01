# Sound for the brothers clip: voices, synthesized effects, an original little score. usage: mix.py <voice dir> <out.wav>
import sys, json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly
from timeline import START, TOTAL
SR = 48000; N = int(TOTAL * SR); rg = np.random.default_rng(4); src, out = sys.argv[1:3]
def filt(x, lo=None, hi=None, o=2): return sosfilt(butter(o, [lo, hi] if lo and hi else (lo or hi), "band" if lo and hi else ("high" if lo else "low"), fs=SR, output="sos"), x)
def T(d): return np.arange(int(d * SR)) / SR
def put(tr, x, t, g=1.0, pan=0.0):
    i = int(t * SR); n = min(len(x), N - i); a = (pan + 1) * np.pi / 4
    if n > 0: tr[i:i + n, 0] += x[:n] * g * np.cos(a) * 1.414; tr[i:i + n, 1] += x[:n] * g * np.sin(a) * 1.414
noise = lambda d: rg.normal(size=int(d * SR))
def curve(d, pts): return np.interp(T(d), [p[0] for p in pts], [p[1] for p in pts])
voice, fx, mus = (np.zeros((N, 2)) for _ in range(3)); meta = json.load(open(f"{src}/lines.json")); PAN = dict(rich=.18, lady=-.02, fade=-.12, curly=-.06)
for k, t in START.items():
    x, sr = sf.read(f"{src}/{k}.wav"); x = filt(resample_poly(x, SR // sr, 1), 90); x = x / np.sqrt(np.mean(x[np.abs(x) > .02]**2)) * .13; x = np.tanh(x * 2.2) / 2.2
    f = int(.008 * SR); x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f); put(voice, x, t, .7 if k == "r2" else 1, PAN[meta[k]["who"]]); put(voice, filt(x, 400, 5000), t + .023, .07, .6); put(voice, filt(x, 400, 5000), t + .034, .06, -.6)
def engine(d, rpm, rough=.3, tone=900):  # firing pulses through a pipe
    f = curve(d, rpm) / 60 * 2; ph = np.cumsum(f) / SR; s = sum(np.sin(2 * np.pi * ph * h + h * h) / h**.9 * (1 if h % 2 else .6) for h in (.5, 1, 1.5, 2, 3, 4, 5, 6)); s = s * (1 + rough * filt(noise(d), None, 40) * 8); return filt(np.tanh(s * .8) + .12 * filt(noise(d), 300, 2500) * (1 + np.sin(2 * np.pi * ph)), 50, tone)
# street: soft air, birds
air = filt(noise(TOTAL), 150, 900) * .012; put(fx, air, 0); 
for t in (.5, 3.4, 9.2, 14.1, 14.9, 19.0, 24.6, 28.3):
    for j in range(3): d = .09; put(fx, np.sin(2 * np.pi * np.cumsum(3600 + 900 * np.sin(np.linspace(0, 5 + j, int(d * SR)))) / SR) * np.hanning(int(d * SR)), t + j * .13, .018, rg.uniform(-.8, .8))
# arrival, skid, idle, a cheeky horn
d = 2.5; e = engine(d, [(0, 5200), (.5, 6300), (1.1, 4200), (1.6, 2600), (2.3, 1000), (2.5, 950)], tone=1600); put(fx, e * curve(d, [(0, .03), (1.2, .16), (2.1, .22), (2.5, .09)]), 0, 1, .35)
d = .8; sk = sum(np.sin(2 * np.pi * np.cumsum(f * (1 + .02 * filt(noise(d), None, 30) * 10)) / SR) for f in (1180, 1630, 2240)); put(fx, filt(sk, 800, 5000) * curve(d, [(0, 0), (.1, 1), (.55, .7), (.8, 0)]), 1.55, .035, .3)
put(fx, engine(14.2, [(0, 950), (14.2, 950)], .5, 420) * curve(14.2, [(0, .07), (.5, .035), (13.6, .035), (14.2, .05)]), 2.45, 1, .3)
for t, d in ((2.36, .09), (2.5, .16)): x = sum(np.sign(np.sin(2 * np.pi * f * T(d))) for f in (440, 554)); put(fx, filt(x, 300, 3500) * np.minimum(1, np.minimum(T(d) / .006, (d - T(d)) / .02)), t, .05, .3)
def hit(f, d, g=1): return sum(np.sin(2 * np.pi * f * m * T(d)) * np.exp(-T(d) * (6 + 5 * i)) / (i + 1) for i, m in enumerate((1, 2.76, 5.4, 8.9))) * g
for t, g in ((6.25, .16), (6.45, .08), (6.63, .05)): put(fx, hit(820, .5) + filt(noise(.5), 1500) * np.exp(-T(.5) * 70), t, g, -.2)   # number plate drops
def whoosh(d): return filt(noise(d), 300, 2600) * np.sin(np.pi * T(d) / d)**2
for t in (2.5, 6.95, 20.4, 25.4, 27.6): put(fx, whoosh(.4), t, .035)
# revving, backfire, steam
d = .6; put(fx, engine(d, [(0, 1000), (.22, 5200), (.34, 3000), (.55, 6900), (.6, 7000)], .3, 1900) * curve(d, [(0, .1), (.5, .26), (.6, .2)]), 15.97, 1, .2)
d = 1.6; b = (filt(noise(d), None, 1800) * np.exp(-T(d) * 9) * 1.3 + np.sin(2 * np.pi * np.cumsum(40 + 90 * np.exp(-T(d) * 14)) / SR) * np.exp(-T(d) * 5) * 1.5 + filt(noise(d), 1500) * np.exp(-T(d) * 45)); put(fx, np.tanh(b * 1.4), 16.55, .42)
d = 13.3; st = filt(noise(d), 2200, 9000) * curve(d, [(0, 0), (.15, 1), (1.5, .5), (4, .25), (9, .2), (13.3, .1)]) * (1 + .3 * np.sin(2 * np.pi * 3 * T(d))); put(fx, st, 16.6, .035, .2)
for i, t in enumerate((16.95, 17.15, 17.42, 17.8)): put(fx, engine(.16, [(0, 700 - 100 * i), (.16, 200)], .8, 500) * np.hanning(int(.16 * SR)), t, .25 - .05 * i, .2)
for t in (17.05, 17.3): put(fx, hit(520 if t < 17.2 else 430, .4), t, .07, .3)
# the little hatchback
d = 9.55; put(fx, engine(d, [(0, 1500), (.9, 2300), (1.2, 1100), (4.9, 950), (5.2, 2200), (6.6, 2900), (7.2, 2300), (9.55, 3300)], .35, 620) * curve(d, [(0, .03), (.6, .12), (1.3, .045), (4.9, .045), (5.3, .11), (7.2, .11), (9.55, .03)]), 20.45, 1, -.15)
for t, d in ((21.02, .08), (21.16, .1)): x = sum(np.sin(2 * np.pi * f * T(d)) + .3 * np.sin(6 * np.pi * f * T(d)) for f in (620, 780)); put(fx, x * np.minimum(1, np.minimum(T(d) / .005, (d - T(d)) / .02)), t, .05, -.3)
for t in (25.35, 25.47): put(fx, filt(noise(.25), None, 700) * np.exp(-T(.25) * 30) + .5 * np.sin(2 * np.pi * 75 * T(.25)) * np.exp(-T(.25) * 20), t, .22, -.1)
# score, 112 bpm: sneaky plucks for the couple, warm guitar-like chords for the brothers, everything together at the end
B = 60 / 112; hz = lambda m: 440 * 2**((m - 69) / 12)
def pluck(m, d=.5, br=6): f = hz(m); return sum(np.sin(2 * np.pi * f * h * T(d)) * np.exp(-T(d) * (br + 3 * h)) / h**1.3 for h in range(1, 8)) * np.minimum(1, T(d) / .003)
def pad(ms, d): x = sum(np.sin(2 * np.pi * hz(m) * (1 + dt) * T(d)) + .35 * np.sin(4 * np.pi * hz(m) * (1 - dt) * T(d)) for m in ms for dt in (-.002, .0015)); return x * np.minimum(1, np.minimum(T(d) / .35, (d - T(d)) / .5)) / len(ms)
def kick(): d = .3; return np.sin(2 * np.pi * np.cumsum(48 + 90 * np.exp(-T(d) * 30)) / SR) * np.exp(-T(d) * 12)
def shaker(): d = .06; return filt(noise(d), 6000) * np.exp(-T(d) * 60)
def sneaky(a, b, g=.05):
    bass, mel = [45, 52, 45, 51, 45, 50, 44, 52], [69, None, 72, 71, None, 69, 68, None, 69, 76, None, 75, 74, None, 71, None]; n = int((b - a) / (B / 2))
    for i in range(n):
        t = a + i * B / 2; m = mel[i % 16]
        if i % 2 == 0: put(mus, pluck(bass[(i // 2) % 8], .4, 7), t, g * 1.5, -.15)
        if m: put(mus, pluck(m, .3, 11), t, g, .25)
        if i % 4 == 2: put(mus, shaker(), t, g * .8, .4)
def warm(a, chords, g=.05, beat=False, step=4):
    for k, c in enumerate(chords):
        t = a + k * step * B; put(mus, pad(c, step * B + .4), t, g * .9); put(mus, pluck(c[0] - 12, 1.2, 2.5), t, g * 1.6)
        for j, q in enumerate([0, 2, 1, 2, 3, 2, 1, 2][: step * 2]): put(mus, pluck(c[q % len(c)] + 12, .9, 3.5), t + j * B / 2, g * .95, .3 * (-1)**j)
        if beat:
            for j in range(step): put(mus, kick(), t + j * B, g * 2.4) if j % 2 == 0 else None; put(mus, shaker(), t + j * B, g, .3); put(mus, shaker(), t + (j + .5) * B, g * 1.5, -.3)
            for j in (1, 3): 
                if j < step: put(mus, filt(noise(.12), 900, 5000) * np.exp(-T(.12) * 35), t + j * B, g * .9)
sneaky(0, 8.8); warm(8.9, [[57, 60, 64, 69]], .032); sneaky(11.25, 13.4, .045); warm(13.55, [[53, 57, 60, 65], [55, 59, 62, 67]], .06, step=2); warm(15.7, [[48, 55, 60, 64]], .05, step=1)
for i, m in enumerate((64, 63, 62, 61)): put(mus, pluck(m - 12, .5, 4), 18.95 + .0 + i * .28 if i < 1 else 20.42 - .84 + i * .25, .0)
for i, (m, t) in enumerate(((55, 17.1), (54, 17.35), (53, 17.6))): put(mus, pluck(m, .6, 4), t, .09)
warm(20.5, [[48, 55, 60, 64], [53, 57, 60, 65], [55, 59, 62, 67], [48, 55, 60, 64]], .06, True); t_end = 20.5 + 16 * B
put(mus, pad([48, 55, 60, 64, 67], 1.1), 28.9, .06)
env = np.sqrt(filt((voice**2).sum(1), None, 5).clip(0)); duck = 1 - .5 * np.clip(env / .08, 0, 1); mus *= duck[:, None]
m = voice + fx * .8 + mus * 1.25; fade = np.ones(N); k = int(.7 * SR); fade[-k:] = np.cos(np.linspace(0, np.pi / 2, k))**1.2; m *= fade[:, None]; m = m / np.abs(m).max() * 1.5; m = np.tanh(m) * .89; sf.write(out, m, SR, subtype="PCM_24"); rms = lambda x: 20 * np.log10(np.sqrt((x**2).mean()) + 1e-9); print("rms voice %.1f fx %.1f music %.1f" % (rms(voice), rms(fx * .8), rms(mus * 1.25)))
