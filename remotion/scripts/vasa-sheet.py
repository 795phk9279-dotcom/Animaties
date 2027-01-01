# Storyboard sheet: frame near the start and near the end of every shot. usage: python scripts/vasa-sheet.py video.mp4 out.jpg
import re, subprocess, sys
from PIL import Image, ImageDraw
rows = [(int(a), int(b)) for a, b in re.findall(r"\(frames (\d+)-(\d+)\)", open("src/videos/vasa/SHOTPLAN.md", encoding="utf-8").read())]
W, H, N = 200, 356, 6
want = [f for a, b in rows for f in (a + 8, b - 3)]
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", sys.argv[1], "-vf", f"select='{'+'.join(f'eq(n,{f})' for f in want)}',scale={W}:{H}", "-vsync", "0", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
ims = [Image.frombytes("RGB", (W, H), raw[i * W * H * 3:(i + 1) * W * H * 3]) for i in range(len(want))]
S = Image.new("RGB", (N * (2 * W + 10), -(-len(rows) // N) * (H + 22)), "white"); d = ImageDraw.Draw(S)
for i in range(len(rows)):
    x, y = (i % N) * (2 * W + 10), (i // N) * (H + 22)
    d.text((x + 4, y + 5), f"{i + 1}   {rows[i][0] / 30:.1f}-{(rows[i][1] + 1) / 30:.1f} s", fill="black")
    S.paste(ims[2 * i], (x, y + 20)); S.paste(ims[2 * i + 1], (x + W + 2, y + 20))
S.save(sys.argv[2], quality=88)
