#!/usr/bin/env python3
"""Slice a 4x2 character sheet (8 frames on white) into transparent, aligned PNG frames."""
import os, subprocess, sys, json

ROOT = os.path.dirname(os.path.abspath(__file__))
if os.path.basename(ROOT) == 'tools':
    ROOT = os.path.dirname(ROOT)
SHEETS = os.path.join(ROOT, 'sheets')
FRAMES = os.path.join(ROOT, 'frames')
THRESH = 244
PAD = 8
FUZZ = 9


def run(args, **kw):
    return subprocess.run(args, check=True, capture_output=True, **kw)


def size(path):
    w, h = run(['identify', '-format', '%w %h', path]).stdout.decode().split()
    return int(w), int(h)


def gray(path):
    w, h = size(path)
    raw = run(['convert', path, '-colorspace', 'Gray', '-depth', '8', 'gray:-']).stdout
    return w, h, raw


def bands(projection, min_gap, want):
    n = len(projection)
    segs = []
    i = 0
    while i < n:
        if projection[i]:
            j = i
            last = i
            while j < n:
                if projection[j]:
                    last = j
                elif j - last >= min_gap:
                    break
                j += 1
            segs.append((i, last))
            i = last + 1
        else:
            i += 1
    segs = [s for s in segs if s[1] - s[0] >= 12]
    while len(segs) > want:
        best = min(range(len(segs) - 1), key=lambda k: segs[k + 1][0] - segs[k][1])
        segs[best] = (segs[best][0], segs[best + 1][1])
        del segs[best + 1]
    return segs


def detect(w, h, raw):
    rowp = [any(raw[y * w + x] < THRESH for x in range(0, w, 2)) for y in range(h)]
    rows = bands(rowp, 8, 2)
    if len(rows) != 2:
        rows = [(0, h // 2 - 1), (h // 2, h - 1)]
    cells = []
    for (ry0, ry1) in rows:
        sub = [any(raw[y * w + x] < THRESH for y in range(ry0, ry1 + 1, 2)) for x in range(w)]
        cols = bands(sub, 8, 4)
        if len(cols) != 4:
            cw = w // 4
            cols = [(c * cw, (c + 1) * cw - 1) for c in range(4)]
        for (cx0, cx1) in cols:
            ys = [y for y in range(ry0, ry1 + 1) if any(raw[y * w + x] < THRESH for x in range(cx0, cx1 + 1))]
            xs = [x for x in range(cx0, cx1 + 1) if any(raw[y * w + x] < THRESH for y in range(ry0, ry1 + 1))]
            if not xs or not ys:
                cells.append(None)
                continue
            cells.append({'box': (min(xs), min(ys), max(xs), max(ys)), 'cell': (cx0, ry0, cx1, ry1)})
    return cells


def cut_raw(sheet, box, out):
    x, y, X, Y = box
    w, h = X - x + 1, Y - y + 1
    run(['convert', sheet,
         '-crop', '%dx%d+%d+%d' % (w, h, x, y), '+repage',
         '-bordercolor', 'white', '-border', '%dx%d' % (PAD, PAD),
         '-alpha', 'set', '-fuzz', '%d%%' % FUZZ, '-fill', 'none',
         '-draw', 'color 0,0 floodfill',
         '-shave', '%dx%d' % (PAD, PAD),
         '-define', 'png:compression-level=9', out])


def drop_white_holes(path):
    w, h = size(path)
    raw = bytearray(run(['convert', path, '-depth', '8', 'rgba:-']).stdout)
    seen = bytearray(w * h)

    def isw(i):
        r, g, b, a = raw[i * 4], raw[i * 4 + 1], raw[i * 4 + 2], raw[i * 4 + 3]
        return a > 0 and min(r, g, b) >= 245 and max(r, g, b) - min(r, g, b) <= 10

    removed = 0
    for i in range(w * h):
        if seen[i] or not isw(i):
            continue
        stack = [i]
        seen[i] = 1
        pts = []
        while stack:
            j = stack.pop()
            pts.append(j)
            x, y = j % w, j // w
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= nx < w and 0 <= ny < h:
                    k = ny * w + nx
                    if not seen[k] and isw(k):
                        seen[k] = 1
                        stack.append(k)
        if len(pts) < 200:
            continue
        pure = sum(1 for j in pts if min(raw[j * 4], raw[j * 4 + 1], raw[j * 4 + 2]) >= 250
                   and max(raw[j * 4], raw[j * 4 + 1], raw[j * 4 + 2]) - min(raw[j * 4], raw[j * 4 + 1], raw[j * 4 + 2]) <= 3)
        if pure / len(pts) < 0.55:
            continue
        for j in pts:
            raw[j * 4 + 3] = 0
        removed += 1
    if removed:
        run(['convert', '-size', '%dx%d' % (w, h), '-depth', '8', 'rgba:-', path], input=bytes(raw))
    return removed


def main():
    names = sys.argv[1:] or sorted(f[:-4] for f in os.listdir(SHEETS) if f.endswith('.jpg'))
    meta = {}
    tmp = os.path.join(ROOT, '.tmp'); os.makedirs(tmp, exist_ok=True)
    for name in names:
        sheet = os.path.join(SHEETS, name + '.jpg')
        w, h, raw = gray(sheet)
        cells = detect(w, h, raw)
        d = os.path.join(FRAMES, name)
        os.makedirs(d, exist_ok=True)
        for f in os.listdir(d):
            os.remove(os.path.join(d, f))
        cw = max((c['cell'][2] - c['cell'][0] + 1) for c in cells if c)
        ch = max((c['cell'][3] - c['cell'][1] + 1) for c in cells if c)
        info = []
        for i, c in enumerate(cells):
            if not c:
                info.append(None); continue
            t = os.path.join(tmp, '%s_%02d.png' % (name, i + 1))
            cut_raw(sheet, c['box'], t)
            holes = drop_white_holes(t)
            bx = c['box']
            cx0, cy0 = c['cell'][0], c['cell'][1]
            cwid = c['cell'][2] - c['cell'][0] + 1
            chei = c['cell'][3] - c['cell'][1] + 1
            offx = (cw - cwid) // 2 + (bx[0] - cx0)
            offy = (ch - chei) // 2 + (bx[1] - cy0)
            out = os.path.join(d, '%02d.png' % (i + 1))
            run(['convert', '-size', '%dx%d' % (cw, ch), 'xc:none', t, '-geometry', '+%d+%d' % (offx, offy),
                 '-composite', '-define', 'png:compression-level=9', out])
            os.remove(t)
            info.append({'frame': i + 1, 'box': bx, 'holes': holes})
        meta[name] = {'sheet': [w, h], 'canvas': [cw, ch], 'frames': info}
        print(name, 'canvas %dx%d' % (cw, ch), 'holes', [x['holes'] if x else 0 for x in info])
    with open(os.path.join(ROOT, 'slices.json'), 'w') as f:
        json.dump(meta, f, indent=1)


if __name__ == '__main__':
    main()
