import * as THREE from 'three';
import type { Ground } from '../mountain';
import { isGrass } from '../scenery/scenery';
import { addShadows } from '../world';
import { createMeat } from './meat';

const COUNT = 8;
const AREA = 17; // animals stay between -AREA and +AREA
const NOTICE = 5; // how close a dragon gets before they run
const RUN = 1.35; // a little slower than a walking dragon
const STROLL = 0.4;
const CATCH_DISTANCE = 1.1;
const RETURN_AFTER = 20; // seconds until a new one appears

/** Whoever hunts: it has a place in the world, and takes its catch into its mouth. */
export interface Hunter {
  object: THREE.Object3D;
  chew: (food: THREE.Object3D) => void;
  isChewing: () => boolean;
}

/** A small round animal with long ears. Its face looks towards +z. */
function createAnimal(): THREE.Group {
  const fur = new THREE.MeshStandardMaterial({ color: '#f1e3d3', roughness: 0.9 });
  const pink = new THREE.MeshStandardMaterial({ color: '#f2a0a8', roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2b2020', roughness: 0.4 });
  const animal = new THREE.Group();
  const ball = (radius: number, material: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 14, 10), material);
    mesh.position.set(x, y, z);
    animal.add(mesh);
    return mesh;
  };
  ball(0.32, fur, 0, 0.32, 0);
  ball(0.21, fur, 0, 0.58, 0.24);
  ball(0.1, fur, 0, 0.38, -0.32);
  ball(0.04, pink, 0, 0.56, 0.45);
  for (const side of [-1, 1]) {
    ball(0.035, dark, side * 0.09, 0.64, 0.42);
    ball(0.07, fur, side * 0.11, 0.86, 0.2).scale.set(1, 2.8, 0.7);
  }
  return animal;
}

/** Animals that run away from dragons. A caught one turns into meat, which is eaten bite by bite. */
export function createPrey(scene: THREE.Scene, ground: Ground) {
  function place(animal: THREE.Object3D, hunters: Hunter[]): void {
    for (let attempt = 0; attempt < 50; attempt++) {
      const x = THREE.MathUtils.randFloatSpread(AREA * 2);
      const z = THREE.MathUtils.randFloatSpread(AREA * 2);
      if (!isGrass(ground, x, z) || hunters.some((h) => Math.hypot(h.object.position.x - x, h.object.position.z - z) < 6)) continue;
      animal.position.set(x, 0, z);
      return;
    }
  }

  const animals = Array.from({ length: COUNT }, () => {
    const object = createAnimal();
    place(object, []);
    addShadows(object);
    scene.add(object);
    return { object, heading: Math.random() * Math.PI * 2, hop: Math.random() * 3, back: 0 };
  });

  /** Where the closest animal is, if there is any. */
  function nearest(from: THREE.Vector3): THREE.Vector3 | undefined {
    let best: THREE.Vector3 | undefined;
    for (const { object } of animals) {
      if (object.visible && (!best || object.position.distanceTo(from) < best.distanceTo(from))) best = object.position;
    }
    return best;
  }

  function update(hunters: Hunter[], hungry: boolean, dt: number): void {
    let caught = false;
    for (const animal of animals) {
      const { object } = animal;
      if (!object.visible) {
        if (Date.now() < animal.back) continue;
        place(object, hunters);
        object.visible = true;
      }

      // Run from the closest dragon, otherwise stroll about.
      const distance = (h: Hunter) => Math.hypot(h.object.position.x - object.position.x, h.object.position.z - object.position.z);
      const closest = hunters.reduce<Hunter | undefined>((best, h) => (!best || distance(h) < distance(best) ? h : best), undefined);
      const scared = closest !== undefined && distance(closest) < NOTICE;
      if (scared) {
        const away = Math.atan2(object.position.x - closest.object.position.x, object.position.z - closest.object.position.z);
        animal.heading = away + Math.sin(animal.hop * 0.7) * 0.7; // it zigzags
      } else if (Math.random() < dt * 0.4) {
        animal.heading += THREE.MathUtils.randFloatSpread(2);
      }

      // Go the wanted way, or the nearest way that is open.
      const step = (scared ? RUN : STROLL) * dt;
      const open = [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4].map((turn) => animal.heading + turn).find((heading) => {
        const x = object.position.x + Math.sin(heading) * 0.6;
        const z = object.position.z + Math.cos(heading) * 0.6;
        return Math.abs(x) < AREA && Math.abs(z) < AREA && isGrass(ground, x, z);
      });
      if (open !== undefined) {
        if (!scared) animal.heading = open;
        object.position.x += Math.sin(open) * step;
        object.position.z += Math.cos(open) * step;
        object.rotation.y = open;
      }
      animal.hop += dt * (scared ? 12 : 5);
      object.position.y = Math.abs(Math.sin(animal.hop)) * (scared ? 0.25 : 0.08);

      // A dragon that is full, busy eating or flying high does not catch it.
      if (!hungry || caught || !closest || closest.isChewing() || closest.object.position.y >= 1) continue;
      if (distance(closest) >= CATCH_DISTANCE) continue;
      closest.chew(createMeat());
      caught = true;
      object.visible = false;
      animal.back = Date.now() + RETURN_AFTER * 1000;
    }
  }

  return { update, nearest };
}
