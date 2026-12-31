import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const WIDTH = 26;
const CELL = 0.35; // size of one square of the height map
const BODY = 0.4; // how far around its middle a dragon feels the rock
const PLACE = { x: -6, z: -6 }; // the far left corner of the floor
const TURN = -Math.PI / 4; // radians, to bring the front of the model to face the first view

/** How high the ground is at a place: 0 on the floor, more on the mountain. */
export type Ground = (x: number, z: number) => number;

/** Remembers the highest point of the model above every small square of the floor. */
function heightMap(model: THREE.Object3D): Ground {
  const heights = new Map<string, number>();
  const key = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  const point = new THREE.Vector3();
  model.updateMatrixWorld(true);
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const position = child.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(child.matrixWorld);
      const cell = key(point.x, point.z);
      heights.set(cell, Math.max(point.y, heights.get(cell) ?? 0));
    }
  });
  const around = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]] as const;
  return (x, z) => Math.max(...around.map(([dx, dz]) => heights.get(key(x + dx * BODY, z + dz * BODY)) ?? 0));
}

/** Loads the mountain, sizes it, and stands it on the floor. */
export async function addMountain(scene: THREE.Scene): Promise<Ground> {
  const { scene: model } = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/mountain.glb`);
  model.rotation.y = TURN;
  const size = new THREE.Box3().setFromObject(model, true).getSize(new THREE.Vector3());
  model.scale.multiplyScalar(WIDTH / Math.max(size.x, size.z));
  const box = new THREE.Box3().setFromObject(model, true); // true: measure the real points
  const center = box.getCenter(new THREE.Vector3());
  model.position.set(PLACE.x - center.x, -box.min.y, PLACE.z - center.z);
  // With no surroundings to reflect, a metallic surface looks grey and dull.
  model.traverse((child) => {
    if (child instanceof THREE.Mesh) (child.material as THREE.MeshStandardMaterial).metalness = 0;
  });
  scene.add(model);
  return heightMap(model);
}
