import * as THREE from 'three';
import type { Dragon } from './dragon/dragon';

const CLICK_SLACK = 5; // pixels; more movement than this is a camera drag, not a click

/** A left click on a dragon selects it. Returns a function that tells who is selected. */
export function createSelection(element: HTMLElement, camera: THREE.Camera, dragons: Dragon[]) {
  const ray = new THREE.Raycaster();
  const sphere = new THREE.Sphere(new THREE.Vector3(), 1.1);
  const hit = new THREE.Vector3();
  let selected: Dragon | undefined;
  let downX = 0;
  let downY = 0;

  element.addEventListener('pointerdown', (e) => {
    downX = e.clientX;
    downY = e.clientY;
  });

  element.addEventListener('pointerup', (e) => {
    if (e.button !== 0 || Math.hypot(e.clientX - downX, e.clientY - downY) > CLICK_SLACK) return;
    const box = element.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((e.clientX - box.left) / box.width) * 2 - 1,
      -((e.clientY - box.top) / box.height) * 2 + 1,
    );
    ray.setFromCamera(pointer, camera);

    let nearest = Infinity;
    for (const dragon of dragons) {
      sphere.center.copy(dragon.object.position).y += 1;
      if (!ray.ray.intersectSphere(sphere, hit)) continue;
      const distance = hit.distanceTo(ray.ray.origin);
      if (distance < nearest) {
        nearest = distance;
        selected = dragon;
      }
    }
  });

  // Until the first click, the first dragon is the selected one.
  const current = (): Dragon | undefined => selected ?? dragons.find((d) => d.mouth) ?? dragons[0];
  return Object.assign(current, { clicked: () => selected !== undefined });
}
