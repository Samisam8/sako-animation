#!/usr/bin/env python3
"""Build review images from the rendered Sako video (60 fps, 720 frames).

  video-contact.png        16 frames across the whole video (4x4)
  video-poses.png          4 big stills, one per showcase preset (2x2)
  video-<preset>-strip.png 8 consecutive frames per preset (8x1)

Reads out/video.mp4 with OpenCV (no system ffmpeg needed) and writes PNGs to
the --out directory. Requires: numpy, opencv-python-headless.
Run:  python tools/previews.py --video out/video.mp4 --out preview
"""

import argparse
import os

import cv2
import numpy as np

CONTACT_FRAMES = [0, 48, 96, 144, 192, 240, 288, 336, 384, 432, 480, 528,
                  576, 624, 672, 719]
POSE_FRAMES = [
    ("idle", 60),
    ("walk", 198),
    ("talk_explain", 420),
    ("excited_jump", 588),
]
STRIPS = {
    "idle": list(range(40, 48)),
    "walk": list(range(150, 158)),
    "talk": list(range(330, 338)),
    "excited": list(range(580, 588)),
}


def read_frames(video, wanted):
    cap = cv2.VideoCapture(video)
    if not cap.isOpened():
        raise SystemExit(f"cannot open video: {video}")
    wanted_set = set(wanted)
    frames = {}
    i = 0
    while len(frames) < len(wanted_set):
        ok, frame = cap.read()
        if not ok:
            break
        if i in wanted_set:
            frames[i] = frame
        i += 1
    cap.release()
    return frames


def tile(frames, cols, w, h):
    rows = (len(frames) + cols - 1) // cols
    sheet = np.full((rows * h, cols * w, 3), 16, np.uint8)
    for i, frame in enumerate(frames):
        r, c = divmod(i, cols)
        small = cv2.resize(frame, (w, h), interpolation=cv2.INTER_AREA)
        sheet[r * h:(r + 1) * h, c * w:(c + 1) * w] = small
    return sheet


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--video", default=os.path.join("out", "video.mp4"))
    parser.add_argument("--out", default="preview")
    args = parser.parse_args()

    wanted = list(CONTACT_FRAMES)
    wanted.extend(f for _, f in POSE_FRAMES)
    for idx in STRIPS.values():
        wanted.extend(idx)
    frames = read_frames(args.video, wanted)
    if not frames:
        raise SystemExit(f"no frames read from {args.video}")

    os.makedirs(args.out, exist_ok=True)
    present = [f for f in CONTACT_FRAMES if f in frames]
    contact = tile([frames[f] for f in present], 4, 270, 480)
    cv2.imwrite(os.path.join(args.out, "video-contact.png"), contact)
    print(f"video-contact.png: {len(present)} frames, {contact.shape[1]}x{contact.shape[0]}")

    poses = [frames[f] for _, f in POSE_FRAMES if f in frames]
    if poses:
        pose_sheet = tile(poses, 2, 540, 960)
        cv2.imwrite(os.path.join(args.out, "video-poses.png"), pose_sheet)
        print(f"video-poses.png: {len(poses)} frames, {pose_sheet.shape[1]}x{pose_sheet.shape[0]}")

    for action, idx in STRIPS.items():
        got = [frames[f] for f in idx if f in frames]
        if not got:
            print(f"skip {action}: no frames")
            continue
        strip = tile(got, len(got), 200, 356)
        cv2.imwrite(os.path.join(args.out, f"video-{action}-strip.png"), strip)
        print(f"video-{action}-strip.png: {len(got)} frames")


if __name__ == "__main__":
    main()
