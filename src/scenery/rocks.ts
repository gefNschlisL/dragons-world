import * as THREE from 'three';
import { addOutdoor } from './outdoor';
import { addShadows } from '../world';
import { wettable } from './wetness';
import { surface } from './textures';

// x, z, radius, height
const ROCKS = [
  [3, 13, 1.1, 0.8], [14, 3, 1.3, 0.9], [16, -2, 0.8, 0.5], [-3, 15, 0.7, 0.5],
  [6, 16, 0.9, 0.7], [15, 13, 1.2, 1], [17, 10, 0.7, 0.5], [11, 1, 0.6, 0.45],
  [-17, 5, 1.2, 0.9], [1, 8, 0.6, 0.4], [17, -16, 1.4, 1.1], [8, -17, 0.9, 0.6],
] as const;

/** How high the rocks are at a spot: 0 where there is none. */
export function rockHeight(x: number, z: number): number {
  let top = 0;
  for (const [cx, cz, radius, height] of ROCKS) {
    const out = Math.hypot(x - cx, z - cz) / radius;
    if (out < 1) top = Math.max(top, height * Math.sqrt(1 - out * out));
  }
  return top;
}

export function addRocks(scene: THREE.Scene): void {
  const material = wettable(surface(new THREE.MeshStandardMaterial({ color: '#a4a7ad', roughness: 0.9, flatShading: true }), 'rock', 2));
  for (const [x, z, radius, height] of ROCKS) {
    const geometry = new THREE.IcosahedronGeometry(1, 1);
    const points = geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      // Bumps that depend only on the place, so that shared corners stay together.
      const bump = 1 + 0.12 * Math.sin(points.getX(i) * 7 + points.getY(i) * 13 + points.getZ(i) * 17 + x);
      points.setXYZ(i, points.getX(i) * bump, points.getY(i) * bump, points.getZ(i) * bump);
    }
    geometry.computeVertexNormals();
    const rock = new THREE.Mesh(geometry, material);
    rock.scale.set(radius, height, radius);
    rock.position.set(x, 0, z);
    addShadows(rock);
    addOutdoor(scene, rock);
  }
}
