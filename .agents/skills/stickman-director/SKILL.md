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

## 2. Character: 60 fps hierarchical skeletal rig

Sako is a **hierarchical 2D skeletal rig** built from modular body-part sheets. Every video frame
is generated directly from the rig; there are no sprite frame sequences and no frozen holds.

### Source sheets and sliced parts

- `sheets/rig/body.jpg` — blank head, torso with S, wings, tail, full arms and legs.
- `sheets/rig/limbs.jpg` — detached hands (relaxed/claw, grip/fist, point/shush, thumbs up).
- `sheets/rig/hands.jpg` — 8 hand gestures (wave/open palm, peace, ok, chop, fist, point, rock, present).
- `sheets/rig/face.jpg` — 5 eye pairs (normal, happy, shocked, angry, smug) and 6 mouths
  (smile, talk_mid, talk_open, o_mouth, grin, sad).
- `tools/slice_rig.py` cuts the sheets into transparent PNGs in `public/sako-rig/` (white background
  removed, soft anti-aliased alpha edge, Lanczos ×3):
  - `core/` — `head_blank`, `torso`, `wing_left`, `wing_right`, `tail`
  - `limbs/` — `upper_arm_left/right`, `forearm_left/right`, `thigh_left/right`,
    `shin_left/right`, `foot_left/right` (arms and legs are split through the centre of the
    shoulder/elbow/hip/knee/ankle ball joints, so rotating parts never show gaps)
  - `eyes/` — `normal`, `happy`, `shocked`, `angry`, `smug`
  - `mouths/` — `smile`, `talk_mid`, `talk_open`, `o_mouth`, `grin`, `sad`
  - `hands/` — `relaxed`, `fist`, `point`, `thumbs_up`, `wave`, `peace`, `ok`, `present`,
    `grip`, `shush`, `rock`, `chop`
- The script also writes `src/animations/rigMeta.ts` (sizes, joint pivots, attach offsets).
  Do not edit that file by hand. `public/sako-rig/` is not committed to `main`; GitHub Actions
  rebuilds it before every render and publishes it to the `ci-previews` branch under `sako-rig/`.
- Keep `frames/`, `smooth/`, `sheets/`, `public/sako/` and `public/smooth/` in the repo. Do not delete them.

### The rig component

`src/components/SakoRig.tsx` nests parent and child bones as `<div style={{position:'absolute'}}>`
boxes. Each bone rotates around its joint pivot (`transformOrigin: 0 0`):

```
Hips (centre of gravity, breathing, body rotation)
├─ Wing Left / Wing Right   (root ball on the upper back, behind the torso)
├─ Tail                     (tail root, behind the torso)
├─ Leg Left/Right → Thigh → Shin → Foot (foot counter-rotates to stay flat)
└─ Torso → Arm Left/Right → UpperArm → Forearm → Hand (12 swappable hands)
         └─ Head (neck joint) → Eyes (5 pairs, auto blink) + Mouth (1 at a time)
```

### Using the character

```tsx
import {SakoRig} from './components/SakoRig';

// Simple: pick a preset, the rig animates itself from the frame number.
<SakoRig preset="talk_explain" size={680} durationInFrames={240} />

// Advanced: pass a ready pose (for blending two presets, see StickmanVideo.tsx).
<SakoRig pose={blendPoses(a, b, t)} size={680} />
```

Props: `preset`, `pose`, `size` (rig height in pixels, default 660), `durationInFrames`,
`voiceFrame` (frame used for voice lip-sync, default = scene frame).

### Procedural animation presets (`src/animations/sakoPresets.ts`)

Every preset is a pure function of the frame number, built with keyframe tracks (`track`),
easing curves, and `Math.sin` / `Math.cos` curves. Use `sakoPose(preset, frame, options)` and
`blendPoses(a, b, t)` for transitions.

- `idle` — breathing, wing flutter, tail sway, blink every 90 frames, relaxed hands.
- `talk_explain` — head nods, right arm gestures cycling `present` → `point` → `chop`,
  lip-sync from the voice loudness envelope (`voiceEnvelope.json`), happy eyes.
- `walk` / `run` — cyclic hip/knee/ankle stride with flat feet, counter-swinging arms,
  vertical hip bounce, wing and tail follow-through.
- `excited_jump` — crouch, spring launch, raised arms (`peace` in the air, `fist` on landing),
  flared wings, landing squash.
- `think` — bent elbow with hand near the chin, head tilted up, smug eyes.

Lip-sync: `tools/voice_envelope.py` decodes `public/audio/sako-voice.mp3` with ffmpeg and writes
one loudness value per 60 fps frame to `src/animations/voiceEnvelope.json`. The mouth is silent
(`smile`) when the voice is quiet and cycles `talk_mid` / `talk_open` / `o_mouth` when Sako speaks.
Only one mouth and one eye pair are mounted at any time.

## 3. Video specs

- Composition id: `StickmanMain`
- Size: 1080 × 1920 (vertical short)
- FPS: 60, duration 720 frames (12 s) — change in `src/video-config.ts`
- Config lives in `src/video-config.ts`; composition is registered in `src/Root.tsx`.
- Entry point: `src/index.ts`.
- Keep the SAKKA LABS background, HUD and caption style in `src/StickmanVideo.tsx`.
- One Sako on screen at a time. For scene changes, blend preset poses with `blendPoses`
  (see `poseAt` in `StickmanVideo.tsx`), do not cross-fade two characters.

## 4. Workflow for future prompts

1. **Write the script.** Plain spoken English in `script.txt`, one line per sentence or short
   beat. Aim for about 28–36 words for a 12 second video (~2.5 words per second).
2. **Generate the voiceover.** `python generate-voice.py` (needs `edge-tts`). Voice
   `en-US-AndrewNeural`, `rate="+5%"`, `pitch="+2Hz"`, writes `public/audio/sako-voice.mp3`.
3. **Measure the voice.** `python tools/voice_envelope.py` writes `src/animations/voiceEnvelope.json`.
4. **Slice the rig parts.** `python tools/slice_rig.py --preview preview` writes
   `public/sako-rig/*`, `src/animations/rigMeta.ts` and the rig previews.
5. **Build the scenes** in `src/StickmanVideo.tsx`: choose presets from `sakoPresets.ts`, set
   scene frame ranges in `SCENES`, add English captions in `CAPTIONS` timed to the voiceover.
6. **Render.** `npx remotion render src/index.ts StickmanMain out/video.mp4` (GitHub Actions does
   this on every push to `main`; do not install packages or render locally).
7. **Review.** `python tools/previews.py --video out/video.mp4 --out preview` writes the contact
   sheet, pose stills and consecutive-frame strips. CI publishes them to `ci-previews` under
   `preview/` together with `sako-rig/`. Check that joints show no gaps and only one mouth is visible.

## 5. GitHub Actions

`.github/workflows/render-video.yml` runs on every push to `main` that touches `src/**`,
`script.txt`, `sheets/**`, `tools/**`, `generate-voice.py`, `package.json`, `tsconfig.json` or
the workflow itself. It installs `edge-tts numpy opencv-python-headless`, generates the voice,
measures the envelope, slices the rig sheets, installs npm packages, renders the 60 fps MP4,
builds the previews, publishes them to `ci-previews` and uploads the artifact `sako-final-video`.
