#!/bin/sh
# Side-by-side before/after sheets of the captures with the same name (same scene, same framing):
#   tools/compare.sh [antes] [despues] [crop]
# crop (optional, ffmpeg crop on the 1680×1400 captures), e.g. 560:560:560:520 for the figure in the game view.
# Writes docs/arte/capturas/comparativas/<name>.jpg: before on the left, after on the right, 840 px each.
dir=docs/arte/capturas
a=${1:-antes}; b=${2:-despues}; crop=$3
mkdir -p "$dir/comparativas"
for f in "$dir/$a"/*.png; do
  n=$(basename "$f" .png); g="$dir/$b/$n.png"
  [ -f "$g" ] || continue
  if [ -n "$crop" ]; then vf="crop=$crop,scale=840:-1"; out="$dir/comparativas/$n-detalle.jpg"; else vf="scale=840:-1"; out="$dir/comparativas/$n.jpg"; fi
  ffmpeg -loglevel error -y -i "$f" -i "$g" -filter_complex "[0]$vf[l];[1]$vf[r];[l][r]hstack=inputs=2" -q:v 3 "$out"
done
ls "$dir/comparativas" | wc -l
