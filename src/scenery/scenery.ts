import * as THREE from 'three';
import type { Ground } from '../mountain';
import { addLake, lakeBottom } from './lake';
import { addRocks, rockHeight } from './rocks';
import { inStream } from './waterfall';

/** The height of the ground everywhere: mountain, rocks, lake bottom or flat floor. */
export function withScenery(mountain: Ground): Ground {
  return (x, z) => Math.max(mountain(x, z), rockHeight(x, z)) || lakeBottom(x, z);
}

/** Flat, empty grass: where a small animal can run. */
export function isGrass(ground: Ground, x: number, z: number): boolean {
  return Math.abs(ground(x, z)) < 0.05 && !inStream(x, z);
}

export function addScenery(scene: THREE.Scene): void {
  addRocks(scene);
  addLake(scene);
}
