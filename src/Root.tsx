import React from 'react';
import {Composition} from 'remotion';
import {StickmanVideo} from './StickmanVideo';
import {
  DURATION_IN_FRAMES,
  VIDEO_FPS,
  VIDEO_HEIGHT,
  VIDEO_WIDTH,
} from './video-config';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="StickmanMain"
      component={StickmanVideo}
      durationInFrames={DURATION_IN_FRAMES}
      fps={VIDEO_FPS}
      width={VIDEO_WIDTH}
      height={VIDEO_HEIGHT}
    />
  );
};
