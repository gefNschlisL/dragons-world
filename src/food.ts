import * as THREE from 'three';
import type { Ground } from './mountain';
import { addShadows } from './world';

const COUNT = 15; // how many pieces are on the floor at any time
const AREA = 18; // food appears between -AREA and +AREA
const EAT_DISTANCE = 1;
const RETURN_AFTER = 20; // seconds until an eaten piece comes back

/** Whoever can eat: it has a place in the world, and takes the food into its mouth. */
export interface Eater {
  object: THREE.Object3D;
  chew: (food: THREE.Object3D) => void;
}

/** A piece of meat on a bone, built from simple shapes. */
function createPiece(): THREE.Group {
  const meat = new THREE.MeshStandardMaterial({ color: '#b5523b', roughness: 0.6 });
  const bone = new THREE.MeshStandardMaterial({ color: '#f4ead5', roughness: 0.8 });
  const piece = new THREE.Group();

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), meat);
  body.scale.set(1.3, 1, 1);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.45, 8), bone);
  stick.rotation.z = Math.PI / 2;
  stick.position.x = 0.48;
  piece.add(body, stick);
  for (const z of [-0.07, 0.07]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), bone);
    knob.position.set(0.72, 0, z);
    piece.add(knob);
  }
  piece.position.y = 0.28;
  return piece;
}

/**
 * Food on the floor. A dragon that reaches a piece eats it; later it comes back somewhere else.
 * Returns a function that tells how many pieces were eaten just now.
 */
export function createFood(scene: THREE.Scene, ground: Ground) {
  /** Moves a piece to a free place on the floor: not on the mountain, not next to a dragon. */
  function place(piece: THREE.Object3D, dragons: THREE.Object3D[]): void {
    for (let attempt = 0; attempt < 50; attempt++) {
      const x = THREE.MathUtils.randFloatSpread(AREA * 2);
      const z = THREE.MathUtils.randFloatSpread(AREA * 2);
      const onMountain = [-0.8, 0, 0.8].some((dx) => [-0.8, 0, 0.8].some((dz) => ground(x + dx, z + dz) > 0.05));
      const nearDragon = dragons.some((d) => Math.hypot(d.position.x - x, d.position.z - z) < 3);
      if (onMountain || nearDragon) continue;
      piece.position.x = x;
      piece.position.z = z;
      piece.rotation.y = Math.random() * Math.PI * 2;
      return;
    }
  }

  const pieces = Array.from({ length: COUNT }, () => {
    const piece = createPiece();
    place(piece, []);
    addShadows(piece);
    scene.add(piece);
    return piece;
  });

  const returning = new Map<THREE.Object3D, number>(); // eaten piece -> when it comes back

  return (eaters: Eater[], hungry: boolean): number => {
    const dragons = eaters.map((eater) => eater.object);
    let eaten = 0;
    for (const piece of pieces) {
      const back = returning.get(piece);
      if (back !== undefined) {
        if (Date.now() < back) continue;
        returning.delete(piece);
        place(piece, dragons);
        piece.visible = true;
      }
      if (!hungry || eaten > 0) continue; // one piece at a time
      // A dragon flying high above the food does not eat it.
      const eater = eaters.find(
        ({ object: d }) => d.position.y < 1 && Math.hypot(d.position.x - piece.position.x, d.position.z - piece.position.z) < EAT_DISTANCE,
      );
      if (!eater) continue;
      eater.chew(piece.clone());
      eaten++;
      piece.visible = false;
      returning.set(piece, Date.now() + RETURN_AFTER * 1000);
    }
    return eaten;
  };
}
