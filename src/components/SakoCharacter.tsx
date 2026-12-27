import React from 'react';
import {Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';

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

const FRAMES_PER_ACTION = 8;

export type SakoCharacterProps = {
  /** One of the 21 Sako actions. */
  action: SakoAction;
  /** Sprite animation speed in frames per second at a 30 fps video (default 8). */
  fps?: number;
  /** Square container size in pixels (default 550). */
  size?: number;
  /** Loop the 8 sprite frames, or hold the last frame (default true). */
  loop?: boolean;
};

export const SakoCharacter: React.FC<SakoCharacterProps> = ({
  action,
  fps = 8,
  size = 550,
  loop = true,
}) => {
  const frame = useCurrentFrame();
  const {fps: videoFps} = useVideoConfig();

  // At 30 video fps and fps=8 this is 4 video frames per sprite frame.
  // At fps=10 it is 3 video frames per sprite frame.
  const videoFramesPerSprite = Math.max(
    1,
    Math.round(videoFps / Math.max(1, fps)),
  );
  const rawSpriteFrame = Math.floor(frame / videoFramesPerSprite);
  const spriteFrame = loop
    ? rawSpriteFrame % FRAMES_PER_ACTION
    : Math.min(FRAMES_PER_ACTION - 1, rawSpriteFrame);

  return (
    <div
      style={{
        width: size,
        height: size,
        position: 'relative',
        flexShrink: 0,
      }}
    >
      <Img
        src={staticFile(`sako/${action}/${spriteFrame}.png`)}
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
