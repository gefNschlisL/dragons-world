import * as THREE from 'three';
import type { Blocked } from '../camp/camp';
import type { Ground } from '../mountain';
import { isGrass } from '../scenery/scenery';
import { addShadows } from '../world';
import { surface } from '../scenery/textures';

const COUNT = 8;
const AREA = 17; // animals stay between -AREA and +AREA
const NOTICE = 5; // how close a dragon gets before they run
const RUN = 1.35; // a little slower than a walking dragon
const STROLL = 0.4;
const DRIES_IN = 3 * 60; // seconds

/** A dragon: the animals run away from it. */
export interface Hunter {
  object: THREE.Object3D;
}

/** A small round animal with long ears. Its face looks towards +z. */
function createAnimal(): THREE.Group {
  const fur = surface(new THREE.MeshStandardMaterial({ color: '#f7eadb', roughness: 1 }), 'fur', 3, 2, 2);
  const pink = new THREE.MeshStandardMaterial({ color: '#f2a0a8', roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2b2020', roughness: 0.4 });
  const animal = new THREE.Group();
  const ball = (radius: number, material: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 18), material);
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
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const whisker = new THREE.MeshBasicMaterial({ color: '#8a7a6c' });
  for (const side of [-1, 1]) {
    ball(0.012, white, side * 0.1, 0.655, 0.45); // the glint in the eye
    ball(0.045, pink, side * 0.11, 0.87, 0.245).scale.set(0.8, 3, 0.25); // inside the ear
    ball(0.075, fur, side * 0.07, 0.54, 0.4); // cheek
    ball(0.15, fur, side * 0.23, 0.13, -0.08).scale.set(0.8, 0.9, 1.5); // hind leg
    ball(0.07, fur, side * 0.12, 0.07, 0.26).scale.set(1, 0.8, 1.4); // front paw
    for (const lift of [-0.2, 0.1]) {
      const hair = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.2, 4), whisker);
      hair.position.set(side * 0.18, 0.54 + lift * 0.1, 0.43);
      hair.rotation.z = Math.PI / 2 + side * lift;
      animal.add(hair);
    }
  }
  return animal;
}

/** Where each animal is: x, y, z and where it heads. */
export type PreyState = number[][];

/** Animals that run away from dragons. */
export function createPrey(scene: THREE.Scene, ground: Ground, blocked: Blocked) {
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
    const fur = (object.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    return { object, fur, dryColor: fur.color.clone(), wet: 0, heading: Math.random() * Math.PI * 2, hop: Math.random() * 3 };
  });

  /** A drop of water is here: an animal it touches gets wet. */
  function splash(drop: THREE.Vector3): void {
    for (const animal of animals) {
      const { x, y, z } = animal.object.position;
      if (Math.abs(drop.y - y - 0.45) < 0.6 && Math.hypot(drop.x - x, drop.z - z) < 0.55) animal.wet = 1;
    }
  }

  function update(hunters: Hunter[], dt: number): void {
    for (const animal of animals) {
      const { object } = animal;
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
        return Math.abs(x) < AREA && Math.abs(z) < AREA && isGrass(ground, x, z) && (!blocked(x, z, 0) || blocked(object.position.x, object.position.z, 0));
      });
      if (open !== undefined) {
        if (!scared) animal.heading = open;
        object.position.x += Math.sin(open) * step;
        object.position.z += Math.cos(open) * step;
        object.rotation.y = open;
      }
      animal.hop += dt * (scared ? 12 : 5);
      // Wet fur is darker, and every so often the animal shakes it.
      animal.wet = Math.max(0, animal.wet - dt / DRIES_IN);
      animal.fur.color.copy(animal.dryColor).multiplyScalar(1 - 0.5 * Math.sqrt(animal.wet));
      object.rotation.z = animal.hop % 14 < 5 ? Math.sin(animal.hop * 9) * 0.3 * Math.sqrt(animal.wet) : 0;
      object.position.y = Math.abs(Math.sin(animal.hop)) * (scared ? 0.25 : 0.08);
    }
  }

  const state = (): PreyState => animals.map(({ object }) => [object.position.x, object.position.y, object.position.z, object.rotation.y]);

  /** Puts the animals where a friend sees them. */
  function adopt(places: PreyState): void {
    places.forEach(([x, y, z, heading], i) => {
      const animal = animals[i];
      if (!animal) return;
      animal.object.position.set(x!, y!, z!);
      animal.object.rotation.y = animal.heading = heading!;
    });
  }

  return { update, splash, state, adopt };
}
