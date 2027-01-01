import * as THREE from 'three';
import { wettable } from '../scenery/wetness';
import { createArch } from './arch';
import { createCrystals } from './crystals';
import { createMonster } from './monster';
import { surface } from '../scenery/textures';

export const RADIUS = 9;

/** Something that stands on the floor of the cave, as a circle seen from above. */
export interface Solid {
  x: number;
  z: number;
  radius: number;
  height: number;
}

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
  const material = wettable(surface(new THREE.MeshStandardMaterial({ color: '#6a5a50', roughness: 1, flatShading: true, side: THREE.BackSide }), 'rock', 8, 3, 6));
  return new THREE.Mesh(geometry, material);
}

/** The inside of the cave, around (0, 0, 0). The way out is on the +z side. */
export function createRoom(onRoar: () => void) {
  const room = new THREE.Group();
  const solids: Solid[] = [];
  room.add(createWalls());

  // Beyond the walls there is only darkness, which also hides the sky.
  room.add(new THREE.Mesh(new THREE.SphereGeometry(60), new THREE.MeshBasicMaterial({ color: '#050405', side: THREE.BackSide })));

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(RADIUS + 1.5, 40),
    wettable(surface(new THREE.MeshStandardMaterial({ color: '#766452', roughness: 1 }), 'ground', 4)),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  room.add(floor);

  const stone = wettable(surface(new THREE.MeshStandardMaterial({ color: '#87776a', roughness: 1, flatShading: true }), 'rock', 2, 2));
  for (let i = 0; i < 22; i++) {
    const angle = (i / 22) * Math.PI * 2;
    if (Math.cos(angle) > 0.75) continue; // leaves the way out free
    const height = 0.6 + random(i) * 1.6;
    const radius = 0.25 + random(i + 40) * 0.3;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 7), stone);
    const far = RADIUS - 0.4 - random(i + 80) * 0.6;
    spike.position.set(Math.sin(angle) * far, height / 2, Math.cos(angle) * far);
    spike.castShadow = spike.receiveShadow = true;
    solids.push({ x: spike.position.x, z: spike.position.z, radius, height });
    room.add(spike);
  }

  // Four bunches of crystals, along the far side.
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI * (0.62 + i * 0.25);
    const cluster = createCrystals(i % 2 ? 'purple' : 'blue');
    cluster.position.set(Math.sin(angle) * (RADIUS - 1.8), 0, Math.cos(angle) * (RADIUS - 1.8));
    cluster.rotation.y = random(i + 7) * 1.2 - 0.6;
    cluster.scale.setScalar(0.85 + random(i + 3) * 0.45);
    const size = cluster.scale.x;
    solids.push({ x: cluster.position.x, z: cluster.position.z, radius: 0.8 * size, height: 2.3 * size });
    room.add(cluster);
  }

  const exit = createArch('#bfe0ff');
  exit.position.z = RADIUS - 0.6;
  exit.rotation.y = Math.PI;
  room.add(exit);

  const { monster, size, watch, hit, state, adopt } = createMonster(onRoar);
  monster.position.set(0, 0, -3.5); // opposite the way in
  const where = { x: 0, z: -3.5, radius: size, height: 3 };
  solids.push(where);
  room.add(monster);
  /** The monster walks, so its place among the solid things goes with it. */
  const settle = (): void => {
    where.x = monster.position.x;
    where.z = monster.position.z;
  };
  const follow = (x: number, z: number, height: number): boolean => {
    const attacking = watch(x, z, height);
    settle();
    return attacking;
  };
  return {
    room,
    solids,
    watch: follow,
    hit,
    state,
    adopt: (...args: Parameters<typeof adopt>): void => {
      adopt(...args);
      settle();
    },
  };
}
