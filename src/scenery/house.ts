import * as THREE from 'three';
import { addShadows } from '../world';

const HOUSE = { x: -13, z: 12 };
const HALF = 2; // half the width and depth
const WALL = 2.6; // wall height
const ROOF = 1.6; // roof height
const THICK = 0.2;
const BODY = 0.4; // how close to a wall the dragon can come

// The three walls: centre and size, seen from above. The front (+z) is open.
const WALLS = [
  { x: -HALF, z: 0, width: THICK, depth: HALF * 2 },
  { x: HALF, z: 0, width: THICK, depth: HALF * 2 },
  { x: 0, z: -HALF, width: HALF * 2, depth: THICK },
];

/** Is there a wall (or, up high, the roof) at this spot? */
export function houseBlocks(x: number, z: number, y: number): boolean {
  if (y > WALL + ROOF) return false; // flying over it
  const dx = x - HOUSE.x;
  const dz = z - HOUSE.z;
  if (y > WALL - 1) return Math.abs(dx) < HALF + BODY && Math.abs(dz) < HALF + BODY;
  return WALLS.some((w) => Math.abs(dx - w.x) < w.width / 2 + BODY && Math.abs(dz - w.z) < w.depth / 2 + BODY);
}

/** The whole plot of the house, inside included. */
export function onHousePlot(x: number, z: number): boolean {
  return Math.abs(x - HOUSE.x) < HALF + 1 && Math.abs(z - HOUSE.z) < HALF + 1;
}

export function addHouse(scene: THREE.Scene): void {
  const house = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#d9a86c', roughness: 0.8 });
  const tiles = new THREE.MeshStandardMaterial({ color: '#c4473a', roughness: 0.7, flatShading: true });
  const straw = new THREE.MeshStandardMaterial({ color: '#e3c65a', roughness: 1 });

  for (const w of WALLS) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w.width, WALL, w.depth), wood);
    wall.position.set(w.x, WALL / 2, w.z);
    house.add(wall);
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(HALF * 1.6, ROOF, 4), tiles);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = WALL + ROOF / 2;
  const bed = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.08, 24), straw);
  bed.position.set(0, 0.04, -0.5);
  house.add(roof, bed);

  house.position.set(HOUSE.x, 0, HOUSE.z);
  addShadows(house);
  scene.add(house);
}
