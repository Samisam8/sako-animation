#!/usr/bin/env python3
"""Measure loudness of Sako's voiceover for lip-sync.

Decodes public/audio/sako-voice.mp3 with ffmpeg (mono 16 kHz PCM) and writes
src/animations/voiceEnvelope.json: one loudness value (0..1) per 60 fps video
frame. The Remotion rig uses it to swap the mouth smoothly while Sako talks.

Standard library only (ffmpeg must be on PATH).
Run:  python tools/voice_envelope.py
"""

import array
import json
import math
import os
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO = os.path.join(ROOT, "public", "audio", "sako-voice.mp3")
OUT = os.path.join(ROOT, "src", "animations", "voiceEnvelope.json")
FPS = 60
RATE = 16000
FRAMES = 720


def main():
    if not os.path.isfile(AUDIO):
        raise SystemExit(f"missing audio: {AUDIO}")
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", AUDIO, "-f", "s16le", "-ac", "1",
         "-ar", str(RATE), "-"],
        check=True, capture_output=True,
    ).stdout
    pcm = array.array("h")
    pcm.frombytes(raw[: len(raw) - (len(raw) % 2)])

    step = RATE / FPS
    rms = []
    for f in range(FRAMES):
        a = int(round(f * step))
        b = min(len(pcm), int(round((f + 1) * step)))
        if b <= a:
            rms.append(0.0)
            continue
        s = 0
        for v in pcm[a:b]:
            s += v * v
        rms.append(math.sqrt(s / (b - a)))

    # Reference level = 95th percentile of the loud frames.
    loud = sorted(rms)
    ref = loud[int(len(loud) * 0.95)] if loud else 0.0
    ref = max(ref, 1.0)
    levels = [min(1.0, v / ref) for v in rms]

    # Light smoothing (3-frame window) so the mouth does not flicker.
    smooth = []
    for i in range(len(levels)):
        a = levels[max(0, i - 1)]
        b = levels[i]
        c = levels[min(len(levels) - 1, i + 1)]
        smooth.append(round((a + 2 * b + c) / 4.0, 3))

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump({"fps": FPS, "levels": smooth}, f)
    active = sum(1 for v in smooth if v > 0.13)
    print(f"voice envelope: {active}/{FRAMES} active frames, ref rms {ref:.0f}")
    print("written:", OUT)


if __name__ == "__main__":
    main()
