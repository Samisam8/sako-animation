#!/usr/bin/env python3
"""Add in-between frames to Sako's 8-frame actions.

For every action, each pair of consecutive frames (looping 08 -> 01) gets
3 cross-faded in-between frames, so 8 frames become 32 smooth frames:

    frames/<action>/01.png .. 08.png  ->  smooth/<action>/00.png .. 31.png

Order: original frame, then 25%, 50% and 75% blends toward the next frame.
All frames of one action share the same canvas, so the character stays
locked in place.

Requires ImageMagick (convert or magick). Pure standard-library Python.
"""
import os
import shutil
import subprocess
import sys

ACTIONS = [
    "talk", "excited", "walk", "think", "explain", "shock", "idle", "run",
    "sad", "fly", "code", "attack", "laugh", "rage", "sneak", "fall",
    "detective", "shield", "sleepy", "dance", "teleport",
]
SRC = "frames"
OUT = "smooth"
STEPS = (25, 50, 75)  # percent toward the next frame


def im():
    for name in ("magick", "convert"):
        exe = shutil.which(name)
        if exe:
            return exe
    sys.exit("ImageMagick is required (convert or magick).")


def blend(exe, a, b, pct, out):
    # result = pct% of b + (100-pct)% of a
    subprocess.run(
        [exe, a, b, "-compose", "blend",
         "-define", f"compose:args={pct},{100 - pct}",
         "-composite", out],
        check=True,
    )


def main():
    exe = im()
    total = 0
    for action in ACTIONS:
        src_dir = os.path.join(SRC, action)
        out_dir = os.path.join(OUT, action)
        os.makedirs(out_dir, exist_ok=True)
        src = [os.path.join(src_dir, f"{i:02d}.png") for i in range(1, 9)]
        missing = [p for p in src if not os.path.isfile(p)]
        if missing:
            sys.exit(f"{action}: missing {missing}")
        n = 0
        for i in range(8):
            a = src[i]
            b = src[(i + 1) % 8]
            shutil.copyfile(a, os.path.join(out_dir, f"{n:02d}.png"))
            n += 1
            for pct in STEPS:
                blend(exe, a, b, pct, os.path.join(out_dir, f"{n:02d}.png"))
                n += 1
        total += n
        print(f"{action}: {n} frames")
    print(f"done: {total} frames in {OUT}/")


if __name__ == "__main__":
    main()
