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

// tools/interpolate.py turns the 29 smooth frames (smooth/00.png .. 28.png)
// into dense poses in public/dense/<action>/00.png .. (poseCount - 1).png,
// about 20 different poses per second of video.
const SMOOTH_LAST = 28;

export type SakoCharacterProps = {
  /** One of the 21 Sako actions. */
  action: SakoAction;
  /**
   * Length of the action in frames. The poses are spread over this whole
   * length: pose 0 starts on frame 0 and the last pose arrives on the last
   * frame of the action.
   */
  durationInFrames?: number;
  /** Number of dense poses in public/dense/<action>/. */
  poseCount?: number;
  /** Square container size in pixels (default 550). */
  size?: number;
  /** Breathing when the scene outlasts the action (default true). */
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

export const SakoCharacter: React.FC<SakoCharacterProps> = ({
  action,
  durationInFrames,
  poseCount = 29,
  size = 550,
  breathe = true,
}) => {
  const frame = useCurrentFrame();
  const {fps: videoFps} = useVideoConfig();

  // Default length: 29 poses at about 8 poses per second (~1 s).
  const actionFrames = Math.max(
    1,
    durationInFrames ?? Math.round((videoFps * 8) / 8),
  );
  const lastFrame = actionFrames - 1;
  const lastPose = Math.max(0, poseCount - 1);

  // Spread the poses evenly: frame 0 -> pose 0, lastFrame -> last pose.
  const pose =
    lastFrame > 0
      ? Math.min(lastPose, Math.floor((frame * lastPose) / lastFrame))
      : lastPose;

  // Only if the scene outlasts the action: hold the last pose with a subtle
  // idle breath. Normally the last pose lands on the last action frame, so
  // the breath has no visible effect.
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
      <Img
        src={staticFile(
          `dense/${action}/${String(pose).padStart(2, '0')}.png`,
        )}
        style={IMG_STYLE}
      />
    </div>
  );
};

export {SMOOTH_LAST};
