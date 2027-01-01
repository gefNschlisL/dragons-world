import type * as THREE from 'three';

// Everything that stands outside. Inside the cave none of it can be seen, so none of it is drawn.
const outside: THREE.Object3D[] = [];

/** Adds things that belong to the outdoors. */
export function addOutdoor(scene: THREE.Scene, ...objects: THREE.Object3D[]): void {
  scene.add(...objects);
  outside.push(...objects);
}

export function showOutdoor(visible: boolean): void {
  for (const object of outside) object.visible = visible;
}
