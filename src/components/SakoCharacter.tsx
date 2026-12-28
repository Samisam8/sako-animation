import React from 'react';
import {Img, staticFile, useCurrentFrame} from 'remotion';

// Sako is drawn from the original sheet art (sheets/idle.jpg, pose 8) and
// cut into separate transparent parts by tools/rig.py into public/rig/.
// Every video frame is built directly from these parts with keyframes and
// easing: no frame sequences, no cross-fades, no image interpolation.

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

export type SakoCharacterProps = {
  /** One of the 21 Sako actions. */
  action: SakoAction;
  /** Length of the scene in frames (default 90). */
  durationInFrames?: number;
  /** Width of the rig canvas in pixels (height = 1.5 x width). Default 600. */
  size?: number;
  /** Kept for compatibility; the rig always breathes. */
  breathe?: boolean;
};

// Canvas of every part PNG: 288 x 432 cell from sheets/idle.jpg, x3 = 864 x 1296.
const CELL_W = 288;
const CELL_H = 432;

// Joint pivots / eye centres in cell coordinates.
const PIVOT = {
  body: [161, 388] as [number, number],
  wingL: [100, 212] as [number, number],
  wingR: [212, 210] as [number, number],
  tail: [132, 297] as [number, number],
  legL: [130, 278] as [number, number],
  legR: [184, 280] as [number, number],
  armL: [96, 233] as [number, number],
  armR: [204, 226] as [number, number],
  head: [160, 188] as [number, number],
  jaw: [150, 168] as [number, number],
  eyeL: [148, 141] as [number, number],
  eyeR: [193.5, 139] as [number, number],
};

// ---------------------------------------------------------------------------
// Easing + keyframe helpers
// ---------------------------------------------------------------------------

const TAU = Math.PI * 2;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;

/** Sine oscillator, period in frames. */
const osc = (f: number, period: number, phase = 0) =>
  Math.sin((f / period) * TAU + phase);

type Key = [number, number];

/** Keyframe track with easing between every pair of keys. */
const track = (
  f: number,
  keys: Key[],
  ease: (t: number) => number = easeInOutCubic,
): number => {
  if (f <= keys[0][0]) {
    return keys[0][1];
  }
  for (let i = 0; i < keys.length - 1; i++) {
    const [fa, va] = keys[i];
    const [fb, vb] = keys[i + 1];
    if (f <= fb) {
      const t = fb === fa ? 1 : clamp01((f - fa) / (fb - fa));
      return lerp(va, vb, ease(t));
    }
  }
  return keys[keys.length - 1][1];
};

/** Smooth gaussian bump around frame c with width w. */
const bump = (f: number, c: number, w: number) => Math.exp(-Math.pow((f - c) / w, 2));

/** Blink value 0..1 (1 = closed) around the given frames. */
const blinkAt = (f: number, centers: number[], half = 2.6): number => {
  let b = 0;
  for (const c of centers) {
    const d = Math.abs(f - c);
    if (d < half) {
      b = Math.max(b, 0.5 + 0.5 * Math.cos((d / half) * Math.PI));
    }
  }
  return b;
};

// ---------------------------------------------------------------------------
// Poses
// ---------------------------------------------------------------------------

type Pose = {
  bodyX: number;
  bodyY: number;
  bodyRot: number;
  bodySX: number;
  bodySY: number;
  headRot: number;
  headY: number;
  wingL: number;
  wingR: number;
  tail: number;
  legL: number;
  legR: number;
  armL: number;
  armR: number;
  jaw: number;
  blink: number;
  lookX: number;
  lookY: number;
};

const basePose = (): Pose => ({
  bodyX: 0,
  bodyY: 0,
  bodyRot: 0,
  bodySX: 1,
  bodySY: 1,
  headRot: 0,
  headY: 0,
  wingL: 0,
  wingR: 0,
  tail: 0,
  legL: 0,
  legR: 0,
  armL: 0,
  armR: 0,
  jaw: 0,
  blink: 0,
  lookX: 0,
  lookY: 0,
});

const poseFor = (action: SakoAction, f: number, D: number): Pose => {
  const p = basePose();
  const u = D > 1 ? (f * 100) / (D - 1) : 0; // 0..100 action progress
  const bf = u * 1.04; // keyframe clock for the 104-frame talk map

  switch (action) {
    case 'fly': {
      // Light flight: wing flaps, hover bob, body tilt, slow drift.
      const flap = osc(f, 12.5, 0.4) + 0.35 * osc(f, 7.3);
      p.wingL = 10 + 17 * flap;
      p.wingR = -(10 + 17 * flap);
      p.bodyY = -24 - 11 * osc(f, 26) - 4 * osc(f, 11, 1.3);
      p.bodyX = 4 * osc(f, 52, 0.2);
      p.bodyRot = 1.5 + 3.5 * osc(f, 42, 0.4);
      p.bodySY = 1 + 0.02 * osc(f, 26, -Math.PI / 2);
      p.bodySX = 1 - 0.012 * osc(f, 26, -Math.PI / 2);
      p.headRot = -p.bodyRot * 0.5 + 2.5 * osc(f, 18, 0.6);
      p.headY = 2 * osc(f, 26, 1.1);
      p.armL = 22 + 5 * osc(f, 13, 0.8);
      p.armR = -(24 + 5 * osc(f, 13, 0.8));
      p.legL = 10 + 5 * osc(f, 26, 0.3);
      p.legR = -(10 + 5 * osc(f, 26, 0.3));
      p.tail = 10 * osc(f, 24, 0.5);
      p.jaw = 3 + 2 * osc(f, 31);
      p.blink = blinkAt(f, [40, 92]);
      break;
    }

    case 'talk': {
      // Talking: jaw follows the voice rhythm, head nods, hands gesture.
      const speech = Math.abs(
        0.55 * osc(f, 6.7) + 0.3 * osc(f, 4.3, 1.1) + 0.15 * osc(f, 11.1, 0.4),
      );
      p.jaw = 1 + 7.5 * clamp01(speech);
      p.headRot = 2.5 * osc(f, 19, 0.3) + 1.2 * osc(f, 7.5);
      p.headY = 1.8 * osc(f, 13, 0.9);
      p.wingL = 4 + 5 * osc(f, 15, 0.2);
      p.wingR = -(4 + 5 * osc(f, 15, 0.2));
      p.armL =
        track(
          bf,
          [
            [0, 4],
            [14, 38],
            [28, 20],
            [42, 48],
            [58, 24],
            [74, 42],
            [90, 12],
            [104, 4],
          ],
          easeInOutSine,
        ) + 2 * osc(f, 9);
      p.armR =
        track(
          bf,
          [
            [0, 4],
            [18, 26],
            [34, 50],
            [52, 28],
            [68, 44],
            [84, 24],
            [104, 4],
          ],
          easeInOutSine,
        ) + 2 * osc(f, 9, 1.2);
      p.armR = -p.armR;
      p.bodyY = -3 + 2 * osc(f, 17);
      p.bodyRot = 1.5 * osc(f, 23, 0.2);
      p.bodySY = 1 + 0.012 * osc(f, 17, -Math.PI / 2);
      p.bodySX = 1 - 0.008 * osc(f, 17, -Math.PI / 2);
      p.tail = 8 * osc(f, 21, 0.7);
      p.legL = 2 + 1.5 * osc(f, 17);
      p.legR = -(2 + 1.5 * osc(f, 17));
      p.blink = blinkAt(f, [30, 80]);
      break;
    }

    case 'code': {
      // Coding: both hands type on a hologram keyboard, eyes look down.
      const lift = track(f, [
        [0, 18],
        [16, 34],
        [Math.max(17, D - 18), 34],
        [D - 1, 18],
      ]);
      p.armL = lift + 11 * osc(f, 5.2) + 3 * osc(f, 8.1, 0.7);
      p.armR = -(lift + 11 * osc(f, 5.2, Math.PI * 0.55) + 3 * osc(f, 8.1, 2.1));
      p.headRot = 3 + 2 * osc(f, 13);
      p.headY = 4 + 1.5 * osc(f, 9.5);
      p.lookY = 1.8;
      p.lookX = 0.8 * osc(f, 17, 0.4);
      p.bodyRot = 2.5 + 1.2 * osc(f, 15);
      p.bodyY = 2 * osc(f, 19);
      p.bodySY = 1 + 0.01 * osc(f, 19, -Math.PI / 2);
      p.wingL = 6 + 4 * osc(f, 19, 0.1);
      p.wingR = -(6 + 4 * osc(f, 19, 0.1));
      p.tail = 6 * osc(f, 27);
      p.jaw = 1.5 + 1.2 * osc(f, 14);
      p.blink = blinkAt(f, [36, 96]);
      break;
    }

    case 'excited': {
      // Excited: two happy jumps, strong wing flaps, arms up, squash on land.
      const jump = track(u, [
        [0, 0],
        [8, -70],
        [16, -95],
        [24, -30],
        [32, 0],
        [40, 0],
        [48, -75],
        [56, -100],
        [64, -30],
        [72, 0],
        [100, 0],
      ]);
      const air = clamp01(-jump / 100);
      const land = bump(u, 32, 3) + bump(u, 72, 3);
      p.bodyY = jump;
      p.bodyRot = 3 * osc(f, 20);
      p.bodySY = 1 - 0.06 * land + 0.04 * air;
      p.bodySX = 1 + 0.04 * land - 0.022 * air;
      p.wingL = 8 + 22 * osc(f, 9, 0.3) + 14 * air;
      p.wingR = -(8 + 22 * osc(f, 9, 0.3) + 14 * air);
      p.armL =
        track(
          u,
          [
            [0, 10],
            [8, 70],
            [20, 95],
            [32, 40],
            [40, 12],
            [48, 70],
            [60, 98],
            [72, 36],
            [100, 8],
          ],
          easeOutCubic,
        ) + 4 * osc(f, 9);
      p.armR =
        track(
          u,
          [
            [0, 10],
            [10, 72],
            [22, 96],
            [32, 40],
            [42, 12],
            [50, 72],
            [62, 98],
            [74, 36],
            [100, 8],
          ],
          easeOutCubic,
        ) + 4 * osc(f, 9, 1.1);
      p.armR = -p.armR;
      p.legL = 14 * air + 3 * osc(f, 9);
      p.legR = -(14 * air + 3 * osc(f, 9));
      p.tail = 16 * osc(f, 14, 0.2);
      p.jaw = 4 + 4 * osc(f, 11) + 4 * air;
      p.headRot = 2 * osc(f, 10) - 2 * air;
      p.headY = 1.5 * osc(f, 14);
      p.blink = blinkAt(f, [44]);
      break;
    }

    default: {
      // Idle stand: breathing, small wing flutter, tail sway, blinks.
      const br = osc(f, 34, -Math.PI / 2);
      p.bodySY = 1 + 0.016 * br;
      p.bodySX = 1 - 0.01 * br;
      p.bodyY = -1.5 * br;
      p.headRot = 1.8 * osc(f, 47, 0.4);
      p.headY = 1.2 * osc(f, 34, 0.8);
      p.wingL = 5 + 5 * osc(f, 22, 0.2);
      p.wingR = -(5 + 5 * osc(f, 22, 0.2));
      p.tail = 7 * osc(f, 29, 0.5);
      p.armL = 4 + 3 * osc(f, 26, 0.3);
      p.armR = -(4 + 3 * osc(f, 26, 0.3));
      p.jaw = 1.5 + 1.2 * osc(f, 40, 0.5);
      p.blink = blinkAt(f, [26, 68, 112, 160, 210]);
      break;
    }
  }

  return p;
};

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

const originOf = ([x, y]: [number, number]) =>
  `${(x / CELL_W) * 100}% ${(y / CELL_H) * 100}%`;

const PART_STYLE: React.CSSProperties = {
  position: 'absolute',
  top: 0,
  left: 0,
  width: '100%',
  height: '100%',
  display: 'block',
  userSelect: 'none',
  pointerEvents: 'none',
};

const Part: React.FC<{
  name: string;
  k: number;
  rotate?: number;
  origin?: [number, number];
  tx?: number;
  ty?: number;
  scaleX?: number;
  scaleY?: number;
  opacity?: number;
}> = ({
  name,
  k,
  rotate = 0,
  origin = [CELL_W / 2, CELL_H / 2],
  tx = 0,
  ty = 0,
  scaleX = 1,
  scaleY = 1,
  opacity = 1,
}) => {
  const parts: string[] = [];
  if (tx !== 0 || ty !== 0) {
    parts.push(`translate(${tx * k}px, ${ty * k}px)`);
  }
  if (rotate !== 0) {
    parts.push(`rotate(${rotate}deg)`);
  }
  if (scaleX !== 1 || scaleY !== 1) {
    parts.push(`scale(${scaleX}, ${scaleY})`);
  }
  return (
    <Img
      src={staticFile(`rig/${name}.png`)}
      style={{
        ...PART_STYLE,
        transformOrigin: originOf(origin),
        transform: parts.length ? parts.join(' ') : undefined,
        opacity,
      }}
    />
  );
};

export const SakoCharacter: React.FC<SakoCharacterProps> = ({
  action,
  durationInFrames = 90,
  size = 600,
}) => {
  const frame = useCurrentFrame();
  const k = size / CELL_W;
  const f = Math.min(Math.max(0, frame), Math.max(0, durationInFrames - 1));
  const p = poseFor(action, f, durationInFrames);

  const eyeScale = 1 - 0.9 * p.blink;
  const mouthOpen = clamp01(p.jaw / 6);

  return (
    <div
      style={{
        width: size,
        height: size * (CELL_H / CELL_W),
        position: 'relative',
        flexShrink: 0,
        transformOrigin: originOf(PIVOT.body),
        transform: `translate(${p.bodyX * k}px, ${p.bodyY * k}px) rotate(${p.bodyRot}deg) scale(${p.bodySX}, ${p.bodySY})`,
        filter:
          'drop-shadow(0 14px 26px rgba(0, 0, 0, 0.55)) drop-shadow(0 0 26px rgba(34, 211, 238, 0.35))',
      }}
    >
      {/* Back layer: wings and tail */}
      <Part name="wing_l" k={k} rotate={p.wingL} origin={PIVOT.wingL} />
      <Part name="wing_r" k={k} rotate={p.wingR} origin={PIVOT.wingR} />
      <Part name="tail" k={k} rotate={p.tail} origin={PIVOT.tail} />

      {/* Legs */}
      <Part name="leg_l" k={k} rotate={p.legL} origin={PIVOT.legL} />
      <Part name="leg_r" k={k} rotate={p.legR} origin={PIVOT.legR} />

      {/* Body, suit and S chest mark */}
      <Part name="torso" k={k} />

      {/* Arms */}
      <Part name="arm_l" k={k} rotate={p.armL} origin={PIVOT.armL} />
      <Part name="arm_r" k={k} rotate={p.armR} origin={PIVOT.armR} />

      {/* Head group: head, mouth, jaw, eyes */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transformOrigin: originOf(PIVOT.head),
          transform: `translateY(${p.headY * k}px) rotate(${p.headRot}deg)`,
        }}
      >
        <Part name="head" k={k} />

        {/* Dark mouth interior, shown when the jaw opens */}
        <svg
          viewBox={`0 0 ${CELL_W} ${CELL_H}`}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            opacity: mouthOpen,
          }}
        >
          <ellipse cx={175} cy={174} rx={25} ry={11} fill="#3a0d24" />
          <ellipse cx={178} cy={178} rx={14} ry={5.5} fill="#d9568a" />
        </svg>

        <Part name="jaw" k={k} rotate={p.jaw} origin={PIVOT.jaw} />

        <Part
          name="eye_l"
          k={k}
          origin={PIVOT.eyeL}
          tx={p.lookX}
          ty={p.lookY}
          scaleY={eyeScale}
        />
        <Part
          name="eye_r"
          k={k}
          origin={PIVOT.eyeR}
          tx={p.lookX}
          ty={p.lookY}
          scaleY={eyeScale}
        />
      </div>
    </div>
  );
};
