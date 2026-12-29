// Procedural animation presets for the 60 fps hierarchical Sako rig.
// Every preset is a pure function of the frame number: keyframes with easing,
// springs and trig curves. No frame sequences and no frozen holds.

import envelope from './voiceEnvelope.json';

export type HandName =
  | 'relaxed'
  | 'fist'
  | 'point'
  | 'thumbs_up'
  | 'wave'
  | 'peace'
  | 'ok'
  | 'present'
  | 'grip'
  | 'shush'
  | 'rock'
  | 'chop';

export type EyeName = 'normal' | 'happy' | 'shocked' | 'angry' | 'smug';

export type MouthName =
  | 'smile'
  | 'talk_mid'
  | 'talk_open'
  | 'o_mouth'
  | 'grin'
  | 'sad';

export type SakoPresetName =
  | 'idle'
  | 'talk_explain'
  | 'walk'
  | 'run'
  | 'excited_jump'
  | 'think';

export type ArmPose = {
  shoulder: number;
  elbow: number;
  wrist: number;
  hand: HandName;
  handRot: number;
};

export type LegPose = {
  hip: number;
  knee: number;
  ankle: number;
  foot: number;
};

export type SakoPose = {
  rootX: number;
  rootY: number;
  bodyRot: number;
  bodySX: number;
  bodySY: number;
  torsoRot: number;
  headRot: number;
  headY: number;
  wingL: number;
  wingR: number;
  tail: number;
  armL: ArmPose;
  armR: ArmPose;
  legL: LegPose;
  legR: LegPose;
  eyes: EyeName;
  blink: number;
  lookY: number;
  mouth: MouthName;
};

export type SakoPoseOptions = {
  /** Length of the scene in frames (used by excited_jump). Default 210. */
  durationInFrames?: number;
  /** Frame number used to read the voice loudness (lip-sync). Default = frame. */
  voiceFrame?: number;
};

// ---------------------------------------------------------------------------
// Math helpers
// ---------------------------------------------------------------------------

const TAU = Math.PI * 2;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/** Sine wave with a period in frames. */
const sine = (f: number, period: number, phase = 0) =>
  Math.sin((f / period) * TAU + phase);

/** Soft gaussian pulse around frame c with half-width w. */
const pulse = (f: number, c: number, w: number) =>
  Math.exp(-Math.pow((f - c) / w, 2));

type Key = [number, number];

/** Keyframe track with easing between every pair of keys. */
const track = (
  f: number,
  keys: Key[],
  ease: (t: number) => number = easeInOutSine,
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

/** Blink value 0..1 (1 = closed), one blink every 90 frames (~1.5 s at 60 fps). */
const autoBlink = (f: number): number => {
  let b = 0;
  const half = 4;
  const first = 50;
  for (let c = first; c < 4000; c += 90) {
    const d = Math.abs(f - c);
    if (d < half) {
      b = Math.max(b, 0.5 + 0.5 * Math.cos((d / half) * Math.PI));
    }
  }
  return b;
};

/** Deterministic pseudo-random number 0..1. */
const hash01 = (n: number) => {
  const x = Math.sin(n * 12.9898 + 4.1414) * 43758.5453;
  return x - Math.floor(x);
};

// ---------------------------------------------------------------------------
// Lip-sync: mouth follows the loudness envelope of the voiceover
// ---------------------------------------------------------------------------

const LEVELS: number[] = Array.isArray(envelope.levels) ? envelope.levels : [];

const voiceLevel = (f: number): number => {
  if (!LEVELS.length) {
    return 0;
  }
  const i = Math.max(0, Math.min(LEVELS.length - 1, Math.round(f)));
  return LEVELS[i] ?? 0;
};

/** One mouth at a time. Silent -> smile, loud -> talk_open, middle -> talk_mid. */
const mouthFromVoice = (f: number): MouthName => {
  const level = voiceLevel(f);
  if (level < 0.13) {
    return 'smile';
  }
  // The mouth shape can change only every 6 frames (10 times per second at
  // 60 fps), so the lips never flicker between neighbouring frames.
  const block = Math.floor(f / 6);
  const h = hash01(block);
  if (level > 0.62) {
    return h < 0.75 ? 'talk_open' : 'talk_mid';
  }
  if (level > 0.34) {
    return h < 0.6 ? 'talk_mid' : h < 0.82 ? 'talk_open' : 'o_mouth';
  }
  return h < 0.7 ? 'talk_mid' : 'smile';
};

// ---------------------------------------------------------------------------
// Base pose
// ---------------------------------------------------------------------------

export const restPose = (): SakoPose => ({
  rootX: 0,
  rootY: 0,
  bodyRot: 0,
  bodySX: 1,
  bodySY: 1,
  torsoRot: 0,
  headRot: 0,
  headY: 0,
  wingL: 0,
  wingR: 0,
  tail: 0,
  armL: {shoulder: 0, elbow: 0, wrist: 0, hand: 'relaxed', handRot: 0},
  armR: {shoulder: 0, elbow: 0, wrist: 0, hand: 'relaxed', handRot: 0},
  legL: {hip: 0, knee: 0, ankle: 0, foot: 0},
  legR: {hip: 0, knee: 0, ankle: 0, foot: 0},
  eyes: 'normal',
  blink: 0,
  lookY: 0,
  mouth: 'smile',
});

/** Set a leg. The foot counter-rotates so it stays flat on the ground. */
const setLeg = (leg: LegPose, hip: number, knee: number, ankle: number) => {
  leg.hip = hip;
  leg.knee = knee;
  leg.ankle = ankle;
  leg.foot = -(hip + knee + ankle);
};

// ---------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------

/** idle: breathing, wing flutter, tail sway, periodic blink, relaxed hands. */
const poseIdle = (f: number): SakoPose => {
  const p = restPose();
  const br = sine(f, 230, -Math.PI / 2);
  p.rootY = 2.5 * br;
  p.bodySY = 1 + 0.014 * br;
  p.bodySX = 1 - 0.009 * br;
  p.bodyRot = 0.7 * sine(f, 260, 0.4);
  p.headRot = 1.8 * sine(f, 190, 0.4);
  p.headY = -1.4 * br;
  const flap = sine(f, 100, 0.2);
  p.wingL = 4 + 5 * flap;
  p.wingR = -(4 + 5 * flap);
  p.tail = 9 * sine(f, 130, 0.5) + 3 * sine(f, 62);
  p.armL.shoulder = 5 + 2.5 * sine(f, 150, 0.3);
  p.armL.elbow = -8 + 3 * sine(f, 120, 0.6);
  p.armR.shoulder = -(5 + 2.5 * sine(f, 150, 0.8));
  p.armR.elbow = 8 + 3 * sine(f, 120, 1.1);
  p.legL.hip = 0.8 * sine(f, 230);
  p.legR.hip = -0.8 * sine(f, 230);
  p.eyes = 'normal';
  p.mouth = 'smile';
  return p;
};

/** walk (and run when fast=true): cyclic stride, knee bend, ankle counter, arm swing. */
const poseWalk = (f: number, fast: boolean): SakoPose => {
  const p = restPose();
  const T = fast ? 30 : 56; // frames per full stride (2 steps)
  const ph = (f / T) * TAU;
  const s = Math.sin(ph);
  const liftL = Math.max(0, s);
  const liftR = Math.max(0, -s);
  const k = fast ? 1.55 : 1.0;

  // Legs: knee bends on the lifting leg, foot stays flat through the ankle.
  setLeg(p.legL, 8 * s + 14 * k * liftL, 28 * k * liftL, -17 * k * liftL);
  setLeg(p.legR, 8 * s - 14 * k * liftR, -28 * k * liftR, 17 * k * liftR);

  // Hips: double bounce per stride, side sway.
  p.rootY = 4 - (fast ? 16 : 9) * Math.abs(s);
  p.rootX = (fast ? 3 : 5) * s;
  p.bodyRot = (fast ? 4 : 2) * s;
  p.bodySY = 1 + 0.012 * Math.abs(s);
  p.headRot = -1.6 * s + 1.4 * sine(f, T / 2, 0.5);
  p.headY = 1.6 * Math.abs(s);
  const flap = sine(f, T / 2, 0.4);
  p.wingL = 5 + (fast ? 10 : 5) * flap;
  p.wingR = -(5 + (fast ? 10 : 5) * flap);
  p.tail = (fast ? 15 : 11) * sine(f, T / 2 + 12, 0.8);

  // Arms counter-swing the legs.
  p.armL.shoulder = 6 + (fast ? 30 : 18) * s;
  p.armR.shoulder = -6 + (fast ? 30 : 18) * s;
  p.armL.elbow = -(fast ? 52 : 10) - 10 * liftL;
  p.armR.elbow = (fast ? 52 : 10) + 10 * liftR;
  p.armL.hand = fast ? 'fist' : 'relaxed';
  p.armR.hand = fast ? 'fist' : 'relaxed';
  p.eyes = fast ? 'smug' : 'normal';
  p.mouth = fast ? 'grin' : 'smile';
  return p;
};

/** talk_explain: head nods, arm gestures (present / point / chop), lip-sync. */
const poseTalk = (f: number, vf: number): SakoPose => {
  const p = restPose();
  p.headRot = 3.2 * sine(f, 54, 0.3) + 1.3 * sine(f, 128, 1.1);
  p.headY = 2.0 * sine(f, 54, 1.4);
  p.bodyRot = 1.4 * sine(f, 150, 0.2);
  p.rootY = 2.0 * sine(f, 96);
  p.bodySY = 1 + 0.012 * sine(f, 96, -Math.PI / 2);
  p.wingL = 5 + 4 * sine(f, 84, 0.3);
  p.wingR = -(5 + 4 * sine(f, 84, 0.3));
  p.tail = 8 * sine(f, 92, 0.4);

  // Right arm (viewer right) gestures: one beat = 84 frames, hand swaps at rest.
  const BEAT = 84;
  const beat = Math.floor(f / BEAT) % 3;
  const g = f % BEAT;
  const sw = Math.sin((g / BEAT) * Math.PI);
  p.armR.handRot = -10 * sw;
  if (beat === 0) {
    p.armR.shoulder = -80 * sw;
    p.armR.elbow = -8 - 22 * sw;
    p.armR.wrist = -10 * sw;
    p.armR.hand = 'present';
  } else if (beat === 1) {
    p.armR.shoulder = -88 * sw;
    p.armR.elbow = -6 - 12 * sw;
    p.armR.wrist = -8 * sw;
    p.armR.hand = 'point';
  } else {
    p.armR.shoulder = -74 * sw;
    p.armR.elbow = -22 - 36 * sw;
    p.armR.wrist = 18 * Math.sin((g / BEAT) * TAU) * sw;
    p.armR.hand = 'chop';
    p.armR.handRot = -16 * sw;
  }

  // Left arm: calm supporting gesture.
  p.armL.shoulder = 8 * sw + 3 * sine(f, 84, 0.9);
  p.armL.elbow = -8 - 10 * sw;
  p.armL.hand = 'relaxed';

  p.legL.hip = 1.2 * sine(f, 160);
  p.legR.hip = -1.2 * sine(f, 160);
  p.eyes = 'happy';
  p.mouth = mouthFromVoice(vf);
  return p;
};

/** excited_jump: crouch, spring launch, arms up with peace/fist, flared wings, squash. */
const poseJump = (f: number, D: number): SakoPose => {
  const p = restPose();
  const u = D > 1 ? (f * 100) / (D - 1) : 0;

  const rootY = track(
    u,
    [
      [0, 0],
      [12, 26],
      [20, 12],
      [30, -140],
      [36, -158],
      [46, -120],
      [56, -30],
      [60, 4],
      [64, 20],
      [72, 2],
      [80, 0],
      [86, -16],
      [92, 2],
      [100, 0],
    ],
    easeInOutSine,
  );
  const air = clamp01(-rootY / 150);
  const land = clamp01(pulse(u, 64, 2.6) + pulse(u, 92, 2.2));

  p.rootY = rootY;
  p.bodySY = 1 - 0.1 * land + 0.05 * air + 0.012 * sine(f, 40);
  p.bodySX = 1 + 0.07 * land - 0.03 * air;
  p.bodyRot = 4 * air * sine(f, 30, 0.4);

  // Wings flare wide in the air and flutter.
  p.wingL = 8 + 26 * air + 14 * sine(f, 15, 0.3) * (0.4 + 0.6 * air);
  p.wingR = -p.wingL;
  p.tail = 14 * sine(f, 28, 0.2) + 10 * air;

  // Arms: swing out on the crouch, throw up in the air.
  const arm = track(
    u,
    [
      [0, 4],
      [10, 28],
      [18, 14],
      [30, 140],
      [38, 156],
      [48, 128],
      [56, 58],
      [62, 24],
      [68, 10],
      [86, 18],
      [93, 8],
      [100, 4],
    ],
    easeOutCubic,
  );
  const elbow = track(
    u,
    [
      [0, -8],
      [10, -26],
      [18, -18],
      [30, 16],
      [40, 6],
      [52, -8],
      [60, -24],
      [68, -10],
      [100, -8],
    ],
    easeInOutSine,
  );
  p.armL.shoulder = arm;
  p.armR.shoulder = -arm;
  p.armL.elbow = elbow;
  p.armR.elbow = -elbow;
  const hand: HandName = air > 0.2 ? 'peace' : land > 0.25 ? 'fist' : 'relaxed';
  p.armL.hand = hand;
  p.armR.hand = hand;
  p.armL.handRot = 10 * air;
  p.armR.handRot = -10 * air;

  // Legs: deep knee bend on crouch and landing, tuck in the air.
  const knee = track(
    u,
    [
      [0, 0],
      [12, 36],
      [20, 22],
      [30, 26],
      [38, 34],
      [48, 20],
      [56, 10],
      [60, 22],
      [65, 38],
      [72, 10],
      [80, 0],
      [86, 14],
      [92, 4],
      [100, 0],
    ],
    easeInOutSine,
  );
  const hip = track(
    u,
    [
      [0, 0],
      [12, 16],
      [22, 8],
      [32, 16],
      [40, 22],
      [52, 12],
      [58, 8],
      [65, 18],
      [72, 6],
      [100, 0],
    ],
    easeInOutSine,
  );
  const ankle = -0.45 * knee;
  setLeg(p.legL, 3 + hip, knee, ankle);
  setLeg(p.legR, -0.9 * (3 + hip), -knee, -ankle);

  p.headRot = -3 * air + 2 * sine(f, 24);
  p.headY = -2 * air;
  p.eyes = air > 0.4 ? 'shocked' : 'happy';
  p.mouth = air > 0.2 ? 'talk_open' : 'grin';
  return p;
};

/** think: hand to chin, head tilted up, thoughtful eyes. */
const poseThink = (f: number): SakoPose => {
  const p = restPose();
  p.headRot = -(6 + 2 * sine(f, 110, 0.4));
  p.headY = -3 + 1.2 * sine(f, 90);
  p.bodyRot = -2 + 0.8 * sine(f, 140);
  p.rootY = 1.5 * sine(f, 150);
  p.wingL = 5 + 4 * sine(f, 100, 0.2);
  p.wingR = -(5 + 4 * sine(f, 100, 0.2));
  p.tail = 7 * sine(f, 120, 0.3);
  p.armR.shoulder = -14 + 2 * sine(f, 80);
  p.armR.elbow = 148 + 4 * sine(f, 60, 0.5);
  p.armR.wrist = -8;
  p.armR.hand = 'fist';
  p.armR.handRot = 20;
  p.armL.shoulder = 26 + 2 * sine(f, 90);
  p.armL.elbow = -72 + 3 * sine(f, 70, 1);
  p.eyes = 'smug';
  p.mouth = 'sad';
  return p;
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export const sakoPose = (
  preset: SakoPresetName,
  frame: number,
  options: SakoPoseOptions = {},
): SakoPose => {
  const {durationInFrames = 210, voiceFrame} = options;
  let p: SakoPose;
  switch (preset) {
    case 'talk_explain':
      p = poseTalk(frame, voiceFrame ?? frame);
      break;
    case 'walk':
      p = poseWalk(frame, false);
      break;
    case 'run':
      p = poseWalk(frame, true);
      break;
    case 'excited_jump':
      p = poseJump(frame, durationInFrames);
      break;
    case 'think':
      p = poseThink(frame);
      break;
    default:
      p = poseIdle(frame);
  }
  p.blink = Math.max(p.blink, autoBlink(frame));
  return p;
};

const lerpArm = (a: ArmPose, b: ArmPose, t: number): ArmPose => ({
  shoulder: lerp(a.shoulder, b.shoulder, t),
  elbow: lerp(a.elbow, b.elbow, t),
  wrist: lerp(a.wrist, b.wrist, t),
  hand: t < 0.5 ? a.hand : b.hand,
  handRot: lerp(a.handRot, b.handRot, t),
});

const lerpLeg = (a: LegPose, b: LegPose, t: number): LegPose => ({
  hip: lerp(a.hip, b.hip, t),
  knee: lerp(a.knee, b.knee, t),
  ankle: lerp(a.ankle, b.ankle, t),
  foot: lerp(a.foot, b.foot, t),
});

/** Blend two poses (used for smooth preset-to-preset transitions). */
export const blendPoses = (a: SakoPose, b: SakoPose, t: number): SakoPose => {
  const k = clamp01(t);
  const pick = <T,>(x: T, y: T): T => (k < 0.5 ? x : y);
  return {
    rootX: lerp(a.rootX, b.rootX, k),
    rootY: lerp(a.rootY, b.rootY, k),
    bodyRot: lerp(a.bodyRot, b.bodyRot, k),
    bodySX: lerp(a.bodySX, b.bodySX, k),
    bodySY: lerp(a.bodySY, b.bodySY, k),
    torsoRot: lerp(a.torsoRot, b.torsoRot, k),
    headRot: lerp(a.headRot, b.headRot, k),
    headY: lerp(a.headY, b.headY, k),
    wingL: lerp(a.wingL, b.wingL, k),
    wingR: lerp(a.wingR, b.wingR, k),
    tail: lerp(a.tail, b.tail, k),
    armL: lerpArm(a.armL, b.armL, k),
    armR: lerpArm(a.armR, b.armR, k),
    legL: lerpLeg(a.legL, b.legL, k),
    legR: lerpLeg(a.legR, b.legR, k),
    eyes: pick(a.eyes, b.eyes),
    blink: lerp(a.blink, b.blink, k),
    lookY: lerp(a.lookY, b.lookY, k),
    mouth: pick(a.mouth, b.mouth),
  };
};

export const blendEase = easeInOutCubic;
