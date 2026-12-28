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

## 2. Character: cut-out rig from the original art

- `sheets/<action>.jpg` — the original 4×2 sheets (8 poses each, white background).
- `frames/<action>/01.png … 08.png` — the 21 actions sliced to transparent PNGs.
- `smooth/<action>/00.png … 28.png` — smoothed frames (not used by the video).
- Keep `frames/`, `smooth/`, `sheets/`, `public/sako/` and `public/smooth/` in the repo. Do not delete them.

**The video uses a cut-out rig, not frame sequences.** `tools/rig.py` takes pose 8 of
`sheets/idle.jpg` (front facing, full body), removes the white sheet background, upscales the
pose ×3 with Lanczos and cuts the original art into 12 transparent parts in `public/rig/`:
`head`, `jaw`, `eye_l`, `eye_r`, `wing_l`, `wing_r`, `tail`, `leg_l`, `leg_r`, `torso`,
`arm_l`, `arm_r` (plus `assembled.png`). All parts share one 864×1296 canvas (the 288×432
cell × 3), so they line up exactly. Masks overlap a few pixels at every joint, so no seam
shows when a part moves. GitHub Actions runs `python tools/rig.py --preview preview` before
every render, so `public/rig/` is not committed to `main` (the parts are published to the
`ci-previews` branch under `rig/`).

### Using the character

```tsx
import {SakoCharacter} from './components/SakoCharacter';

<SakoCharacter action="talk" durationInFrames={105} size={600} />
```

Props:

- `action` — one of the 21 names (`talk`, `excited`, `walk`, `think`, `explain`, `shock`,
  `idle`, `run`, `sad`, `fly`, `code`, `attack`, `laugh`, `rage`, `sneak`, `fall`,
  `detective`, `shield`, `sleepy`, `dance`, `teleport`). `fly`, `talk`, `code` and `excited`
  have full rig choreography; the other actions use a gentle idle rig cycle.
- `durationInFrames` — length of the scene in frames. The pose is a pure function of the frame
  number, so every frame is different and there is never a frozen hold.
- `size` — rig width in pixels (height = 1.5 × width), default `600` (canvas 600×900).

The rig moves parts about fixed joints with keyframes and easing (`track`, `osc`, `bump`,
`blinkAt` in `SakoCharacter.tsx`):

- `fly` — wing flaps, hover bob, body tilt and drift, tail sway.
- `talk` — jaw follows the voice rhythm, head nods, hands gesture with eased keyframes.
- `code` — both hands type on a hologram keyboard, eyes look down, body leans in.
- `excited` — two jumps, strong wing flaps, arms up, landing squash.

Put Sako at bottom center (`paddingBottom: 56`) and never show two actions at the same time:
wrap each action in its own `<Sequence>` with non-overlapping `from` / `durationInFrames`.
Each scene fades in and out (`SCENE_FADE_FRAMES = 10` in `StickmanVideo.tsx`) so the action
change is smooth with no hard cut.

## 3. Video specs

- Composition id: `StickmanMain`
- Size: 1080 × 1920 (vertical short)
- FPS: 30, duration 450 frames (15 s)
- Config lives in `src/video-config.ts`; composition is registered in `src/Root.tsx`.
- Entry point: `src/index.ts`.

## 4. Workflow for future prompts

1. **Write the script.** Plain spoken English in `script.txt`, one line per sentence or short
   beat. Aim for about 30–45 words for 12–18 seconds (~2.5 words per second).
2. **Generate the voiceover.** `python generate-voice.py` (needs `edge-tts`). Voice
   `en-US-AndrewNeural`, `rate="+5%"`, `pitch="+2Hz"`, writes `public/audio/sako-voice.mp3`.
3. **Build the synchronized scenes** in `src/StickmanVideo.tsx`:
   - Add `<Audio src={staticFile("audio/sako-voice.mp3")} />` from `remotion`.
   - Split the narration into a `CAPTIONS` array: `{from, to, text}` in frames (30 fps). Use
     the exact script lines, in English.
   - Animate captions with `spring` or fade + slide inside a `<Sequence>`.
   - Map each script beat to one Sako action inside its own `<Sequence>`. Only one action
     visible at a time. Pass the full scene length as `durationInFrames` so the rig keeps
     moving through the fade-out.
   - Keep the dark navy/black cyber-tech background with cyan grid accents.
   - Keep captions big, bold and readable on 1080 × 1920 (Sako sits at bottom center).
4. **Update the duration** in `src/video-config.ts`:
   `durationInFrames ≈ (words / 2.5) * 30 + short tail (15–30 frames)`.
   Example: 36 words → 432 + 18 = **450 frames = 15 s**. All `<Sequence>` blocks must fit
   inside the total duration without gaps or overlaps.
5. **Render in the cloud.** Commit and push to `main`. `.github/workflows/render-video.yml`
   runs on `src/**`, `script.txt`, `frames/**`, `sheets/**`, `tools/**`, `generate-voice.py`,
   `package.json`, `tsconfig.json` or by manual dispatch. It installs Node 20, Python 3.11,
   `edge-tts`, `numpy` and `opencv-python-headless`, runs `generate-voice.py` and
   `tools/rig.py`, renders `StickmanMain` to `out/video.mp4` and uploads the artifact
   **sako-final-video**. It also pushes previews to the `ci-previews` branch:
   `preview/rig-parts.png`, `preview/rig-assembled.png`, `preview/video-contact.png` (16
   frames), `preview/video-{fly,talk,code,excited}-strip.png` (8 consecutive frames each) and
   the part PNGs in `rig/`. Nothing is committed to `main` from CI.
   Local preview (optional, needs `npm install`): `npm run studio`. Local render: `npm run render`.

## 5. Final checklist

- [ ] `script.txt` is English only, natural and spoken-friendly.
- [ ] `public/audio/sako-voice.mp3` was generated from the latest `script.txt`.
- [ ] `StickmanVideo.tsx` includes `<Audio src={staticFile("audio/sako-voice.mp3")} />`.
- [ ] Captions match the voiceover text, in English, and are inside the total duration.
- [ ] 4+ distinct Sako actions, one at a time, feet at bottom center.
- [ ] `DURATION_IN_FRAMES` matches the voiceover length (~2.5 words per second + tail).
- [ ] Workflow YAML stays valid; push to `main` and check the Actions run is green.
