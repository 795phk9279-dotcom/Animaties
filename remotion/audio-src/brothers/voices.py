# Dialogue of the brothers clip with Kokoro (open TTS, Apache-2.0). Writes one trimmed wav per line.
# usage: python voices.py <folder with model.onnx + voices.bin> <outdir>
# model: github.com/thewh1teagle/kokoro-onnx, release model-files-v1.0
import sys, os, json, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
src, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
k = Kokoro(os.path.join(src, "model.onnx"), os.path.join(src, "voices.bin"))
LINES = [  # id, who, voice, speed, text
    ("r1", "rich", "bm_george", 1.0, "Still poor, boys?"),
    ("w1", "lady", "bf_isabella", 1.0, "Darling, is that a car, or a recycling bin?"),
    ("w2", "lady", "bf_isabella", 1.15, "Ha ha ha ha ha!"),
    ("r2", "rich", "bm_george", 1.15, "Ha! Ha! Ha! Ha!"),
    ("c1", "curly", "am_puck", 1.08, "It's our delivery van. We're building something."),
    ("r3", "rich", "bm_george", 1.05, "Building? You can't even afford lunch!"),
    ("f1", "fade", "am_michael", 1.0, "Laugh all you want. We'll keep growing."),
    ("w3", "lady", "bf_isabella", 1.1, "Do something!"),
    ("r4", "rich", "bm_george", 0.95, "It's... resting."),
    ("c2", "curly", "am_puck", 1.05, "Need a ride?"),
    ("f2", "fade", "am_michael", 1.0, "The recycling bin has two seats left."),
]
meta = {}
for id, who, v, sp, text in LINES:
    x, sr = k.create(text, voice=v, speed=sp, lang="en-gb" if v[0] == "b" else "en-us")
    e = np.abs(x); on = np.flatnonzero(e > 0.015 * e.max()); x = x[max(0, on[0] - 480):on[-1] + 1200]
    sf.write(f"{out}/{id}.wav", x, sr); meta[id] = dict(who=who, text=text, dur=round(len(x) / sr, 3)); print(id, meta[id]["dur"], text)
json.dump(meta, open(f"{out}/lines.json", "w"), indent=1); print("total", sum(m["dur"] for m in meta.values()))
