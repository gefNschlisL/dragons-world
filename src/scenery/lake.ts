import * as THREE from 'three';

export const LAKE = { x: 11, z: -9, radius: 4.5, depth: 0.5 };
const SLOPE = 1.2; // width of the sloping shore

/** How far the bottom is below the floor: 0 outside the lake. */
export function lakeBottom(x: number, z: number): number {
  const inside = LAKE.radius - Math.hypot(x - LAKE.x, z - LAKE.z);
  return inside > 0 ? -LAKE.depth * Math.min(1, inside / SLOPE) : 0;
}

export function addLake(scene: THREE.Scene): void {
  const { x, z, radius, depth } = LAKE;
  const profile = [
    new THREE.Vector2(0, -depth),
    new THREE.Vector2(radius - SLOPE, -depth),
    new THREE.Vector2(radius, 0),
  ];
  const bed = new THREE.Mesh(
    new THREE.LatheGeometry(profile, 64),
    new THREE.MeshLambertMaterial({ color: '#b9a36b', side: THREE.DoubleSide }),
  );
  bed.position.set(x, 0, z);
  bed.receiveShadow = true;

  const water = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 64),
    new THREE.MeshStandardMaterial({ color: '#2f8fd8', roughness: 0.15, transparent: true, opacity: 0.65, depthWrite: false }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(x, -0.06, z);
  water.receiveShadow = true;
  scene.add(bed, water);
}
