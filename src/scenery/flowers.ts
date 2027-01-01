import * as THREE from 'three';
import { seeded } from './random';
import type { Ground } from '../mountain';
import { isGrass } from './scenery';
import { wettable } from './wetness';
import { createSwayingMaterial } from './wind';
import { addInZones } from './zones';

const HEIGHT = 0.55;
const PATCHES = 90; // small groups of flowers
const IN_PATCH = 5;
const PETALS = ['#ff6f9c', '#ffffff', '#ffd23f', '#b07cff', '#ff5a4f'];

/** A stem with five petals around a yellow middle. */
function createFlower(petal: THREE.Color): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const triangle = (color: THREE.Color, a: number[], b: number[], c: number[]) => {
    // Once from each side, so that both sides are lit the same.
    positions.push(...a, ...b, ...c, ...b, ...a, ...c);
    for (let i = 0; i < 6; i++) colors.push(color.r, color.g, color.b);
  };
  const around = (angle: number, radius: number, y: number) => [Math.sin(angle) * radius, y, Math.cos(angle) * radius];

  triangle(new THREE.Color('#3f7f3a'), [-0.015, 0, 0], [0.015, 0, 0], [0, HEIGHT, 0]);
  const yellow = new THREE.Color('#ffb300');
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const center = [0, HEIGHT, 0];
    const tip = around(angle, 0.14, HEIGHT + 0.03);
    triangle(petal, center, around(angle - 0.55, 0.09, HEIGHT + 0.02), tip);
    triangle(petal, center, tip, around(angle + 0.55, 0.09, HEIGHT + 0.02));
    triangle(yellow, [0, HEIGHT + 0.045, 0], around(angle, 0.045, HEIGHT + 0.025), around(angle + Math.PI * 0.4, 0.045, HEIGHT + 0.025));
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return geometry;
}

/** Patches of flowers on the grass, one colour in each. They sway with the same wind, and can be eaten. */
export function addFlowers(scene: THREE.Scene, ground: Ground) {
  const places: THREE.Matrix4[][] = PETALS.map(() => []);
  const turn = new THREE.Quaternion(); // none: the wind is worked out in the world's directions
  const size = new THREE.Vector3();
  const random = seeded(1);
  const spread = (width: number) => (random() - 0.5) * width;
  for (let patch = 0; patch < PATCHES; patch++) {
    const x = spread(37);
    const z = spread(37);
    for (let i = 0; i < IN_PATCH; i++) {
      const at = new THREE.Vector3(x + spread(1.6), 0, z + spread(1.6));
      if (!isGrass(ground, at.x, at.z)) continue;
      size.setScalar(0.8 + random() * 0.4);
      places[patch % PETALS.length]!.push(new THREE.Matrix4().compose(at, turn, size));
    }
  }

  const material = wettable(createSwayingMaterial(HEIGHT));
  const spots = PETALS.map((color, kind) => addInZones(scene, createFlower(new THREE.Color(color)), material, places[kind]!));

  const eaten = new Set<THREE.Matrix4>();
  const gone = new THREE.Matrix4().makeScale(0, 0, 0);
  const spot = new THREE.Vector3();

  /** A flower that is still there, closer than `reach` (seen from above). */
  function find(from: THREE.Vector3, reach: number) {
    for (const [kind, flowers] of places.entries()) {
      const i = flowers.findIndex((place) => {
        spot.setFromMatrixPosition(place);
        return !eaten.has(place) && Math.hypot(spot.x - from.x, spot.z - from.z) < reach;
      });
      if (i >= 0) return { kind, i };
    }
    return undefined;
  }

  /** Takes a flower out of the grass. */
  function clear(kind: number, i: number): void {
    const { mesh, index } = spots[kind]![i]!;
    eaten.add(places[kind]![i]!);
    mesh.setMatrixAt(index, gone);
    mesh.instanceMatrix.needsUpdate = true;
  }

  const taken: string[] = []; // the names of the flowers that are gone, the same for all friends

  return {
    eaten: (): string[] => taken,

    /** Takes out the flowers that friends have eaten. */
    remove(names: string[]): void {
      for (const name of names) {
        if (taken.includes(name)) continue;
        const [kind, i] = name.split(':').map(Number) as [number, number];
        taken.push(name);
        clear(kind, i);
      }
    },

    near: (from: THREE.Vector3, reach: number): boolean => find(from, reach) !== undefined,

    /** Takes a flower out of the grass, and gives it back as something to chew. */
    pick(from: THREE.Vector3, reach: number): THREE.Object3D | undefined {
      const found = find(from, reach);
      if (!found) return undefined;
      const { mesh } = spots[found.kind]![found.i]!;
      taken.push(`${found.kind}:${found.i}`);
      clear(found.kind, found.i);
      // Held by the stem, just under the petals.
      const geometry = mesh.geometry.clone().translate(0, -HEIGHT * 0.7, 0);
      return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true }));
    },
  };
}

export type Flowers = ReturnType<typeof addFlowers>;
