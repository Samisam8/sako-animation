import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import {
  SakoCharacter,
  type SakoAction,
} from './components/SakoCharacter';

const FONT_FAMILY =
  '"Inter", "Segoe UI", "Helvetica Neue", Arial, "Liberation Sans", sans-serif';
const CYAN = '#22d3ee';

type Caption = {
  from: number;
  to: number;
  text: string;
};

type Scene = {
  from: number;
  durationInFrames: number;
  action: SakoAction;
  poseCount: number;
  flyIn?: boolean;
};

// Captions are synced to the 4 lines of script.txt (36 words, ~15 s at 30 fps).
const CAPTIONS: Caption[] = [
  {
    from: 8,
    to: 129,
    text: "Hey, I'm Sako, the crystal dragon from SAKKA LABS!",
  },
  {
    from: 130,
    to: 234,
    text: 'Welcome to my coding and game dev lab!',
  },
  {
    from: 236,
    to: 366,
    text: 'I build games, write code, and bring wild ideas to life.',
  },
  {
    from: 368,
    to: 446,
    text: "Let's create something amazing together. Ready? Let's go!",
  },
];

// One action visible at a time, covering the full 450 frames (15 s).
// poseCount = dense poses from tools/interpolate.py (about 20 poses/second).
const SCENES: Scene[] = [
  {from: 0, durationInFrames: 129, action: 'fly', poseCount: 86, flyIn: true},
  {from: 129, durationInFrames: 105, action: 'talk', poseCount: 70},
  {from: 234, durationInFrames: 132, action: 'code', poseCount: 88},
  {from: 366, durationInFrames: 84, action: 'excited', poseCount: 56},
];

const CyberBackground: React.FC = () => {
  const frame = useCurrentFrame();
  const gridDrift = (frame * 0.6) % 90;

  return (
    <AbsoluteFill style={{backgroundColor: '#01030a', overflow: 'hidden'}}>
      {/* Deep navy to black gradient */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 50% 26%, rgba(8, 47, 73, 0.95) 0%, rgba(3, 12, 28, 0.98) 46%, #01030a 100%)',
        }}
      />

      {/* Soft violet crystal glow on the top left */}
      <div
        style={{
          position: 'absolute',
          top: -180,
          left: -220,
          width: 720,
          height: 720,
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(139, 92, 246, 0.28) 0%, rgba(139, 92, 246, 0) 68%)',
        }}
      />

      {/* Cyan crystal glow on the top right */}
      <div
        style={{
          position: 'absolute',
          top: 40,
          right: -240,
          width: 680,
          height: 680,
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(34, 211, 238, 0.22) 0%, rgba(34, 211, 238, 0) 68%)',
        }}
      />

      {/* Drifting cyan tech grid */}
      <AbsoluteFill
        style={{
          backgroundImage:
            'linear-gradient(rgba(34, 211, 238, 0.11) 1px, transparent 1px), linear-gradient(90deg, rgba(34, 211, 238, 0.11) 1px, transparent 1px)',
          backgroundSize: '90px 90px',
          backgroundPosition: `0px ${gridDrift}px`,
          maskImage:
            'linear-gradient(to bottom, rgba(0, 0, 0, 0.1) 0%, rgba(0, 0, 0, 0.9) 52%, rgba(0, 0, 0, 0.4) 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, rgba(0, 0, 0, 0.1) 0%, rgba(0, 0, 0, 0.9) 52%, rgba(0, 0, 0, 0.4) 100%)',
        }}
      />

      {/* Horizontal scan lines */}
      <AbsoluteFill
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.025) 0px, rgba(255, 255, 255, 0.025) 1px, transparent 1px, transparent 6px)',
        }}
      />

      {/* Cyan horizon glow behind Sako */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          bottom: 40,
          width: 1150,
          height: 980,
          transform: 'translateX(-50%)',
          background:
            'radial-gradient(circle, rgba(34, 211, 238, 0.24) 0%, rgba(99, 102, 241, 0.13) 38%, rgba(0, 0, 0, 0) 70%)',
        }}
      />

      {/* Glowing pedestal under Sako's feet */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          bottom: 78,
          width: 640,
          height: 84,
          transform: 'translateX(-50%)',
          borderRadius: '50%',
          background:
            'radial-gradient(ellipse at center, rgba(34, 211, 238, 0.42) 0%, rgba(34, 211, 238, 0.12) 45%, rgba(34, 211, 238, 0) 72%)',
          filter: 'blur(6px)',
        }}
      />
    </AbsoluteFill>
  );
};

const HudOverlay: React.FC = () => {
  return (
    <>
      <div
        style={{
          position: 'absolute',
          top: 84,
          left: 64,
          right: 64,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{display: 'flex', alignItems: 'center', gap: 14}}>
          <div
            style={{
              width: 14,
              height: 14,
              borderRadius: 7,
              backgroundColor: CYAN,
              boxShadow: `0 0 18px ${CYAN}`,
            }}
          />
          <span
            style={{
              fontSize: 28,
              fontWeight: 700,
              letterSpacing: 8,
              color: 'rgba(165, 243, 252, 0.92)',
            }}
          >
            SAKKA LABS
          </span>
        </div>
        <span
          style={{
            fontSize: 24,
            fontWeight: 600,
            letterSpacing: 6,
            color: 'rgba(148, 163, 184, 0.82)',
          }}
        >
          SAKO // CODE LAB
        </span>
      </div>

      <div
        style={{
          position: 'absolute',
          top: 140,
          left: 64,
          right: 64,
          height: 2,
          background:
            'linear-gradient(90deg, rgba(34, 211, 238, 0.85) 0%, rgba(34, 211, 238, 0.28) 55%, rgba(34, 211, 238, 0.02) 100%)',
        }}
      />
    </>
  );
};

const CaptionCard: React.FC<{text: string; durationInFrames: number}> = ({
  text,
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: {damping: 14, mass: 0.7, stiffness: 130},
  });
  const exitOpacity = interpolate(
    frame,
    [Math.max(0, durationInFrames - 8), durationInFrames],
    [1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const opacity = Math.min(1, enter) * exitOpacity;
  const translateY = interpolate(enter, [0, 1], [48, 0]);
  const scale = interpolate(enter, [0, 1], [0.92, 1]);

  return (
    <AbsoluteFill
      style={{
        top: 196,
        left: 64,
        right: 64,
        bottom: 'auto',
        height: 600,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          opacity,
          transform: `translateY(${translateY}px) scale(${scale})`,
          maxWidth: 928,
          padding: '34px 46px 38px',
          borderRadius: 34,
          backgroundColor: 'rgba(4, 18, 36, 0.78)',
          border: '2px solid rgba(34, 211, 238, 0.55)',
          boxShadow:
            '0 0 46px rgba(34, 211, 238, 0.2), 0 24px 50px rgba(0, 0, 0, 0.45), inset 0 0 34px rgba(34, 211, 238, 0.06)',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: 8,
            color: 'rgba(34, 211, 238, 0.9)',
            marginBottom: 18,
          }}
        >
          SAKO.SAYS
        </div>
        <div
          style={{
            fontSize: 64,
            fontWeight: 800,
            lineHeight: 1.2,
            letterSpacing: -0.5,
            color: '#f0fdff',
            textShadow: '0 0 26px rgba(34, 211, 238, 0.45)',
          }}
        >
          {text}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const SCENE_FADE_FRAMES = 10;

const SceneLayer: React.FC<{
  action: SakoAction;
  durationInFrames: number;
  poseCount: number;
  flyIn?: boolean;
}> = ({action, durationInFrames, poseCount, flyIn = false}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const enter = flyIn
    ? spring({frame, fps, config: {damping: 16, mass: 0.8, stiffness: 90}})
    : 1;
  const translateY = flyIn ? interpolate(enter, [0, 1], [-460, 0]) : 0;
  // Soft fade in at the scene start and fade out at the scene end, so the
  // change from one action to the next is smooth with no hard cut.
  const fadeIn = interpolate(frame, [0, SCENE_FADE_FRAMES], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const fadeOut = interpolate(
    frame,
    [Math.max(0, durationInFrames - SCENE_FADE_FRAMES), durationInFrames],
    [1, 0],
    {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'},
  );
  const opacity = fadeIn * fadeOut;

  // The action ends before the fade starts, so the last pose is shown fully
  // (opacity 1) and then holds while the scene fades out.
  const actionFrames = Math.max(1, durationInFrames - SCENE_FADE_FRAMES);

  return (
    <AbsoluteFill
      style={{
        alignItems: 'center',
        justifyContent: 'flex-end',
        paddingBottom: 96,
      }}
    >
      <div
        style={{
          opacity,
          transform: `translateY(${translateY}px)`,
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <SakoCharacter
          action={action}
          durationInFrames={actionFrames}
          poseCount={poseCount}
          size={550}
          breathe
        />
      </div>
    </AbsoluteFill>
  );
};

export const StickmanVideo: React.FC = () => {
  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#01030a',
        fontFamily: FONT_FAMILY,
      }}
    >
      <CyberBackground />
      <HudOverlay />

      {/* Sako action scenes: only one action is visible at a time */}
      {SCENES.map((scene) => (
        <Sequence
          key={`${scene.action}-${scene.from}`}
          from={scene.from}
          durationInFrames={scene.durationInFrames}
        >
          <SceneLayer
            action={scene.action}
            durationInFrames={scene.durationInFrames}
            poseCount={scene.poseCount}
            flyIn={scene.flyIn}
          />
        </Sequence>
      ))}

      {/* English captions synced to the voiceover */}
      {CAPTIONS.map((caption) => (
        <Sequence
          key={`caption-${caption.from}`}
          from={caption.from}
          durationInFrames={caption.to - caption.from}
        >
          <CaptionCard
            text={caption.text}
            durationInFrames={caption.to - caption.from}
          />
        </Sequence>
      ))}

      {/* Sako's English voiceover, generated by generate-voice.py */}
      <Audio src={staticFile('audio/sako-voice.mp3')} />
    </AbsoluteFill>
  );
};
