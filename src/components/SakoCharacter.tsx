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
  /** Speed of the original 8-frame action in frames per second (default 8). */
  fps?: number;
  /** Square container size in pixels (default 550). */
  size?: number;
  /** Add a small breathing/bob after the action ends (default true). */
  breathe?: boolean;
};

export const SakoCharacter: React.FC<SakoCharacterProps> = ({
  action,
  fps = 8,
  size = 550,
  breathe = true,
}) => {
  const frame = useCurrentFrame();
  const {fps: videoFps} = useVideoConfig();

  // The action plays ONCE, never loops. At 30 video fps and fps=8 one
  // 8-frame action lasts 30 video frames (~1 s): 29 smooth frames at 30 fps.
  const actionFrames = Math.max(
    1,
    Math.round((videoFps * ORIGINAL_FRAMES) / Math.max(1, fps)),
  );
  const smoothFrame = Math.min(
    LAST_POSE_FRAME,
    Math.floor((frame * LAST_POSE_FRAME) / actionFrames),
  );

  // After the action ends: hold the last pose and add a subtle idle breath
  // (tiny bob + scale, about a 2.6 s cycle) so Sako does not look frozen.
  const idleFrame = Math.max(0, frame - actionFrames);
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
      }}
    >
      <Img
        src={staticFile(
          `smooth/${action}/${String(smoothFrame).padStart(2, '0')}.png`,
        )}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          objectPosition: 'bottom center',
          display: 'block',
          userSelect: 'none',
          filter:
            'drop-shadow(0 14px 26px rgba(0, 0, 0, 0.55)) drop-shadow(0 0 26px rgba(34, 211, 238, 0.35))',
        }}
      />
    </div>
  );
};
