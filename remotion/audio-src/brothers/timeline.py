# The one place for timing of the brothers clip: start second of every line; writes src/videos/brothers/lips.json
import sys, json, numpy as np, soundfile as sf
START = dict(r1=2.75, w1=4.45, w2=7.1, r2=7.35, c1=9.0, r3=11.35, f1=13.75, w3=18.0, r4=19.25, c2=21.5, f2=22.45)
TOTAL, FPS = 30.0, 30
if __name__ == "__main__":
    d, out = sys.argv[1:3]; meta = json.load(open(f"{d}/lines.json")); res = {}
    for k, t in START.items():
        x, sr = sf.read(f"{d}/{k}.wav"); n = int(np.ceil(len(x) / sr * FPS)); o, w = [], []; h = sr // FPS
        for i in range(n):
            s = x[max(0, i * h - h // 3): (i + 1) * h + h // 3]; s = s if len(s) else np.zeros(8); S = np.abs(np.fft.rfft(s * np.hanning(len(s)))) ; fr = np.fft.rfftfreq(len(s), 1 / sr); o.append(np.sqrt((s**2).mean())); b = lambda a, c: S[(fr >= a) & (fr < c)].sum(); w.append(b(1600, 3200) / (b(200, 1200) + 1e-6))
        o = np.array(o); o = np.clip(o / np.percentile(o, 92), 0, 1)**.75; o[o < .12] = 0; w = np.clip(np.array(w) * 1.6, 0, 1); o = np.convolve(o, [.15, .7, .15], "same"); w = np.convolve(w, [.25, .5, .25], "same")
        res[k] = dict(who=meta[k]["who"], start=t, dur=meta[k]["dur"], text=meta[k]["text"], open=[round(float(a), 2) for a in o], wide=[round(float(a), 2) for a in w])
    json.dump(res, open(out, "w")); ks = sorted(START, key=START.get)
    for a, b in zip(ks, ks[1:]): print(a, START[a], "->", round(START[a] + res[a]["dur"], 2), "gap", round(START[b] - START[a] - res[a]["dur"], 2))
