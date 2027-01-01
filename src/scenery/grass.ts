import * as THREE from 'three';
import { seeded } from './random';
import type { Ground } from '../mountain';
import { isGrass } from './scenery';
import { wettable } from './wetness';
import { createSwayingMaterial } from './wind';
import { addInZones } from './zones';

const SPACING = 0.24; // distance between tufts
const BLADES = 4; // in each tuft
const HEIGHT = 0.42;

/** A few thin blades. Their colour is a brightness: darker at the root, lighter at the tip. */
function createTuft(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i < BLADES; i++) {
    const turn = (i / BLADES) * Math.PI * 2 + 0.7;
    const x = Math.sin(turn) * 0.09;
    const z = Math.cos(turn) * 0.09;
    const width = [Math.cos(turn) * 0.03, -Math.sin(turn) * 0.03] as const;
    const height = HEIGHT * (0.7 + 0.3 * ((i * 7) % BLADES) / BLADES);
    const left = [x - width[0], 0, z - width[1]];
    const right = [x + width[0], 0, z + width[1]];
    const tip = [x * 2, height, z * 2];
    // Once from each side, so that both sides are lit the same.
    positions.push(...left, ...right, ...tip, ...right, ...left, ...tip);
    for (const bright of [0.85, 0.85, 1.45, 0.85, 0.85, 1.45]) colors.push(bright, bright, bright);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  // Lit like the floor under it.
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return geometry;
}

/**
 * Grass on the flat parts of the floor. It sways in the wind and bends away from a walking dragon.
 * Returns a function to call every frame, which keeps its colour like the floor.
 */
export function createGrass(scene: THREE.Scene, ground: Ground, floor: THREE.MeshLambertMaterial) {
  const places: THREE.Matrix4[] = [];
  const random = seeded(2);
  const size = new THREE.Vector3();
  const turn = new THREE.Quaternion(); // none: the wind is worked out in the world's directions
  for (let x = -19.6; x < 19.6; x += SPACING) {
    for (let z = -19.6; z < 19.6; z += SPACING) {
      const at = new THREE.Vector3(x + random() * SPACING * 0.8, 0, z + random() * SPACING * 0.8);
      if (!isGrass(ground, at.x, at.z)) continue;
      size.setScalar(0.7 + random() * 0.6);
      places.push(new THREE.Matrix4().compose(at, turn, size));
    }
  }

  const material = wettable(createSwayingMaterial(HEIGHT));
  // Broad patches of fresher and drier grass, and a little difference between tufts.
  const shade = new THREE.Color();
  addInZones(scene, createTuft(), material, places).forEach(({ mesh, index }, i) => {
    const x = places[i]!.elements[12]!;
    const z = places[i]!.elements[14]!;
    const dry = THREE.MathUtils.smoothstep(Math.sin(x * 0.37 + Math.sin(z * 0.23) * 2) * Math.sin(z * 0.31 - x * 0.11), 0.1, 0.8);
    const own = 0.85 + random() * 0.3;
    mesh.setColorAt(index, shade.setRGB(own * (1 + dry * 0.5), own * (1 + dry * 0.08), own * (1 - dry * 0.3)));
  });

  return (): void => {
    material.color.copy(floor.color); // darkens at night together with the floor
  };
}
