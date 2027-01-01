/**
 * Where the body parts are in each model file, in the model's own units:
 * x = side, y = up, z = forward. Both models face +z.
 */
export interface Joint {
  y: number;
  z: number;
}

/** 0 before `from`, 1 after `to`, smooth in between. Works in both directions. */
export function ramp(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

export interface LegShape {
  hip: Joint;
  knee: Joint;
  ankle: Joint;
  x: number; // distance of the leg from the middle
  area: (side: number, y: number, z: number) => number; // side = x measured towards this leg
}

export interface DragonShape {
  file: string;
  front: LegShape;
  back: LegShape;
  stride: number; // how far a paw travels to each side of its resting place
  lift: number; // how high a paw is raised
  headTurn: number; // how much the head moves, 1 = full
  rise: number; // how much the body stands up when it starts walking
  body: Joint;
  neck: Joint;
  head: Joint;
  tail: Joint[]; // three points
  headArea: (x: number, y: number, z: number) => number;
  neckArea: (x: number, y: number, z: number) => number;
  tailArea: (x: number, y: number, z: number) => number;
  tailSplit: [number, number, number, number]; // z range of each handover between tail bones
  mouth?: { y: number; z: number };
  eyelids?: {
    eyes: { x: number; y: number }[]; // center of each eye
    width: number; // half the width of an eye
    height: number; // half the height of an eye
    front: number; // the eyes are in front of this z
    color: string;
  };
  /** Points of the model that are not part of the body, and are not drawn. */
  leftover?: (x: number, y: number, z: number) => boolean;
  wings?: {
    root: { x: number; y: number; z: number }; // where a wing joins the body (x = from the middle)
    area: (side: number, y: number, z: number) => number; // side = x measured towards this wing
  };
}

export const waterDragon: DragonShape = {
  file: 'water_dragon.glb',
  front: {
    hip: { y: -0.17, z: 0.17 },
    knee: { y: -0.29, z: 0.12 },
    ankle: { y: -0.4, z: 0.22 },
    x: 0.12,
    area: (side, y, z) =>
      ramp(0.07, 0.13, z) * ramp(0.015, 0.05, side) * ramp(0.3, 0.25, side) * ramp(-0.15, -0.25, y),
  },
  back: {
    hip: { y: -0.24, z: -0.04 },
    knee: { y: -0.31, z: 0.06 },
    ankle: { y: -0.4, z: 0.0 },
    x: 0.2,
    area: (side, y, z) =>
      ramp(0.13, 0.07, z) *
      ramp(-0.17, -0.1, z) *
      ramp(0.06, 0.11, side) *
      ramp(0.33, 0.28, side) *
      ramp(-0.19, -0.28, y),
  },
  stride: 0.06,
  lift: 0.045,
  headTurn: 0.5,
  rise: 0.045, // this model is sitting, so it gets up to walk
  body: { y: -0.2, z: 0 },
  neck: { y: -0.08, z: 0.08 },
  head: { y: 0.04, z: 0.1 },
  tail: [
    { y: -0.35, z: -0.14 },
    { y: -0.36, z: -0.27 },
    { y: -0.32, z: -0.39 },
  ],
  // The wings stay with the body, so the head only takes the middle unless high up.
  headArea: (x, y) => ramp(-0.05, 0.05, y) * Math.max(ramp(0.27, 0.21, Math.abs(x)), ramp(0.1, 0.16, y)),
  neckArea: (x, y, z) => ramp(-0.14, -0.04, y) * ramp(0.16, 0.1, Math.abs(x)) * ramp(-0.08, 0.02, z),
  tailArea: (x, y, z) => ramp(-0.12, -0.2, z) * ramp(0.16, 0.11, Math.abs(x)) * ramp(-0.12, -0.2, y),
  tailSplit: [-0.23, -0.3, -0.35, -0.42],
  mouth: { y: 0.078, z: 0.43 },
  eyelids: {
    eyes: [
      { x: -0.187, y: 0.172 },
      { x: 0.145, y: 0.172 },
    ],
    width: 0.056,
    height: 0.06,
    front: 0.22,
    color: 'rgb(62, 176, 222)',
  },
  // The file has a third, small wing beside the front leg, which is not part of the dragon.
  leftover: (x, y, z) => y > -0.31 && y < 0.01 && z > 0.06 && x > (z > 0.16 ? 0.18 : 0.215),
  wings: {
    root: { x: 0.17, y: -0.03, z: -0.03 },
    area: (side, y, z) =>
      ramp(0.17, 0.25, side) * ramp(0.17, 0.13, y) * ramp(-0.25, -0.2, y) * ramp(0.09, 0.03, z),
  },
};
