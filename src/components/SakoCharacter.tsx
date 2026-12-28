import React from 'react';
import {
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

// All 21 actions available in public/sako/<action>/0.png .. 7.png
export const SAKO_ACTIONS = [
  'talk',
  'excited',
  'walk',
  'think',
  'explain',
  'shock',
  'idle',
  'run',
  'sad',
  'fly',
  'code',
  'attack',
  'laugh',
  'rage',
  'sneak',
  'fall',
  'detective',
  'shield',
  'sleepy',
  'dance',
  'teleport',
] as const;

export type SakoAction = (typeof SAKO_ACTIONS)[number];

// 8 original frames per action. tools/smooth.py adds 4 smooth frames per
// original frame (public/smooth/<action>/00.png .. 31.png), and smooth/28.png
// is the last original frame (08.png).
const ORIGINAL_FRAMES = 8;
const LAST_POSE_FRAME = 28;

export type SakoCharacterProps = {
  /** One of the 21 Sako actions. */
  action: SakoAction;
  /**
   * Length of the scene in frames. The action is stretched over this whole
   * length: smooth frame 0 starts at scene frame 0 and the last pose
   * (smooth frame 28) arrives exactly at the last scene frame.
   */
  durationInFrames?: number;
  /** Fallback speed when durationInFrames is not given (default 8). */
  fps?: number;
  /** Square container size in pixels (default 550). */
  size?: number;
  /** Breathing after the action ends (only if the scene outlasts it, default true). */
  breathe?: boolean;
};

const IMG_STYLE: React.CSSProperties = {
  position: 'absolute',
  top: 0,
  left: 0,
  width: '100%',
  height: '100%',
  objectFit: 'contain',
  objectPosition: 'bottom center',
  display: 'block',
  userSelect: 'none',
};

const smoothSrc = (action: SakoAction, frame: number) =>
  staticFile(`smooth/${action}/${String(frame).padStart(2, '0')}.png`);

export const SakoCharacter: React.FC<SakoCharacterProps> = ({
  action,
  durationInFrames,
  fps = 8,
  size = 550,
  breathe = true,
}) => {
  const frame = useCurrentFrame();
  const {fps: videoFps} = useVideoConfig();

  // Default length: the original 8-frame action at `fps` (about 1 s at fps=8).
  const sceneFrames = Math.max(
    1,
    durationInFrames ??
      Math.round((videoFps * ORIGINAL_FRAMES) / Math.max(1, fps)),
  );
  const lastFrame = sceneFrames - 1;

  // Position inside the smooth frames, 0 .. 28, spread evenly over the scene.
  // frame 0 -> smooth 0, lastFrame -> smooth 28, no loop, no speed-up.
  const rawPos =
    lastFrame > 0
      ? (frame * LAST_POSE_FRAME) / lastFrame
      : LAST_POSE_FRAME;
  const pos = Math.min(LAST_POSE_FRAME, Math.max(0, rawPos));
  const baseFrame = Math.min(LAST_POSE_FRAME, Math.floor(pos));
  const nextFrame = Math.min(LAST_POSE_FRAME, baseFrame + 1);
  // Small cross-fade toward the next smooth frame so the slow motion looks
  // continuous on the long scenes (fly, code) without new assets.
  const blend = nextFrame === baseFrame ? 0 : pos - baseFrame;

  // Only if the scene outlasts the action: hold the last pose with a subtle
  // idle breath. Normally the last pose lands on the last scene frame, so the
  // breath has no visible effect.
  const idleFrame = Math.max(0, frame - lastFrame);
  const idleRamp = breathe
    ? interpolate(idleFrame, [0, 12], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      })
    : 0;
  const wave = 0.5 - 0.5 * Math.cos((idleFrame / videoFps) * ((Math.PI * 2) / 2.6));
  const breath = idleRamp * wave;
  const scaleY = 1 + breath * 0.014;
  const scaleX = 1 + breath * 0.006;
  const bobY = -breath * 4;

  return (
    <div
      style={{
        width: size,
        height: size,
        position: 'relative',
        flexShrink: 0,
        transformOrigin: '50% 100%',
        transform: `translateY(${bobY}px) scale(${scaleX}, ${scaleY})`,
        filter:
          'drop-shadow(0 14px 26px rgba(0, 0, 0, 0.55)) drop-shadow(0 0 26px rgba(34, 211, 238, 0.35))',
      }}
    >
      <Img src={smoothSrc(action, baseFrame)} style={IMG_STYLE} />
      {blend > 0 ? (
        <Img
          src={smoothSrc(action, nextFrame)}
          style={{...IMG_STYLE, opacity: blend}}
        />
      ) : null}
    </div>
  );
};
