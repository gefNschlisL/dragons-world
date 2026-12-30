import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';

/** Left drag: move. Right drag: change angle. Wheel: zoom. */
export function createCamera(element: HTMLElement) {
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.set(0, 20, 20);

  const controls = new MapControls(camera, element);
  controls.minDistance = 3;
  controls.maxDistance = 80;
  controls.maxPolarAngle = Math.PI / 2 - 0.05; // stay above the floor

  return { camera, controls };
}
