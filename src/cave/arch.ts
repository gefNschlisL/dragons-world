import * as THREE from 'three';
import { surface } from '../scenery/textures';

const WIDTH = 2;
const HEIGHT = 2.6;

/** A way through: an opening of the given color with boulders around it, seen from +z. */
export function createArch(color: string): THREE.Group {
  const shape = new THREE.Shape()
    .moveTo(-WIDTH / 2, 0)
    .lineTo(WIDTH / 2, 0)
    .lineTo(WIDTH / 2, HEIGHT - WIDTH / 2)
    .absarc(0, HEIGHT - WIDTH / 2, WIDTH / 2, 0, Math.PI, false)
    .lineTo(-WIDTH / 2, 0);
  const opening = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color }));

  const stone = surface(new THREE.MeshStandardMaterial({ color: '#7a7674', roughness: 1, flatShading: true }), 'rock', 2, 2);
  const arch = new THREE.Group();
  arch.add(opening);
  // Boulders up the two sides and over the top.
  const spots: [number, number][] = [];
  for (const side of [-1, 1]) for (const y of [0.2, 0.9]) spots.push([side * (WIDTH / 2 + 0.2), y]);
  for (let i = 0; i <= 6; i++) {
    const angle = (i / 6) * Math.PI;
    spots.push([Math.cos(angle) * (WIDTH / 2 + 0.2), HEIGHT - WIDTH / 2 + Math.sin(angle) * (WIDTH / 2 + 0.2)]);
  }
  spots.forEach(([x, y], i) => {
    const boulder = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42 + (i % 3) * 0.06, 0), stone);
    boulder.position.set(x, y, 0.05);
    boulder.rotation.set(i, i * 2, i * 3);
    boulder.castShadow = boulder.receiveShadow = true;
    arch.add(boulder);
  });
  return arch;
}
