import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';

/** Left drag: move. Right drag: change angle. Wheel: zoom in or out on what `focus` gives. */
export function createCamera(element: HTMLElement, focus: () => THREE.Object3D | undefined) {
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.set(0, 34, 34);

  const controls = new MapControls(camera, element);
  controls.minDistance = 3;
  controls.maxDistance = 80;
  controls.maxPolarAngle = Math.PI / 2 - 0.05; // stay above the floor

  // Each turn of the wheel also slides the view towards the focus, until it is in the middle.
  const slide = new THREE.Vector3();
  element.addEventListener('wheel', () => {
    const object = focus();
    if (!object) return;
    slide.copy(object.position).sub(controls.target);
    slide.y += 1; // the middle of its body, not its paws
    slide.multiplyScalar(0.4);
    controls.target.add(slide);
    camera.position.add(slide);
    controls.update();
  });

  return { camera, controls };
}
