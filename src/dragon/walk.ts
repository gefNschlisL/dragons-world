import * as THREE from 'three';
import type { Leg, Rig } from './rig';

const STANCE = 0.62; // part of the step in which the paw is on the floor
/** Distance (model units) the body advances in one full step cycle. */
export const cycleLength = (stride: number) => (stride * 2) / STANCE;

// Natural four-leg walking order: back left, front left, back right, front right.
const offset = (leg: Leg) => (leg.side < 0 ? 0 : 0.5) + (leg.front ? 0.25 : 0);

const angle = (dz: number, dy: number) => Math.atan2(dz, dy);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Bends the leg so that the paw reaches the target (two-bone inverse kinematics). */
function placePaw(leg: Leg, targetZ: number, targetY: number): void {
  const { hip, knee, ankle } = leg;
  const upperLength = Math.hypot(knee.z - hip.z, knee.y - hip.y);
  const lowerLength = Math.hypot(ankle.z - knee.z, ankle.y - knee.y);
  const reach = THREE.MathUtils.clamp(
    Math.hypot(targetZ - hip.z, targetY - hip.y),
    Math.abs(upperLength - lowerLength) + 0.01,
    upperLength + lowerLength - 0.01,
  );
  const restUpper = angle(knee.z - hip.z, knee.y - hip.y);
  const bendSide = Math.sign(wrap(restUpper - angle(ankle.z - hip.z, ankle.y - hip.y)));
  const inner = Math.acos(
    (upperLength ** 2 + reach ** 2 - lowerLength ** 2) / (2 * upperLength * reach),
  );
  const upper = angle(targetZ - hip.z, targetY - hip.y) + bendSide * inner;
  const kneeZ = hip.z + Math.sin(upper) * upperLength;
  const kneeY = hip.y + Math.cos(upper) * upperLength;
  const lower = angle(targetZ - kneeZ, targetY - kneeY);

  const upperTurn = wrap(upper - restUpper);
  const lowerTurn = wrap(lower - angle(ankle.z - knee.z, ankle.y - knee.y));
  leg.upper.rotation.x = upperTurn;
  leg.lower.rotation.x = lowerTurn - upperTurn;
  leg.foot.rotation.x = -lowerTurn; // the paw stays flat
}

export interface WalkState {
  cycle: number; // position in the step cycle
  strength: number; // 0 = standing, 1 = full walk
  time: number;
  turn: number; // smoothed turning, -1..1
  air: number; // 0 = on the floor, 1 = flying
  jump: number; // 0 = not jumping, 1 = at the top of a jump
  crouch: number; // 0 = upright, 1 = lying in wait: chest down, back end up
  curl: number; // 0 = awake, 1 = curled up asleep
  feet: number[]; // for each leg: how far the ground under it is above or below the body (model units)
}

export function animateWalk(rig: Rig, state: WalkState): void {
  const { cycle, strength, time, turn, air, jump, crouch, curl } = state;
  const pitch = 0.5 * crouch;
  const { stride, lift: height, body, headTurn, rise } = rig.shape;
  const size = stride / 1.1; // body movements grow with the size of the model
  const beat = cycle * Math.PI * 2;
  const bob = (Math.cos(beat * 2) * 0.14 * strength + Math.sin(time * 2) * 0.05) * size;

  rig.body.position.y = body.y + (rise - 0.12 * size) * strength + rise * air + bob + 0.02 * crouch; // a touch higher, so the hind legs straighten
  rig.body.position.y -= 0.09 * curl; // lying down: the legs fold under it
  rig.body.rotation.z = Math.sin(beat) * 0.035 * strength;
  rig.body.rotation.x = pitch;

  for (const [i, leg] of rig.legs.entries()) {
    const step = (cycle + offset(leg)) % 1;
    let along: number;
    let lift = 0;
    if (step < STANCE) {
      along = stride - (step / STANCE) * stride * 2; // paw on the floor, moving back
    } else {
      const swing = (step - STANCE) / (1 - STANCE);
      along = -stride * Math.cos(swing * Math.PI); // paw in the air, moving forward
      lift = Math.sin(swing * Math.PI) * height;
    }
    // Ground above the paw: the leg folds up. Ground below it: the whole leg reaches down.
    const ground = state.feet[i]! * (1 - jump);
    leg.upper.position.y = leg.hip.y - body.y + Math.min(0, ground);
    const drop = rig.body.position.y - body.y - Math.max(0, ground);
    // In the air the legs paddle slowly, one after the other.
    const paddle = time * 5 + offset(leg) * Math.PI * 2;
    let z = leg.ankle.z + along * strength + Math.sin(paddle) * stride * 0.8 * air; // in the air the legs fold up under the body
    let y = leg.ankle.y + lift * strength + height * (0.8 + Math.cos(paddle) * 0.5) * air - drop;
    // Jumping: the front legs tuck in, the back legs stretch out behind.
    const length = Math.hypot(leg.knee.z - leg.hip.z, leg.knee.y - leg.hip.y) + Math.hypot(leg.ankle.z - leg.knee.z, leg.ankle.y - leg.knee.y);
    const poseZ = leg.hip.z + length * (leg.front ? 0.3 : -0.85);
    const poseY = leg.hip.y - length * (leg.front ? 0.3 : 0.52);
    z = THREE.MathUtils.lerp(z, poseZ, jump);
    y = THREE.MathUtils.lerp(y, poseY, jump);
    // Lying in wait: the hind paws reach a little back.
    if (!leg.front) z -= stride * 0.5 * crouch;
    // The legs hang from the leaning body, so turn the target the other way to keep the paw in place.
    const dz = z - body.z;
    const dy = y - body.y;
    placePaw(leg, body.z + dz * Math.cos(pitch) - dy * Math.sin(pitch), body.y + dy * Math.cos(pitch) + dz * Math.sin(pitch));
    leg.foot.rotation.x -= pitch;
    leg.foot.rotation.x += (lift / height) * 0.35 * strength;
  }

  const nod = Math.sin(beat * 2 + 1) * 0.04 * strength + Math.sin(time * 2) * 0.015;
  rig.neck.rotation.x = nod * headTurn;
  rig.neck.rotation.y = turn * 0.3 * headTurn;
  rig.head.rotation.x = -nod * 0.8 * headTurn - jump * 0.35 - pitch * 0.9; // eyes on the prey, and up to growl
  rig.head.rotation.y = (turn * 0.3 + Math.sin(time * 0.7) * 0.08 * (1 - strength)) * headTurn;

  // Curled up: the head rests low and to one side.
  rig.neck.rotation.y += curl * 0.45;
  rig.head.rotation.x += curl * 0.4;
  rig.head.rotation.y += curl * 0.45;
  rig.head.rotation.z = curl * 0.25;

  for (const wing of rig.wings) {
    wing.bone.rotation.z = wing.side * Math.sin(time * 9) * 0.55 * air;
  }

  rig.tail.forEach((bone, i) => {
    bone.rotation.y =
      Math.sin(beat - i * 0.9) * 0.16 * strength +
      Math.sin(time * 1.6 - i * 0.9) * 0.08 * (1 - strength) +
      Math.sin(time * 4 - i * 0.9) * 0.28 * air +
      turn * 0.2 -
      curl * 0.7; // wrapped around, towards the head
  });
}
