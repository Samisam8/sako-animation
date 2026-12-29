#!/usr/bin/env python3
"""Slice the 4 modular Sako rig sheets into transparent parts for the 60 fps rig.

Sources (sheets/rig/):
  body.jpg   head_blank, torso, wings, tail, full arms and legs (split at joints)
  limbs.jpg  4 detached hands (relaxed/claw, fist/grip, point/shush, thumbs up)
  hands.jpg  8 hand gestures
  face.jpg   5 eye pairs + 6 mouths

Output: public/sako-rig/
  core/   head_blank torso wing_left wing_right tail
  limbs/  upper_arm_left forearm_left upper_arm_right forearm_right
          thigh_left shin_left thigh_right shin_right foot_left foot_right
  eyes/   normal happy shocked angry smug
  mouths/ smile talk_mid talk_open o_mouth grin sad
  hands/  relaxed fist point thumbs_up wave peace ok present grip shush rock chop

Every part is cut with a soft anti-aliased alpha edge (white background removed
by flood fill from the border, colour decontaminated on the edge ring) and saved
at UP x size with Lanczos. The script also writes the metadata that the Remotion
rig uses (src/animations/rigMeta.ts) and, with --preview DIR, review PNGs.

Requires: numpy, opencv-python-headless.
Run:  python tools/slice_rig.py --preview preview
"""

import argparse
import json
import os

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHEET_DIR = os.path.join(ROOT, "sheets", "rig")
OUT_DIR = os.path.join(ROOT, "public", "sako-rig")
META_TS = os.path.join(ROOT, "src", "animations", "rigMeta.ts")

UP = 3  # upscale factor for the saved PNGs

# ---------------------------------------------------------------------------
# Geometry, all in body.jpg pixels (864 x 1152 sheet).
# ---------------------------------------------------------------------------

TORSO_PIVOT = (300, 518)  # hips / centre of gravity
HEAD_PIVOT = (112, 484)   # bottom neck joint of the blank head

J = {
    "shoulder_l": (162, 654), "elbow_l": (112, 748), "wrist_l": (86, 824),
    "shoulder_r": (206, 663), "elbow_r": (258, 750), "wrist_r": (272, 826),
    "hip_l": (425, 642), "knee_l": (390, 757), "ankle_l": (405, 862),
    "hip_r": (512, 640), "knee_r": (542, 758), "ankle_r": (530, 862),
    "wing_l": (601, 398), "wing_r": (637, 398), "tail": (623, 648),
}

# Cut lines (point E on the ball joint, second point A on the cut line).
# Pixels on the same side of line E->A as K go to the child segment.
CUTS = {
    "arm_l": {"E": J["elbow_l"], "A": (128, 698), "K": J["wrist_l"], "ball": 14},
    "arm_r": {"E": J["elbow_r"], "A": (242, 700), "K": J["wrist_r"], "ball": 14},
    "leg_l": {"E": J["knee_l"], "A": (370, 738), "K": J["ankle_l"], "ball": 16},
    "leg_r": {"E": J["knee_r"], "A": (562, 739), "K": J["ankle_r"], "ball": 16},
}

ROOT_XY = (250, 440)
CANVAS = (500, 750)

LAYOUT = {
    "root": list(ROOT_XY),
    "canvas": list(CANVAS),
    "attach": {
        "head": [5, -228],
        "wing_l": [-40, -162],
        "wing_r": [44, -162],
        "tail": [26, 26],
        "arm_l": [J["shoulder_l"][0] - TORSO_PIVOT[0], J["shoulder_l"][1] - TORSO_PIVOT[1]],
        "arm_r": [J["shoulder_r"][0] - TORSO_PIVOT[0], J["shoulder_r"][1] - TORSO_PIVOT[1]],
        "leg_l": [-43, -1],
        "leg_r": [43, -1],
    },
    "elbow_l": [J["elbow_l"][0] - J["shoulder_l"][0], J["elbow_l"][1] - J["shoulder_l"][1]],
    "wrist_l": [J["wrist_l"][0] - J["elbow_l"][0], J["wrist_l"][1] - J["elbow_l"][1]],
    "elbow_r": [J["elbow_r"][0] - J["shoulder_r"][0], J["elbow_r"][1] - J["shoulder_r"][1]],
    "wrist_r": [J["wrist_r"][0] - J["elbow_r"][0], J["wrist_r"][1] - J["elbow_r"][1]],
    "knee_l": [J["knee_l"][0] - J["hip_l"][0], J["knee_l"][1] - J["hip_l"][1]],
    "ankle_l": [J["ankle_l"][0] - J["knee_l"][0], J["ankle_l"][1] - J["knee_l"][1]],
    "knee_r": [J["knee_r"][0] - J["hip_r"][0], J["knee_r"][1] - J["hip_r"][1]],
    "ankle_r": [J["ankle_r"][0] - J["knee_r"][0], J["ankle_r"][1] - J["knee_r"][1]],
    "eye_center": [-17, -47],
    "mouth_center": [-24, -21],
    "eye_scale": 0.58,
    "mouth_scale": 0.5,
    "hand_len": 74,
}

# ---------------------------------------------------------------------------
# Part definitions
# ---------------------------------------------------------------------------

BODY_PARTS = {
    "head_blank": ((34, 274, 204, 493), HEAD_PIVOT),
    "torso": ((225, 260, 392, 552), TORSO_PIVOT),
    "wing_left": ((391, 253, 613, 555), J["wing_l"]),
    "wing_right": ((619, 253, 841, 555), J["wing_r"]),
    "tail": ((594, 605, 829, 916), J["tail"]),
}

ARM_RECTS = {"arm_l": (47, 597, 176, 920), "arm_r": (190, 597, 316, 922)}
LEG_RECTS = {"leg_l": (331, 609, 453, 931), "leg_r": (480, 608, 589, 938)}

HANDS = {
    "relaxed": ("limbs", (74, 461, 171, 611)),
    "fist": ("hands", (48, 667, 203, 829)),
    "point": ("hands", (260, 607, 388, 869)),
    "thumbs_up": ("limbs", (663, 450, 778, 592)),
    "wave": ("hands", (39, 288, 217, 541)),
    "peace": ("hands", (260, 285, 383, 542)),
    "ok": ("hands", (431, 290, 591, 539)),
    "present": ("hands", (643, 631, 826, 859)),
    "grip": ("limbs", (260, 464, 354, 578)),
    "shush": ("limbs", (419, 495, 594, 579)),
    "rock": ("hands", (451, 616, 588, 866)),
    "chop": ("hands", (609, 348, 829, 514)),
}

EYES = {
    "normal": (28, 458, 170, 531),
    "happy": (193, 455, 338, 524),
    "shocked": (364, 437, 499, 540),
    "angry": (522, 470, 672, 533),
    "smug": (693, 449, 834, 531),
}

MOUTHS = {
    "smile": (50, 652, 149, 701),
    "talk_mid": (190, 653, 272, 706),
    "talk_open": (317, 639, 417, 719),
    "o_mouth": (468, 642, 521, 718),
    "grin": (567, 644, 684, 714),
    "sad": (717, 659, 819, 696),
}

_sheets = {}


def load_sheet(name):
    if name not in _sheets:
        path = os.path.join(SHEET_DIR, name + ".jpg")
        img = cv2.imread(path, cv2.IMREAD_COLOR)
        if img is None:
            raise SystemExit(f"missing sheet: {path}")
        _sheets[name] = cv2.cvtColor(img, cv2.COLOR_BGR2RGB).astype(np.int32)
    return _sheets[name]


def extract(sheet, rect, keep=None, interior=False):
    """Cut rect from sheet. Returns (premultiplied float RGBA crop, (ox, oy))."""
    x0, y0, x1, y1 = rect
    full = load_sheet(sheet)
    rgb = full[y0:y1, x0:x1].astype(np.float32)
    h, w = rgb.shape[:2]

    mn = rgb.min(axis=2)
    mx = rgb.max(axis=2)
    white = ((mn >= 242) & ((mx - mn) <= 16)).astype(np.uint8)
    num, labels, stats, _ = cv2.connectedComponentsWithStats(white, connectivity=4)
    bg = np.zeros((h, w), bool)
    for i in range(1, num):
        x, y, ww, hh, area = stats[i]
        comp = labels == i
        if x == 0 or y == 0 or x + ww >= w or y + hh >= h:
            bg |= comp
        elif interior and 20 <= area <= 5000:
            rr = rgb[comp]
            pure = np.mean(
                (rr.min(axis=1) >= 249) & ((rr.max(axis=1) - rr.min(axis=1)) <= 6)
            )
            if pure >= 0.9:
                bg |= comp

    alpha = (~bg).astype(np.float32)
    ring = cv2.dilate(bg.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    edge = ring & (~bg)
    luma = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    a_edge = np.clip((255.0 - luma) / 235.0, 0.0, 1.0)
    alpha = np.where(edge, a_edge, alpha).astype(np.float32)

    color = rgb.astype(np.float32)
    a_safe = np.maximum(alpha, 1e-3)[..., None]
    decon = (color - 255.0 * (1.0 - alpha[..., None])) / a_safe
    color = np.where(edge[..., None], np.clip(decon, 0.0, 255.0), color)

    prem = np.dstack([color * alpha[..., None], alpha[..., None] * 255.0])
    prem = prem.astype(np.float32) / 255.0
    prem[..., :3] *= prem[..., 3:4]

    if keep is not None:
        ys, xs = np.mgrid[y0:y1, x0:x1]
        km = keep(xs.astype(np.float32), ys.astype(np.float32)).astype(np.float32)
        prem[..., :3] *= km[..., None]
        prem[..., 3] *= km

    a = prem[..., 3]
    ys_, xs_ = np.where(a > 0.02)
    if len(xs_) == 0:
        raise SystemExit(f"empty part: {sheet} {rect}")
    bx0, bx1 = int(xs_.min()), int(xs_.max()) + 1
    by0, by1 = int(ys_.min()), int(ys_.max()) + 1
    bx0, by0 = max(0, bx0 - 1), max(0, by0 - 1)
    bx1, by1 = min(w, bx1 + 1), min(h, by1 + 1)
    return prem[by0:by1, bx0:bx1].copy(), (x0 + bx0, y0 + by0)


def upscale(prem):
    h, w = prem.shape[:2]
    up = cv2.resize(prem, (w * UP, h * UP), interpolation=cv2.INTER_LANCZOS4)
    up[..., :3] = np.clip(up[..., :3], 0.0, 1.0)
    up[..., 3] = np.clip(up[..., 3], 0.0, 1.0)
    up[..., :3] = np.minimum(up[..., :3], up[..., 3:4])
    return up


def save_png(path, prem):
    """Save premultiplied float RGBA (0..1) as a straight-alpha PNG."""
    alpha = prem[..., 3]
    safe = np.maximum(alpha[..., None], 1e-4)
    straight = np.where(alpha[..., None] > 1e-4, prem[..., :3] / safe, 0.0)
    out = np.empty(prem.shape[:2] + (4,), np.uint8)
    out[..., 0] = np.clip(straight[..., 2] * 255.0 + 0.5, 0, 255)  # B
    out[..., 1] = np.clip(straight[..., 1] * 255.0 + 0.5, 0, 255)  # G
    out[..., 2] = np.clip(straight[..., 0] * 255.0 + 0.5, 0, 255)  # R
    out[..., 3] = np.clip(alpha * 255.0 + 0.5, 0, 255)
    cv2.imwrite(path, out, [cv2.IMWRITE_PNG_COMPRESSION, 9])


def line_side(E, A, K):
    """Boolean function: True when a point is on the same side of line E->A as K."""
    ex, ey = E
    ax, ay = A
    dx, dy = ax - ex, ay - ey
    s = dx * (K[1] - ey) - dy * (K[0] - ex)
    sign = 1.0 if s >= 0 else -1.0

    def fn(X, Y):
        c = dx * (Y - ey) - dy * (X - ex)
        return (c * sign) >= 0

    return fn


def circle(E, r):
    ex, ey = E

    def fn(X, Y):
        return ((X - ex) ** 2 + (Y - ey) ** 2) <= r * r

    return fn


def wrist_pivot(prem):
    """Wrist anchor of a hand: centre of the bottom edge of the artwork."""
    a = prem[..., 3]
    rows = np.where(a.max(axis=1) > 0.3)[0]
    bottom = int(rows.max()) if len(rows) else prem.shape[0] - 1
    band = a[max(0, bottom - 10):bottom + 1]
    cols = np.where(band > 0.3)[1]
    cx = float(cols.mean()) if len(cols) else prem.shape[1] / 2.0
    return [round(cx, 1), float(bottom)]


def build_parts():
    """Returns {name: {'prem','pivot','w','h','src'}} and writes PNG files."""
    parts = {}

    def add(name, sheet, rect, sub, pivot_sheet=None, interior=False, keep=None,
            pivot_fn=None):
        prem, origin = extract(sheet, rect, keep=keep, interior=interior)
        h, w = prem.shape[:2]
        if pivot_fn is not None:
            pivot = pivot_fn(prem)
        else:
            pivot = [round(pivot_sheet[0] - origin[0], 1),
                     round(pivot_sheet[1] - origin[1], 1)]
        rel = f"{sub}/{name}.png"
        path = os.path.join(OUT_DIR, sub, name + ".png")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        save_png(path, upscale(prem))
        parts[name] = {"prem": prem, "pivot": pivot, "w": w, "h": h, "src": rel}
        cov = float((prem[..., 3] > 0.5).mean()) * 100.0
        print(f"part {name:<16} {w}x{h}  pivot {pivot}  fill {cov:.0f}%")

    # Core
    for name, (rect, pivot) in BODY_PARTS.items():
        add(name, "body", rect, "core", pivot_sheet=pivot)

    # Limbs split at ball joints (arms: shoulder/elbow/wrist, legs: hip/knee/ankle)
    for side in ("l", "r"):
        rect = ARM_RECTS[f"arm_{side}"]
        cut = CUTS[f"arm_{side}"]
        child = line_side(cut["E"], cut["A"], cut["K"])
        ball = circle(cut["E"], cut["ball"])
        wy = J[f"wrist_{side}"][1]
        add(f"upper_arm_{side}", "body", rect, "limbs",
            pivot_sheet=J[f"shoulder_{side}"],
            keep=lambda X, Y, c=child, b=ball: (~c(X, Y)) | b(X, Y))
        add(f"forearm_{side}", "body", rect, "limbs",
            pivot_sheet=J[f"elbow_{side}"],
            keep=lambda X, Y, c=child, w=wy: c(X, Y) & (Y < w))

        rect = LEG_RECTS[f"leg_{side}"]
        cut = CUTS[f"leg_{side}"]
        child = line_side(cut["E"], cut["A"], cut["K"])
        ball = circle(cut["E"], cut["ball"])
        ay = J[f"ankle_{side}"][1]
        add(f"thigh_{side}", "body", rect, "limbs",
            pivot_sheet=J[f"hip_{side}"],
            keep=lambda X, Y, c=child, b=ball: (~c(X, Y)) | b(X, Y))
        add(f"shin_{side}", "body", rect, "limbs",
            pivot_sheet=J[f"knee_{side}"],
            keep=lambda X, Y, c=child, a=ay: c(X, Y) & (Y < a))
        add(f"foot_{side}", "body", rect, "limbs",
            pivot_sheet=J[f"ankle_{side}"],
            keep=lambda X, Y, a=ay: Y >= a)

    # Hands
    for name, (sheet, rect) in HANDS.items():
        add(name, sheet, rect, "hands", interior=True, pivot_fn=wrist_pivot)

    # Eyes and mouths (pivot = centre)
    for name, rect in EYES.items():
        add(name, "face", rect, "eyes",
            pivot_fn=lambda p: [round(p.shape[1] / 2.0, 1), round(p.shape[0] / 2.0, 1)])
    for name, rect in MOUTHS.items():
        add(name, "face", rect, "mouths",
            pivot_fn=lambda p: [round(p.shape[1] / 2.0, 1), round(p.shape[0] / 2.0, 1)])

    return parts


def write_meta(parts):
    """Write src/animations/rigMeta.ts (single source of truth for SakoRig.tsx)."""
    order = [
        "head_blank", "torso", "wing_left", "wing_right", "tail",
        "upper_arm_left", "forearm_left", "upper_arm_right", "forearm_right",
        "thigh_left", "shin_left", "thigh_right", "shin_right",
        "foot_left", "foot_right",
    ]
    order += ["hand_" + n for n in HANDS]
    order += ["eye_" + n for n in EYES]
    order += ["mouth_" + n for n in MOUTHS]
    lines = [
        "// AUTO-GENERATED by tools/slice_rig.py. Do not edit by hand.",
        f"// Sizes and pivots are in source-sheet pixels; PNGs are saved at {UP}x.",
        f"export const UP = {UP};",
        "",
        "export const RIG = {",
    ]
    for name in order:
        d = parts[name]
        lines.append(
            f"  {name}: {{src: {json.dumps(d['src'])}, w: {d['w']}, h: {d['h']}, "
            f"pivot: [{d['pivot'][0]}, {d['pivot'][1]}]}},"
        )
    lines += [
        "} as const;",
        "",
        "export type RigKey = keyof typeof RIG;",
        "",
        "export const RIG_LAYOUT = " + json.dumps(LAYOUT, indent=2) + " as const;",
        "",
    ]
    os.makedirs(os.path.dirname(META_TS), exist_ok=True)
    with open(META_TS, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print("meta written:", META_TS)


# ---------------------------------------------------------------------------
# Review previews (rest pose)
# ---------------------------------------------------------------------------

def bg_plate(w, h, rgb=(11, 26, 43)):
    plate = np.empty((h, w, 4), np.float32)
    plate[..., :3] = np.array(rgb, np.float32) / 255.0
    plate[..., 3] = 1.0
    return plate


def to_bgr(img):
    u8 = (np.clip(img[..., :3], 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)
    return np.ascontiguousarray(u8[..., ::-1])


def over_at(canvas, piece, left, top):
    """Alpha-composite premultiplied piece over canvas at integer (left, top)."""
    ch, cw = canvas.shape[:2]
    ph, pw = piece.shape[:2]
    x0, y0 = max(0, left), max(0, top)
    x1, y1 = min(cw, left + pw), min(ch, top + ph)
    if x1 <= x0 or y1 <= y0:
        return
    src = piece[y0 - top:y1 - top, x0 - left:x1 - left]
    dst = canvas[y0:y1, x0:x1]
    dst[..., :3] = src[..., :3] + dst[..., :3] * (1.0 - src[..., 3:4])
    dst[..., 3] = src[..., 3] + dst[..., 3] * (1.0 - src[..., 3])


def place(canvas, parts, name, tx, ty, scale=1.0):
    p = parts[name]
    piece = p["prem"]
    if abs(scale - 1.0) > 1e-3:
        nh, nw = max(1, int(round(piece.shape[0] * scale))), max(1, int(round(piece.shape[1] * scale)))
        piece = cv2.resize(piece, (nw, nh), interpolation=cv2.INTER_AREA)
    left = int(round(tx - p["pivot"][0] * scale))
    top = int(round(ty - p["pivot"][1] * scale))
    over_at(canvas, piece, left, top)


def assembled_canvas(parts):
    cw, ch = CANVAS
    canvas = bg_plate(cw, ch)
    L = LAYOUT
    rx, ry = ROOT_XY
    A = L["attach"]

    def at(x, y):
        return rx + x, ry + y

    # Behind torso
    place(canvas, parts, "wing_left", *at(*A["wing_l"]))
    place(canvas, parts, "wing_right", *at(*A["wing_r"]))
    place(canvas, parts, "tail", *at(*A["tail"]))

    for side in ("l", "r"):
        hx, hy = at(*A[f"leg_{side}"])
        kx, ky = hx + L[f"knee_{side}"][0], hy + L[f"knee_{side}"][1]
        ax, ay = kx + L[f"ankle_{side}"][0], ky + L[f"ankle_{side}"][1]
        place(canvas, parts, f"thigh_{side}", hx, hy)
        place(canvas, parts, f"shin_{side}", kx, ky)
        place(canvas, parts, f"foot_{side}", ax, ay)

    place(canvas, parts, "torso", rx, ry)

    for side in ("l", "r"):
        sx, sy = at(*A[f"arm_{side}"])
        ex, ey = sx + L[f"elbow_{side}"][0], sy + L[f"elbow_{side}"][1]
        wx, wy = ex + L[f"wrist_{side}"][0], ey + L[f"wrist_{side}"][1]
        place(canvas, parts, f"upper_arm_{side}", sx, sy)
        place(canvas, parts, f"forearm_{side}", ex, ey)
        hand = parts["relaxed"]
        hs = L["hand_len"] / max(hand["w"], hand["h"])
        place(canvas, parts, "relaxed", wx, wy, scale=hs)

    hx, hy = at(*A["head"])
    place(canvas, parts, "head_blank", hx, hy)
    ex, ey = hx + L["eye_center"][0], hy + L["eye_center"][1]
    place(canvas, parts, "normal", ex, ey, scale=L["eye_scale"])
    mx, my = hx + L["mouth_center"][0], hy + L["mouth_center"][1]
    place(canvas, parts, "smile", mx, my, scale=L["mouth_scale"])
    return canvas


def parts_preview(parts, out_path):
    order = [k for k in parts.keys()]
    cols = 6
    rows = (len(order) + cols - 1) // cols
    cw, ch, pad = 170, 190, 8
    sheet = bg_plate(cols * (cw + pad) + pad, rows * (ch + pad) + pad)
    for i, name in enumerate(order):
        p = parts[name]
        piece = p["prem"]
        s = min((cw - 20) / piece.shape[1], (ch - 40) / piece.shape[0], 1.0)
        nh, nw = max(1, int(piece.shape[0] * s)), max(1, int(piece.shape[1] * s))
        small = cv2.resize(piece, (nw, nh), interpolation=cv2.INTER_AREA)
        r, c = divmod(i, cols)
        x = pad + c * (cw + pad) + (cw - nw) // 2
        y = pad + r * (ch + pad) + (ch - 36 - nh) // 2 + 8
        over_at(sheet, small, x, y)
    out = to_bgr(sheet)
    for i, name in enumerate(order):
        r, c = divmod(i, cols)
        cv2.putText(out, name, (pad + c * (cw + pad) + 6, pad + r * (ch + pad) + ch - 10),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (230, 242, 255), 1, cv2.LINE_AA)
    cv2.imwrite(out_path, out)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", default=None,
                        help="directory for review PNGs (optional)")
    args = parser.parse_args()

    os.makedirs(OUT_DIR, exist_ok=True)
    parts = build_parts()
    write_meta(parts)

    if args.preview:
        os.makedirs(args.preview, exist_ok=True)
        parts_preview(parts, os.path.join(args.preview, "sako-rig-parts.png"))
        full = assembled_canvas(parts)
        cv2.imwrite(os.path.join(args.preview, "sako-rig-assembled.png"), to_bgr(full))
        print("previews written to", args.preview)


if __name__ == "__main__":
    main()
