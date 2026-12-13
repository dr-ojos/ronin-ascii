#!/usr/bin/env python3
"""Grey-scale separation of a figure from its surroundings, measured on the capture bench's PNGs.

    python3 tools/luma.py <shot.png> <silhouette.png> [x y w h]

The silhouette capture (same scene, actors drawn flat black) is the mask: pixels that turned black in it
belong to the figure. Reports the mean Rec.709 luma of the figure, of a ring of background around it, and
their difference (0..255) inside the optional crop. Needs ffmpeg.
"""
import subprocess
import sys


def gray(path, crop):
    vf = f"crop={crop[2]}:{crop[3]}:{crop[0]}:{crop[1]}," if crop else ""
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-vf", vf + "format=gray", "-f", "rawvideo", "-"],
                         check=True, capture_output=True).stdout
    probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                            "-of", "csv=p=0", path], check=True, capture_output=True, text=True).stdout.strip().split(",")
    w, h = (crop[2], crop[3]) if crop else (int(probe[0]), int(probe[1]))
    return raw, w, h


def main():
    shot, sil = sys.argv[1], sys.argv[2]
    crop = [int(v) for v in sys.argv[3:7]] if len(sys.argv) >= 7 else None
    a, w, h = gray(shot, crop)
    m, _, _ = gray(sil, crop)
    fig = [i for i in range(w * h) if m[i] < 28 and a[i] - m[i] > 12]
    figset = set(fig)
    # background ring: non-figure pixels within 24 px of the figure's bounding box
    xs = [i % w for i in fig]; ys = [i // w for i in fig]
    if not fig:
        print("no figure pixels"); return
    x0, x1, y0, y1 = max(0, min(xs) - 24), min(w - 1, max(xs) + 24), max(0, min(ys) - 24), min(h - 1, max(ys) + 24)
    ring = [y * w + x for y in range(y0, y1 + 1) for x in range(x0, x1 + 1) if (y * w + x) not in figset]
    lf = sum(a[i] for i in fig) / len(fig)
    lb = sum(a[i] for i in ring) / len(ring)
    print(f"figure {lf:6.1f}  background {lb:6.1f}  difference {abs(lf - lb):6.1f}  (figure px {len(fig)}, height {max(ys) - min(ys) + 1} px)")


main()
