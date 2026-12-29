import React from 'react';
import {Img, staticFile, useCurrentFrame} from 'remotion';
import {RIG, RIG_LAYOUT, type RigKey} from '../animations/rigMeta';
import {
  sakoPose,
  type SakoPose,
  type SakoPresetName,
} from '../animations/sakoPresets';

// Sako — 60 fps hierarchical 2D skeletal rig.
// Parent bones are nested <div> boxes that rotate around their joint pivot
// (transformOrigin: 0 0 at the joint). Child bones sit at the joint offset
// inside the parent, so they inherit every rotation of the chain:
//   Hips -> Torso -> {Head -> Eyes/Mouth, Arm -> Forearm -> Hand}
//   Hips -> {Wings, Tail, Leg -> Shin -> Foot}
// Parts are transparent PNGs cut from the modular sheets by tools/slice_rig.py.

export type SakoRigProps = {
  /** Procedural preset: idle, talk_explain, walk, run, excited_jump, think. */
  preset?: SakoPresetName;
  /** Optional ready pose (overrides the preset; used for preset blending). */
  pose?: SakoPose;
  /** Total rig height in render pixels. Default 660. */
  size?: number;
  /** Length of the scene in frames (used by excited_jump). */
  durationInFrames?: number;
  /** Frame used to read the voice loudness for lip-sync. Default = scene frame. */
  voiceFrame?: number;
};

const handKey = (h: string) => `hand_${h}` as RigKey;
const eyeKey = (e: string) => `eye_${e}` as RigKey;
const mouthKey = (m: string) => `mouth_${m}` as RigKey;

const Bone: React.FC<{
  x: number;
  y: number;
  rot?: number;
  z?: number;
  S: number;
  children?: React.ReactNode;
}> = ({x, y, rot = 0, z, S, children}) => (
  <div
    style={{
      position: 'absolute',
      left: x * S,
      top: y * S,
      width: 0,
      height: 0,
      transformOrigin: '0 0',
      transform: rot !== 0 ? `rotate(${rot}deg)` : undefined,
      zIndex: z,
    }}
  >
    {children}
  </div>
);

const PartImg: React.FC<{
  part: RigKey;
  S: number;
  scale?: number;
  rot?: number;
  lookY?: number;
  squash?: number;
}> = ({part, S, scale = 1, rot = 0, lookY = 0, squash = 1}) => {
  const d = RIG[part];
  const s = S * scale;
  const ox = d.pivot[0] * s;
  const oy = d.pivot[1] * s;
  const tf: string[] = [];
  if (lookY !== 0) {
    tf.push(`translateY(${lookY * S}px)`);
  }
  if (rot !== 0) {
    tf.push(`rotate(${rot}deg)`);
  }
  if (squash !== 1) {
    tf.push(`scaleY(${squash})`);
  }
  return (
    <Img
      src={staticFile(`sako-rig/${d.src}`)}
      style={{
        position: 'absolute',
        left: -ox,
        top: -oy,
        width: d.w * s,
        height: d.h * s,
        transformOrigin: `${ox}px ${oy}px`,
        transform: tf.length ? tf.join(' ') : undefined,
        userSelect: 'none',
        pointerEvents: 'none',
      }}
    />
  );
};

const HandImg: React.FC<{hand: string; handRot: number; S: number}> = ({
  hand,
  handRot,
  S,
}) => {
  const key = handKey(hand);
  const d = RIG[key];
  const scale = RIG_LAYOUT.hand_len / Math.max(d.w, d.h);
  return <PartImg part={key} S={S} scale={scale} rot={handRot} />;
};

export const SakoRig: React.FC<SakoRigProps> = ({
  preset = 'idle',
  pose,
  size = 660,
  durationInFrames,
  voiceFrame,
}) => {
  const frame = useCurrentFrame();
  const p = pose ?? sakoPose(preset, frame, {durationInFrames, voiceFrame});
  const L = RIG_LAYOUT;
  const S = size / L.canvas[1];
  const rx = L.root[0] + p.rootX;
  const ry = L.root[1] + p.rootY;

  return (
    <div
      style={{
        position: 'relative',
        width: L.canvas[0] * S,
        height: L.canvas[1] * S,
        flexShrink: 0,
        filter:
          'drop-shadow(0 14px 26px rgba(0, 0, 0, 0.55)) drop-shadow(0 0 26px rgba(34, 211, 238, 0.35))',
      }}
    >
      {/* Hips / torso root: centre of gravity, breathing and body rotation */}
      <div
        style={{
          position: 'absolute',
          left: rx * S,
          top: ry * S,
          width: 0,
          height: 0,
          transformOrigin: '0 0',
          transform: `rotate(${p.bodyRot}deg) scale(${p.bodySX}, ${p.bodySY})`,
        }}
      >
        {/* Wings and tail: behind the torso */}
        <Bone x={L.attach.wing_l[0]} y={L.attach.wing_l[1]} rot={p.wingL} z={1} S={S}>
          <PartImg part="wing_left" S={S} />
        </Bone>
        <Bone x={L.attach.wing_r[0]} y={L.attach.wing_r[1]} rot={p.wingR} z={1} S={S}>
          <PartImg part="wing_right" S={S} />
        </Bone>
        <Bone x={L.attach.tail[0]} y={L.attach.tail[1]} rot={p.tail} z={2} S={S}>
          <PartImg part="tail" S={S} />
        </Bone>

        {/* Legs: Hip -> Knee -> Ankle -> Foot */}
        <Bone x={L.attach.leg_l[0]} y={L.attach.leg_l[1]} rot={p.legL.hip} z={3} S={S}>
          <PartImg part="thigh_left" S={S} />
          <Bone x={L.knee_l[0]} y={L.knee_l[1]} rot={p.legL.knee} S={S}>
            <PartImg part="shin_left" S={S} />
            <Bone x={L.ankle_l[0]} y={L.ankle_l[1]} rot={p.legL.ankle} S={S}>
              <PartImg part="foot_left" S={S} rot={p.legL.foot} />
            </Bone>
          </Bone>
        </Bone>
        <Bone x={L.attach.leg_r[0]} y={L.attach.leg_r[1]} rot={p.legR.hip} z={3} S={S}>
          <PartImg part="thigh_right" S={S} />
          <Bone x={L.knee_r[0]} y={L.knee_r[1]} rot={p.legR.knee} S={S}>
            <PartImg part="shin_right" S={S} />
            <Bone x={L.ankle_r[0]} y={L.ankle_r[1]} rot={p.legR.ankle} S={S}>
              <PartImg part="foot_right" S={S} rot={p.legR.foot} />
            </Bone>
          </Bone>
        </Bone>

        {/* Torso with the S mark; arms and head are its children */}
        <Bone x={0} y={0} rot={p.torsoRot} z={5} S={S}>
          <PartImg part="torso" S={S} />

          {/* Left arm: Shoulder -> Elbow -> Wrist -> Hand */}
          <Bone x={L.attach.arm_l[0]} y={L.attach.arm_l[1]} rot={p.armL.shoulder} z={8} S={S}>
            <PartImg part="upper_arm_left" S={S} />
            <Bone x={L.elbow_l[0]} y={L.elbow_l[1]} rot={p.armL.elbow} S={S}>
              <PartImg part="forearm_left" S={S} />
              <Bone x={L.wrist_l[0]} y={L.wrist_l[1]} rot={p.armL.wrist} S={S}>
                <HandImg hand={p.armL.hand} handRot={p.armL.handRot} S={S} />
              </Bone>
            </Bone>
          </Bone>

          {/* Right arm: Shoulder -> Elbow -> Wrist -> Hand */}
          <Bone x={L.attach.arm_r[0]} y={L.attach.arm_r[1]} rot={p.armR.shoulder} z={8} S={S}>
            <PartImg part="upper_arm_right" S={S} />
            <Bone x={L.elbow_r[0]} y={L.elbow_r[1]} rot={p.armR.elbow} S={S}>
              <PartImg part="forearm_right" S={S} />
              <Bone x={L.wrist_r[0]} y={L.wrist_r[1]} rot={p.armR.wrist} S={S}>
                <HandImg hand={p.armR.hand} handRot={p.armR.handRot} S={S} />
              </Bone>
            </Bone>
          </Bone>

          {/* Head with swappable eyes and mouth */}
          <Bone
            x={L.attach.head[0]}
            y={L.attach.head[1] + p.headY}
            rot={p.headRot}
            z={9}
            S={S}
          >
            <PartImg part="head_blank" S={S} />
            <Bone x={L.eye_center[0]} y={L.eye_center[1]} S={S}>
              <PartImg
                part={eyeKey(p.eyes)}
                S={S}
                scale={L.eye_scale}
                lookY={p.lookY}
                squash={1 - 0.88 * p.blink}
              />
            </Bone>
            <Bone x={L.mouth_center[0]} y={L.mouth_center[1]} S={S}>
              <PartImg part={mouthKey(p.mouth)} S={S} scale={L.mouth_scale} />
            </Bone>
          </Bone>
        </Bone>
      </div>
    </div>
  );
};
