import * as THREE from 'three';
import { LAKE } from './scenery/lake';

export function createWorld() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#87b5e5');

  // A square with a round hole for the lake. It is drawn flat and then laid down, so z is flipped.
  const shape = new THREE.Shape().moveTo(-20, -20).lineTo(20, -20).lineTo(20, 20).lineTo(-20, 20);
  shape.holes.push(new THREE.Path().absarc(LAKE.x, -LAKE.z, LAKE.radius, 0, Math.PI * 2, true));
  const floor = new THREE.Mesh(
    new THREE.ShapeGeometry(shape, 64),
    new THREE.MeshLambertMaterial({ color: '#5a9e5a' }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const sunLight = new THREE.DirectionalLight('#ffffff', 2.8);
  sunLight.position.set(-18, 26, 10); // from the left, so shadows fall to the right
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(4096, 4096);
  Object.assign(sunLight.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, far: 90 });
  sunLight.shadow.bias = -0.0003;
  sunLight.shadow.normalBias = 0.04;
  const ambient = new THREE.AmbientLight('#ffffff', 0.9);
  scene.add(sunLight, ambient);

  return { scene, floor: floor.material, sunLight, ambient };
}

/** Makes a thing throw a shadow, and be darkened by the shadows of others. */
export function addShadows(thing: THREE.Object3D): void {
  thing.traverse((child) => {
    if (child instanceof THREE.Mesh) child.castShadow = child.receiveShadow = true;
  });
}

export type World = ReturnType<typeof createWorld>;
