#!/bin/sh
# CPU-only test render (no GPU). usage: scripts/render-test.sh <frames, e.g. 0-89> <out.mp4> [dpr=0.5] [concurrency=4]
# dpr 0.5 = 540x960 WebGL buffer: same look, a quarter of the pixels. Output is 540x960.
# REMOTION_BROWSER = optional path to Chrome / headless shell. REMOTION_GL = angle on a PC with a GPU.
cd "$(dirname "$0")/.." || exit 1
D=${3:-0.5}
exec npx remotion render src/index.ts BridgeShort "$2" --frames="$1" --codec h264 --crf 18 --scale="$D" \
  --props="{\"post\":{\"dpr\":$D}}" --gl="${REMOTION_GL:-swangle}" --concurrency="${4:-4}" --timeout=300000 \
  ${REMOTION_BROWSER:+--browser-executable="$REMOTION_BROWSER"}
