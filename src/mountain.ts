import * as THREE from 'three';
import { addOutdoor } from './scenery/outdoor';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wettable } from './scenery/wetness';
import { addShadows } from './world';

const WIDTH = 26;
const CELL = 0.1; // size of one square of the height map
const PLACE = { x: -6, z: -6 }; // the far left corner of the floor
const TURN = -Math.PI / 4; // radians, to bring the front of the model to face the first view

/** How high the ground is at a place: 0 on the floor, more on the mountain. */
export type Ground = (x: number, z: number) => number;

/** Records the height of the model's top surface above every small square of the floor. */
function heightMap(model: THREE.Object3D): Ground {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const columns = Math.ceil((box.max.x - box.min.x) / CELL) + 1;
  const rows = Math.ceil((box.max.z - box.min.z) / CELL) + 1;
  const heights = new Float32Array(columns * rows);
  const raise = (column: number, row: number, y: number) => {
    const i = row * columns + column;
    if (y > heights[i]!) heights[i] = y;
  };

  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const position = child.geometry.getAttribute('position');
    const index = child.geometry.getIndex();
    const count = index ? index.count : position.count;
    for (let t = 0; t < count; t += 3) {
      corners.forEach((corner, k) => {
        corner.fromBufferAttribute(position, index ? index.getX(t + k) : t + k).applyMatrix4(child.matrixWorld);
        // From here x and z are counted in squares.
        corner.x = (corner.x - box.min.x) / CELL;
        corner.z = (corner.z - box.min.z) / CELL;
        raise(Math.round(corner.x), Math.round(corner.z), corner.y);
      });
      // Fill the squares that lie inside the triangle, seen from above.
      const [a, b, c] = corners;
      const area = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
      if (Math.abs(area) < 1e-9) continue;
      for (let row = Math.ceil(Math.min(a.z, b.z, c.z)); row <= Math.max(a.z, b.z, c.z); row++) {
        for (let column = Math.ceil(Math.min(a.x, b.x, c.x)); column <= Math.max(a.x, b.x, c.x); column++) {
          const u = ((b.z - c.z) * (column - c.x) + (c.x - b.x) * (row - c.z)) / area;
          const v = ((c.z - a.z) * (column - c.x) + (a.x - c.x) * (row - c.z)) / area;
          if (u >= 0 && v >= 0 && u + v <= 1) raise(column, row, u * a.y + v * b.y + (1 - u - v) * c.y);
        }
      }
    }
  });

  return (x, z) => {
    const column = Math.round((x - box.min.x) / CELL);
    const row = Math.round((z - box.min.z) / CELL);
    if (column < 0 || column >= columns || row < 0 || row >= rows) return 0;
    return heights[row * columns + column]!;
  };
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
  model.traverse((child) => {
    if (child instanceof THREE.Mesh) wettable(child.material as THREE.Material);
  });
  addShadows(model);
  addOutdoor(scene, model);
  return heightMap(model);
}
