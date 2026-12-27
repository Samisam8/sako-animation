#!/usr/bin/env python3
"""Generate Sako's English voiceover with edge-tts.

Reads script.txt from the repo root and writes public/audio/sako-voice.mp3.
Requires: pip install edge-tts
"""
import asyncio
import os
import sys

import edge_tts

ROOT = os.path.dirname(os.path.abspath(__file__))
SCRIPT_PATH = os.path.join(ROOT, "script.txt")
OUTPUT_DIR = os.path.join(ROOT, "public", "audio")
OUTPUT_PATH = os.path.join(OUTPUT_DIR, "sako-voice.mp3")

VOICE = "en-US-AndrewNeural"
RATE = "+5%"
PITCH = "+2Hz"


async def main() -> None:
    if not os.path.isfile(SCRIPT_PATH):
        sys.exit(f"Missing script file: {SCRIPT_PATH}")

    with open(SCRIPT_PATH, "r", encoding="utf-8") as handle:
        text = handle.read().strip()

    if not text:
        sys.exit("script.txt is empty. Write Sako's English lines first.")

    os.makedirs(OUTPUT_DIR, exist_ok=True)

    communicate = edge_tts.Communicate(text, VOICE, rate=RATE, pitch=PITCH)
    await communicate.save(OUTPUT_PATH)

    size_kb = os.path.getsize(OUTPUT_PATH) / 1024
    print(f"Voiceover saved: {OUTPUT_PATH} ({size_kb:.1f} KB)")
    print(f"Voice: {VOICE} | rate: {RATE} | pitch: {PITCH}")


if __name__ == "__main__":
    asyncio.run(main())
