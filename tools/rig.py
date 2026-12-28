#!/usr/bin/env python3
"""Cut Sako's original art into separate rig parts for the Remotion puppet.

Source: sheets/idle.jpg, pose 8 (bottom-right cell, front facing, full body).
The white sheet background is removed, the pose is upscaled x3 with Lanczos
and every part is cut out with a soft, slightly overlapping mask:

  head, jaw, eye_l, eye_r, wing_l, wing_r, tail, leg_l, leg_r,
  torso, arm_l, arm_r

All parts share one canvas (864 x 1296 = 288 x 432 cell x 3), so they line
up exactly when stacked. Output: public/rig/<part>.png (transparent PNG).
Contact sheets for visual review go to --preview DIR (optional).

Requires: numpy, opencv-python-headless.
Run from anywhere:  python tools/rig.py [--preview preview]
"""

import argparse
import os

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHEET = os.path.join(ROOT, "sheets", "idle.jpg")
OUT_DIR = os.path.join(ROOT, "public", "rig")

# Pose 8 (bottom-right) cell inside the 1152 x 864 sheet.
CELL_X, CELL_Y, CELL_W, CELL_H = 864, 432, 288, 432
SCALE = 3

# ---------------------------------------------------------------------------
# Part polygons, in cell coordinates (288 x 432, origin top-left of the cell).
# Outlines overlap a few pixels at every joint so there is no visible seam.
# ---------------------------------------------------------------------------

HEAD = [
    (70.8, 59.2), (86, 62), (104, 68), (119, 70.8), (131, 80), (141.7, 70),
    (152, 74), (160, 55), (174, 68), (186.7, 94), (191, 96), (196.7, 88.3),
    (200, 100), (205.8, 112.5), (207, 132), (210, 145), (208, 158),
    (202, 166), (203, 173), (196, 183), (186.7, 190), (176, 194), (160, 193),
    (147, 184), (138, 178), (128, 184), (112, 186), (102, 180), (109, 168),
    (94, 164), (82, 154), (90, 148), (82, 142), (72, 128), (69, 117),
    (79, 113), (76, 96), (73, 76),
]

JAW = [
    (144, 164), (158, 169), (174, 172), (192, 170), (202, 164), (206, 168),
    (204, 176), (197, 184), (187, 191), (175, 195), (159, 193), (146, 186),
    (141, 176), (140, 168),
]


def ellipse_poly(cx, cy, rx, ry, rot_deg, n=24):
    rot = np.deg2rad(rot_deg)
    pts = []
    for i in range(n):
        a = 2.0 * np.pi * i / n
        x, y = rx * np.cos(a), ry * np.sin(a)
        pts.append(
            (
                cx + x * np.cos(rot) - y * np.sin(rot),
                cy + x * np.sin(rot) + y * np.cos(rot),
            )
        )
    return pts


EYE_L = ellipse_poly(148.0, 141.0, 18.0, 14.5, -12.0)
EYE_R = ellipse_poly(193.5, 139.0, 9.0, 13.5, -8.0)

WING_L = [
    (54, 190), (68, 197), (86, 200), (100, 204), (110, 216), (112, 238),
    (94, 234), (86, 250), (78, 246), (70, 248), (58, 270), (45, 252),
    (20, 268), (6, 276), (2, 262), (3, 238), (8, 220), (26, 207), (44, 196),
]

WING_R = [
    (232, 191), (222, 199), (214, 203), (209, 214), (208, 236), (214, 252),
    (222, 244), (234, 250), (240, 262), (250, 250), (260, 273), (259, 262),
    (261, 240), (253, 212), (240, 200),
]

TAIL = [
    (134, 293), (118, 303), (100, 308), (76, 317), (56, 318), (48, 300),
    (38, 290), (22, 284), (3, 286), (2, 300), (8, 320), (14, 338), (38, 342),
    (66, 340), (92, 336), (114, 326), (136, 313), (146, 302),
]

LEG_L = [
    (108, 268), (150, 272), (152, 300), (140, 322), (136, 342), (136, 360),
    (135, 386), (124, 390), (100, 388), (88, 376), (92, 360), (108, 352),
    (108, 332), (112, 312), (106, 292),
]

LEG_R = [
    (172, 270), (198, 276), (200, 300), (196, 320), (198, 340), (202, 356),
    (220, 364), (222, 378), (200, 381), (170, 375), (160, 362), (168, 348),
    (174, 330), (172, 306),
]

TORSO = [
    (132, 185), (158, 180), (172, 185), (192, 196), (206, 204), (204, 222),
    (194, 238), (190, 256), (196, 272), (196, 288), (178, 298), (150, 300),
    (128, 290), (124, 272), (128, 254), (118, 240), (108, 224), (112, 208),
    (122, 196),
]

ARM_L = [
    (98, 225), (106, 236), (105, 254), (103, 272), (114, 278), (117, 298),
    (106, 307), (88, 305), (84, 288), (86, 276), (78, 258), (80, 242),
    (88, 231),
]

ARM_R = [
    (204, 216), (212, 222), (214, 248), (212, 266), (220, 272), (222, 290),
    (214, 304), (197, 302), (193, 288), (190, 272), (188, 255), (190, 234),
    (196, 222),
]

PARTS = [
    ("wing_l", WING_L),
    ("wing_r", WING_R),
    ("tail", TAIL),
    ("leg_l", LEG_L),
    ("leg_r", LEG_R),
    ("torso", TORSO),
    ("arm_l", ARM_L),
    ("arm_r", ARM_R),
    ("head", HEAD),
    ("eye_l", EYE_L),
    ("eye_r", EYE_R),
    ("jaw", JAW),
]

W, H = CELL_W * SCALE, CELL_H * SCALE


def cut_character():
    """Return premultiplied float RGBA (0..1) of pose 8, upscaled, white removed."""
    img = cv2.imread(SHEET, cv2.IMREAD_COLOR)
    if img is None:
        raise SystemExit(f"missing sheet: {SHEET}")
    crop = img[CELL_Y:CELL_Y + CELL_H, CELL_X:CELL_X + CELL_W]
    rgb = cv2.cvtColor(crop, cv2.COLOR_BGR2RGB).astype(np.int32)

    mn = rgb.min(axis=2)
    mx = rgb.max(axis=2)
    white = ((mn >= 240) & ((mx - mn) <= 18)).astype(np.uint8)

    num, labels, stats, _ = cv2.connectedComponentsWithStats(white, connectivity=4)
    bg = np.zeros((CELL_H, CELL_W), np.uint8)
    for i in range(1, num):
        x, y, w, h, area = stats[i]
        comp = labels == i
        touches = x == 0 or y == 0 or x + w >= CELL_W or y + h >= CELL_H
        if touches:
            bg[comp] = 1
        elif area >= 200:
            # Big pure-white interior region = background hole (for example
            # the gap between an arm and the torso).
            rr = rgb[comp]
            pure = np.mean(
                (rr.min(axis=1) >= 250) & ((rr.max(axis=1) - rr.min(axis=1)) <= 4)
            )
            if pure >= 0.55:
                bg[comp] = 1

    alpha = (1.0 - bg).astype(np.float32)
    ring = cv2.dilate(bg, np.ones((3, 3), np.uint8)) > 0
    edge = ring & (bg == 0)
    luma = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    a_edge = np.clip((255.0 - luma) / 235.0, 0.0, 1.0)
    alpha = np.where(edge, a_edge, alpha).astype(np.float32)

    color = rgb.astype(np.float32)
    a_safe = np.maximum(alpha, 1e-3)[..., None]
    decon = (color - 255.0 * (1.0 - alpha[..., None])) / a_safe
    color = np.where(edge[..., None], np.clip(decon, 0.0, 255.0), color)

    # Premultiply, upscale with Lanczos, keep premultiplied floats (0..1).
    prem = np.dstack([color * alpha[..., None], alpha[..., None] * 255.0])
    prem = prem.astype(np.float32) / 255.0
    prem[..., :3] *= prem[..., 3:4]
    up = cv2.resize(prem, (W, H), interpolation=cv2.INTER_LANCZOS4)
    up[..., :3] = np.clip(up[..., :3], 0.0, 1.0)
    up[..., 3] = np.clip(up[..., 3], 0.0, 1.0)
    # Lanczos can ring outside the alpha mask; clamp colour to alpha.
    up[..., :3] = np.minimum(up[..., :3], up[..., 3:4])
    return up


def poly_mask(points, blur=2.2, grow=0, shrink=0):
    pts = (np.array(points, np.float32) * SCALE).round().astype(np.int32)
    m = np.zeros((H, W), np.float32)
    cv2.fillPoly(m, [pts], 1.0)
    if grow > 0:
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * grow + 1, 2 * grow + 1))
        m = cv2.dilate(m, k)
    if shrink > 0:
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * shrink + 1, 2 * shrink + 1))
        m = cv2.erode(m, k)
    if blur > 0:
        m = cv2.GaussianBlur(m, (0, 0), blur)
    return m


def build_part_masks():
    """Masks for every part. Overlap rules:
    - jaw and eyes sit ON TOP of the head, so their masks grow a few pixels
      while the matching holes in the head shrink a little;
    - wings, tail and legs sit BEHIND the torso/arms, so the torso covers
      their roots.
    """
    masks = {}
    masks["head"] = poly_mask(HEAD, blur=2.2)
    hole_jaw = poly_mask(JAW, blur=2.2, shrink=4)
    hole_eye_l = poly_mask(EYE_L, blur=2.0, shrink=3)
    hole_eye_r = poly_mask(EYE_R, blur=2.0, shrink=3)
    masks["head"] *= (1.0 - hole_jaw) * (1.0 - hole_eye_l) * (1.0 - hole_eye_r)

    masks["jaw"] = poly_mask(JAW, blur=2.0, grow=5)
    masks["eye_l"] = poly_mask(EYE_L, blur=1.8, grow=3)
    masks["eye_r"] = poly_mask(EYE_R, blur=1.8, grow=3)

    for name, poly in PARTS:
        if name not in masks:
            masks[name] = poly_mask(poly, blur=2.4)
    return masks


def save_png(path, prem_rgba):
    """Save premultiplied float RGBA (0..1) as a straight-alpha PNG."""
    alpha = prem_rgba[..., 3]
    safe = np.maximum(alpha[..., None], 1e-4)
    straight = np.where(alpha[..., None] > 1e-4, prem_rgba[..., :3] / safe, 0.0)
    out = np.empty(prem_rgba.shape[:2] + (4,), np.uint8)
    out[..., 0] = np.clip(straight[..., 2] * 255.0 + 0.5, 0, 255)  # B
    out[..., 1] = np.clip(straight[..., 1] * 255.0 + 0.5, 0, 255)  # G
    out[..., 2] = np.clip(straight[..., 0] * 255.0 + 0.5, 0, 255)  # R
    out[..., 3] = np.clip(alpha * 255.0 + 0.5, 0, 255)
    cv2.imwrite(path, out, [cv2.IMWRITE_PNG_COMPRESSION, 9])


def over(dst, src):
    """Composite premultiplied src over premultiplied dst (in place)."""
    dst[..., :3] = src[..., :3] + dst[..., :3] * (1.0 - src[..., 3:4])
    dst[..., 3] = src[..., 3] + dst[..., 3] * (1.0 - src[..., 3])
    return dst


def bg_plate(w, h, rgb=(11, 26, 43)):
    plate = np.empty((h, w, 4), np.float32)
    plate[..., :3] = np.array(rgb, np.float32) / 255.0  # R, G, B
    plate[..., 3] = 1.0
    return plate


def to_bgr(img):
    """Float RGB (0..1) -> contiguous uint8 BGR for cv2.imwrite."""
    u8 = (np.clip(img[..., :3], 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)
    return np.ascontiguousarray(u8[..., ::-1])


def parts_preview(part_prem, out_path):
    cols, rows = 4, 3
    cw, ch = 200, 300
    pad = 10
    sheet = np.ascontiguousarray(
        bg_plate(cols * (cw + pad) + pad, rows * (ch + pad) + pad)[..., :3]
    )
    names = [name for name, _ in PARTS]
    for i, name in enumerate(names):
        small = cv2.resize(part_prem[name], (cw, ch), interpolation=cv2.INTER_AREA)
        r, c = divmod(i, cols)
        y = pad + r * (ch + pad)
        x = pad + c * (cw + pad)
        cell = small[..., :3] + sheet[y:y + ch, x:x + cw] * (1.0 - small[..., 3:4])
        sheet[y:y + ch, x:x + cw] = cell
    out = to_bgr(sheet)
    for i, name in enumerate(names):
        r, c = divmod(i, cols)
        y = pad + r * (ch + pad)
        x = pad + c * (cw + pad)
        cv2.putText(out, name, (x + 8, y + 24), cv2.FONT_HERSHEY_SIMPLEX,
                    0.7, (230, 242, 255), 2, cv2.LINE_AA)
    cv2.imwrite(out_path, out)


def assembled(part_prem, scale=1.0):
    canvas = bg_plate(W, H)
    for name, _ in PARTS:
        over(canvas, part_prem[name])
    if scale != 1.0:
        canvas = cv2.resize(canvas, (int(W * scale), int(H * scale)),
                            interpolation=cv2.INTER_AREA)
    return canvas


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", default=None,
                        help="directory for review PNGs (optional)")
    args = parser.parse_args()

    os.makedirs(OUT_DIR, exist_ok=True)
    base = cut_character()
    masks = build_part_masks()

    part_prem = {}
    for name, _ in PARTS:
        prem = base.copy()
        m = masks[name][..., None]
        prem[..., :3] *= m
        prem[..., 3:4] *= m
        part_prem[name] = prem
        save_png(os.path.join(OUT_DIR, name + ".png"), prem)
        cov = float((masks[name] > 0.5).mean()) * 100.0
        print(f"part {name:<7} {W}x{H} coverage {cov:.1f}%")

    # Also write one fully assembled reference image (straight from the cut).
    save_png(os.path.join(OUT_DIR, "assembled.png"), assembled(part_prem))

    if args.preview:
        os.makedirs(args.preview, exist_ok=True)
        parts_preview(part_prem, os.path.join(args.preview, "rig-parts.png"))
        full = assembled(part_prem, scale=0.5)
        cv2.imwrite(os.path.join(args.preview, "rig-assembled.png"), to_bgr(full))
        print("previews written to", args.preview)


if __name__ == "__main__":
    main()
