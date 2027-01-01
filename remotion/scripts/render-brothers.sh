#!/bin/bash
# full render in 4 parallel parts (each Chrome has its own software GPU), then joined with the sound.
# usage: render-brothers.sh <mix.wav> <out.mp4> ; BROWSER=path to a headless shell ; TMPDIR on a roomy disk
set -e; cd "$(dirname "$0")/.."; D=out/brothers_parts; mkdir -p $D; rm -f $D/*; N=900; P=${PARTS:-4}
npx remotion bundle src/index.ts --out-dir $D/bundle > $D/bundle.log 2>&1
for i in $(seq 0 $((P-1))); do a=$((N*i/P)); b=$((N*(i+1)/P-1))
  npx remotion render $D/bundle BrothersShort $D/p$i.mp4 --frames=$a-$b --props='{"post":{"dpr":1}}' --crf=15 --muted --gl=${GL:-swangle} --concurrency=1 --timeout=300000 ${BROWSER:+--browser-executable=$BROWSER} > $D/p$i.log 2>&1 & done; wait
for i in $(seq 0 $((P-1))); do echo "file 'p$i.mp4'"; done > $D/list.txt
ffmpeg -v error -y -f concat -safe 0 -i $D/list.txt -i "$1" -map 0:v:0 -map 1:a:0 -c:v copy -af "volume=-3dB" -c:a aac -b:a 256k -shortest -movflags +faststart "$2"; echo DONE
