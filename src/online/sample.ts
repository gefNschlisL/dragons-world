import type { Pose } from './connection';

const CENTER = { x: 9, z: 12 }; // just in front of where the game begins
const RADIUS = 3;
const SPEED = 1.2; // units a second

/** A pretend friend that walks in circles, to see what playing together looks like. */
export function createSample() {
  let angle = 0;

  return function walk(dt: number): Pose {
    angle += (SPEED / RADIUS) * dt;
    return {
      x: CENTER.x + Math.cos(angle) * RADIUS,
      y: 0,
      z: CENTER.z + Math.sin(angle) * RADIUS,
      rx: 0,
      ry: Math.atan2(-Math.sin(angle), Math.cos(angle)), // looks where it goes
      rz: 0,
      flying: false,
    };
  };
}
