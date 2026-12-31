import * as THREE from 'three';
import { createArch } from './arch';
import { createCrystals } from './crystals';

export const RADIUS = 9;

/** A steady "random" number from 0 to 1, so the cave looks the same every time. */
const random = (n: number): number => THREE.MathUtils.euclideanModulo(Math.sin(n * 91.7) * 4375.85, 1);

/** The rough rock dome. Only its inside is drawn, so the camera can look in from outside. */
function createWalls(): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(RADIUS + 0.6, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const position = geometry.getAttribute('position');
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    // Points at the same place must move alike, or the rock would tear.
    const rough = 1 + (random(Math.round(point.x * 10) + Math.round(point.y * 10) * 57 + Math.round(point.z * 10) * 131) - 0.4) * 0.18;
    position.setXYZ(i, point.x * rough, point.y * rough * 0.75, point.z * rough);
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: '#4d423b', roughness: 1, flatShading: true, side: THREE.BackSide });
  return new THREE.Mesh(geometry, material);
}

/** The inside of the cave, around (0, 0, 0). The way out is on the +z side. */
export function createRoom() {
  const room = new THREE.Group();
  room.add(createWalls());

  // Beyond the walls there is only darkness, which also hides the sky.
  room.add(new THREE.Mesh(new THREE.SphereGeometry(60), new THREE.MeshBasicMaterial({ color: '#050405', side: THREE.BackSide })));

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(RADIUS + 1.5, 40),
    new THREE.MeshStandardMaterial({ color: '#5a4c40', roughness: 1 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  room.add(floor);

  const stone = new THREE.MeshStandardMaterial({ color: '#6a5d52', roughness: 1, flatShading: true });
  for (let i = 0; i < 22; i++) {
    const angle = (i / 22) * Math.PI * 2;
    if (Math.cos(angle) > 0.75) continue; // leaves the way out free
    const height = 0.6 + random(i) * 1.6;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.25 + random(i + 40) * 0.3, height, 7), stone);
    const far = RADIUS - 0.4 - random(i + 80) * 0.6;
    spike.position.set(Math.sin(angle) * far, height / 2, Math.cos(angle) * far);
    spike.castShadow = spike.receiveShadow = true;
    room.add(spike);
  }

  // Four bunches of crystals, along the far side.
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI * (0.62 + i * 0.25);
    const cluster = createCrystals(i % 2 ? 'purple' : 'blue');
    cluster.position.set(Math.sin(angle) * (RADIUS - 1.8), 0, Math.cos(angle) * (RADIUS - 1.8));
    cluster.rotation.y = random(i + 7) * 1.2 - 0.6;
    cluster.scale.setScalar(0.85 + random(i + 3) * 0.45);
    room.add(cluster);
  }

  const exit = createArch('#bfe0ff');
  exit.position.z = RADIUS - 0.6;
  exit.rotation.y = Math.PI;
  room.add(exit);
  return room;
}
