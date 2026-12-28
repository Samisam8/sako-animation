#!/usr/bin/env python3
"""Generate dense in-between frames for Sako actions (about 20 poses/second).

Every action has 29 smooth frames (public/smooth/<action>/00.png .. 28.png,
where 28 is the last original pose). For each action this script spreads
COUNT poses evenly from frame 00 to frame 28. A pose that lands between two
smooth frames is not cross-faded: it is morphed with dense optical flow
(forward + backward warp with occlusion weights) on premultiplied RGBA, so
the transparent edges stay clean and there is no double-image ghosting.

Output: public/dense/<action>/00.png .. (COUNT-1).png

Requires: numpy, opencv-python-headless.
Run from the repo root:  python tools/interpolate.py [--preview preview]

The GitHub Actions workflow runs this script before the Remotion render.
"""

import argparse
import os
import shutil
import sys

import cv2
import numpy as np

# action, number of poses over the line, line length in frames (30 fps)
PLAN = [
    ("fly", 86, 129),
    ("talk", 70, 105),
    ("code", 88, 132),
    ("excited", 56, 84),
]

SMOOTH_LAST = 28
SRC = os.path.join("public", "smooth")
OUT = os.path.join("public", "dense")


def load_rgba(path):
    """Load a PNG as premultiplied float RGBA (0..1)."""
    img = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if img is None:
        sys.exit(f"missing frame: {path}")
    if img.ndim == 2:
        img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGRA)
    elif img.shape[2] == 3:
        img = cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)
    img = img.astype(np.float32) / 255.0
    # Premultiply colour by alpha so hidden pixels carry no colour and cannot
    # leak into the motion estimate or into the warp result.
    img[..., :3] *= img[..., 3:4]
    return img


def save_rgba(path, prem):
    """Save premultiplied float RGBA as a straight-alpha PNG."""
    alpha = prem[..., 3]
    safe = np.maximum(alpha[..., None], 1e-4)
    straight = np.where(alpha[..., None] > 1e-4, prem[..., :3] / safe, 0.0)
    out = np.empty_like(prem)
    out[..., :3] = np.clip(straight, 0.0, 1.0)
    out[..., 3] = np.clip(alpha, 0.0, 1.0)
    cv2.imwrite(path, (out * 255.0 + 0.5).astype(np.uint8))


def to_gray(prem):
    """Luma of the premultiplied frame composited over mid grey (0..255)."""
    b, g, r, a = (prem[..., i] for i in range(4))
    luma = 0.114 * b + 0.587 * g + 0.299 * r
    gray = luma + 0.5 * (1.0 - a)
    return np.clip(gray * 255.0, 0.0, 255.0).astype(np.uint8)


def optical_flow(g0, g1):
    return cv2.calcOpticalFlowFarneback(
        g0, g1, None,
        0.5,   # pyr_scale
        4,     # levels
        21,    # winsize
        5,     # iterations
        7,     # poly_n
        1.5,   # poly_sigma
        cv2.OPTFLOW_FARNEBACK_GAUSSIAN,
    )


def warp(img, flow, scale, sign, gx, gy):
    """Resample img at (x + sign * scale * flow(x))."""
    map_x = gx + sign * scale * flow[..., 0]
    map_y = gy + sign * scale * flow[..., 1]
    return cv2.remap(
        img, map_x, map_y, cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT, borderValue=0,
    )


def morph(a, b, t):
    """Return frame a morphed toward frame b at time t (0..1)."""
    if t <= 1e-4:
        return a
    if t >= 1.0 - 1e-4:
        return b

    h, w = a.shape[:2]
    gx, gy = np.meshgrid(
        np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32)
    )
    ga, gb = to_gray(a), to_gray(b)
    fab = optical_flow(ga, gb)  # a -> b
    fba = optical_flow(gb, ga)  # b -> a

    # Forward-backward consistency: pixels where both flows agree are not
    # occluded and get a high weight; occluded pixels get almost none.
    fb = cv2.remap(
        fba, gx + fab[..., 0], gy + fab[..., 1], cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REPLICATE,
    )
    err_ab = np.linalg.norm(fab + fb, axis=2)
    bf = cv2.remap(
        fab, gx + fba[..., 0], gy + fba[..., 1], cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REPLICATE,
    )
    err_ba = np.linalg.norm(fba + bf, axis=2)

    sigma = 1.5
    w_a = np.exp(-(err_ab ** 2) / (2.0 * sigma ** 2)) + 1e-3
    w_b = np.exp(-(err_ba ** 2) / (2.0 * sigma ** 2)) + 1e-3

    wa = warp(a, fab, t, -1.0, gx, gy)
    wb = warp(b, fba, 1.0 - t, 1.0, gx, gy)

    aa = wa[..., 3]
    ab = wb[..., 3]
    den = w_a * aa + w_b * ab
    safe = np.maximum(den, 1e-6)
    # Coverage: keep full opacity where either source has content.
    cov = 1.0 - (1.0 - aa) * (1.0 - ab)

    out = np.zeros_like(a)
    prem_rgb = (w_a[..., None] * wa[..., :3] + w_b[..., None] * wb[..., :3]) / safe[..., None]
    out[..., :3] = np.clip(prem_rgb * cov[..., None], 0.0, 1.0)
    out[..., 3] = np.clip(cov, 0.0, 1.0)
    return out


def generate(action, count):
    src_dir = os.path.join(SRC, action)
    out_dir = os.path.join(OUT, action)
    os.makedirs(out_dir, exist_ok=True)

    source = [
        load_rgba(os.path.join(src_dir, f"{i:02d}.png"))
        for i in range(SMOOTH_LAST + 1)
    ]

    new_count = 0
    for i in range(count):
        pos = (i * SMOOTH_LAST) / (count - 1) if count > 1 else SMOOTH_LAST
        a = min(SMOOTH_LAST, int(np.floor(pos + 1e-6)))
        frac = pos - a
        out_path = os.path.join(out_dir, f"{i:02d}.png")
        if frac <= 1e-4 or a >= SMOOTH_LAST:
            shutil.copyfile(os.path.join(src_dir, f"{a:02d}.png"), out_path)
        else:
            save_rgba(out_path, morph(source[a], source[a + 1], frac))
            new_count += 1

    print(f"{action}: {count} poses ({new_count} new in-between frames)")
    return count, new_count


def contact_sheet(action, count, out_path, columns=12, cell_w=110, zoom=False):
    """Tile all dense poses of an action into one PNG for visual review."""
    frames = [
        load_rgba(os.path.join(OUT, action, f"{i:02d}.png"))
        for i in range(count)
    ]
    if zoom:
        # 16 consecutive poses from the middle of the action, larger cells.
        start = max(0, count // 2 - 8)
        frames = frames[start:start + 16]
        columns = 4
        cell_w = 240

    cell_h = max(1, int(round(cell_w * frames[0].shape[0] / frames[0].shape[1])))
    rows = (len(frames) + columns - 1) // columns
    pad = 4
    bg = np.array([43, 26, 11], dtype=np.float32) / 255.0  # dark navy BGR
    sheet = np.empty(
        (rows * (cell_h + pad) + pad, columns * (cell_w + pad) + pad, 3),
        dtype=np.float32,
    )
    sheet[:] = bg

    for i, frame in enumerate(frames):
        r, c = divmod(i, columns)
        small = cv2.resize(frame, (cell_w, cell_h), interpolation=cv2.INTER_AREA)
        y = pad + r * (cell_h + pad)
        x = pad + c * (cell_w + pad)
        cell = (
            small[..., :3] + bg * (1.0 - small[..., 3:4])
        )
        sheet[y:y + cell_h, x:x + cell_w] = cell

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    cv2.imwrite(out_path, (np.clip(sheet, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", default=None,
                        help="directory for contact sheet PNGs (optional)")
    parser.add_argument("--only", default=None,
                        help="comma separated actions, for tests (optional)")
    args = parser.parse_args()

    only = set(args.only.split(",")) if args.only else None
    total_poses = 0
    total_new = 0
    for action, count, _line in PLAN:
        if only and action not in only:
            continue
        poses, new = generate(action, count)
        total_poses += poses
        total_new += new
        if args.preview:
            contact_sheet(action, count, os.path.join(args.preview, f"dense-{action}.png"))
            contact_sheet(action, count,
                          os.path.join(args.preview, f"dense-{action}-zoom.png"),
                          zoom=True)

    print(f"done: {total_poses} poses, {total_new} new in-between frames in {OUT}/")


if __name__ == "__main__":
    main()
