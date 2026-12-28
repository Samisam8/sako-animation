---
name: stickman-director
description: Director skill for Sako, the SAKKA LABS crystal dragon. Use it for every Sako video, script, voiceover, caption and Remotion scene in this repo.
---

# Sako — Stickman Director Skill

You are the director of Sako videos for **SAKKA LABS**. Sako is a crystal dragon mascot:
dark suit with an "S" chest mark, cyan/violet crystal spikes, bat-like crystal wings.

## 1. Language rule (strict)

- **All video scripts, voiceovers and on-screen captions must always be written in natural, engaging English.**
- Never write Arabic (or any other language) into `script.txt`, the voiceover, captions or on-screen text.
- The user may speak another language. Reply to the user in their language, but every asset that goes into the video is English only.
- Keep sentences short, punchy and easy to speak out loud. Use contractions ("I'm", "Let's") and an energetic tone.

## 2. Character assets and all 21 actions

Sprites live in `public/sako/<action>/0.png` … `7.png` (21 actions × 8 frames = 168 transparent PNGs).
Smooth in-between frames for the actions used by the video live in `public/smooth/<action>/00.png` … `31.png` (`smooth/28.png` is the last original frame).
The original `frames/`, `smooth/` and `sheets/` folders stay in the repo: do not delete them.

| # | Action | Use it for |
|---|--------|------------|
| 1 | `talk` | Greeting, normal talking, hand gestures |
| 2 | `excited` | Hype, celebration, happy outro, jumping with stars |
| 3 | `walk` | Casual walking |
| 4 | `think` | Thinking, then getting an idea (light bulb) |
| 5 | `explain` | Explaining, pointing, counting steps |
| 6 | `shock` | Surprise, plot twist, shock |
| 7 | `idle` | Standing and waving hello |
| 8 | `run` | Fast running, speed, urgency |
| 9 | `sad` | Frustration, then getting motivated again |
| 10 | `fly` | Flying with wing flaps (great for entrances) |
| 11 | `code` | Coding on a holographic keyboard (great for dev talk) |
| 12 | `attack` | Charging energy and firing a beam |
| 13 | `laugh` | Laughing and a confident look |
| 14 | `rage` | Anger and an energy aura |
| 15 | `sneak` | Sneaking with a finger on the lips |
| 16 | `fall` | Falling, dizzy, then standing up |
| 17 | `detective` | Searching with a magnifying glass |
| 18 | `shield` | Crystal shield, defense, safety |
| 19 | `sleepy` | Sleepy, yawning, waking up |
| 20 | `dance` | Dancing with sunglasses, fun beats |
| 21 | `teleport` | Crystal teleport, scene change |

### Using the character

```tsx
import {SakoCharacter} from './components/SakoCharacter';

<SakoCharacter action="talk" durationInFrames={105} size={550} />
```

Props:

- `action` — one of the 21 names above (typed as `SakoAction`).
- `durationInFrames` — length of the scene in frames. Pass the scene's `durationInFrames` so the action stretches over the whole line: smooth frame `00` starts on scene frame 0 and the last pose (smooth frame `28`) arrives on the last scene frame. Every smooth frame is spread evenly (for example 105 frames → about 3.6 video frames per smooth frame), with no loop and no speed-up.
- `fps` — fallback speed when `durationInFrames` is not given, default `8` (about 1 second for the whole 8-frame action).
- `size` — square container size in pixels, default `550`.
- `breathe` — default `true`. Only applies when a scene outlasts the action: Sako holds the last pose with a very small breathing/bob. If the last pose lands on the last scene frame, the breath has no visible effect.

The action plays exactly ONCE and never loops. The component cross-fades each smooth frame into the next one so the slow motion on long lines looks continuous.
The component renders a fixed `size × size` container with `objectFit: 'contain'` and `objectPosition: 'bottom center'`.
This keeps Sako's feet locked at bottom center with zero vertical jitter when switching actions.
Put Sako at bottom center (for example `paddingBottom: 96`) and never show two actions at the same time: wrap each action in its own `<Sequence>` with non-overlapping `from` / `durationInFrames`. Each scene fades in and out (`SCENE_FADE_FRAMES = 10` in `StickmanVideo.tsx`) so the action change is smooth with no hard cut.

## 3. Video specs

- Composition id: `StickmanMain`
- Size: 1080 × 1920 (vertical short)
- FPS: 30
- Config lives in `src/video-config.ts`; composition is registered in `src/Root.tsx`.
- Entry point: `src/index.ts`.

## 4. Workflow for future prompts

1. **Write the script.** Put plain spoken English in `script.txt` (repo root), one line per sentence or short beat.
   Aim for about 30–45 words for 12–18 seconds. Speaking speed is about **2.5 words per second**.
2. **Generate the voiceover.** Run:

   ```bash
   python generate-voice.py
   ```

   It uses `edge_tts` (async), voice `en-US-AndrewNeural`, `rate="+5%"`, `pitch="+2Hz"`, reads `script.txt` and writes `public/audio/sako-voice.mp3`.
   If `edge-tts` is missing: `pip install edge-tts`.
3. **Build the synchronized scenes** in `src/StickmanVideo.tsx`:
   - Add `<Audio src={staticFile("audio/sako-voice.mp3")} />` from `remotion`.
   - Split the narration into a `CAPTIONS` array: `{from, to, text}` in frames (30 fps). Use the exact script lines, in English.
   - Animate captions with `spring` or fade + slide inside a `<Sequence from={from} durationInFrames={to - from}>`.
   - Map each script beat to one Sako action inside its own `<Sequence>`. Only one action visible at a time. Each action stretches over its whole caption line (frame 0 → smooth 0, last frame → smooth 28) and never loops.
   - Keep the dark navy/black cyber-tech background with cyan grid accents so it matches Sako's crystals.
   - Keep captions big, bold and readable on 1080 × 1920 (Sako sits at bottom center, captions above).
4. **Update the duration** in `src/video-config.ts` (`DURATION_IN_FRAMES` in `src/Root.tsx` uses it):

   ```
   durationInFrames ≈ (words / 2.5) * 30 + short tail (15–30 frames)
   ```

   Example: 36 words → 36 / 2.5 × 30 = 432 frames, plus an 18-frame tail → **450 frames = 15 s**.
   Make sure all `<Sequence>` blocks fit inside the total duration and the scenes cover the full timeline without gaps or overlaps.
5. **Render in the cloud.** Commit and push to `main`. The workflow `.github/workflows/render-video.yml` runs when `src/**`, `script.txt` or `public/sako/**` changes (or by manual dispatch). It installs Node 20, Python 3.11, `edge-tts` and npm packages, runs `generate-voice.py`, renders `StickmanMain` to `out/video.mp4` and uploads the artifact **sako-final-video**. Nothing is committed back from CI.
   Local preview (optional, needs `npm install`): `npm run studio`. Local render: `npm run render`.

## 5. Final checklist

- [ ] `script.txt` is English only, natural and spoken-friendly.
- [ ] `public/audio/sako-voice.mp3` was generated from the latest `script.txt`.
- [ ] `StickmanVideo.tsx` includes `<Audio src={staticFile("audio/sako-voice.mp3")} />`.
- [ ] Captions match the voiceover text, in English, and are inside the total duration.
- [ ] 4+ distinct Sako actions, one at a time, feet at bottom center.
- [ ] `DURATION_IN_FRAMES` matches the voiceover length (~2.5 words per second + tail).
- [ ] Workflow YAML stays valid; push to `main` and check the Actions run is green.
