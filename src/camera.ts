import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';

// F5 moves between these, like in Minecraft.
const VIEWS = ['behind', 'front', 'eyes'] as const;

/** Left drag: move. Right drag: change angle. Wheel: zoom in or out on what `focus` gives. */
export function createCamera(element: HTMLElement, focus: () => THREE.Object3D | undefined, mouth: () => THREE.Object3D | undefined, altitude: () => number) {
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
    if (!object || !controls.enabled) return;
    slide.copy(object.position).sub(controls.target);
    slide.y += 1; // the middle of its body, not its paws
    slide.multiplyScalar(0.4);
    controls.target.add(slide);
    camera.position.add(slide);
    controls.update();
  });

  const last = new THREE.Vector3(); // where the focus was a moment ago
  let heading = 0; // and which way it looked
  const step = new THREE.Vector3();
  const offset = new THREE.Spherical(); // of the camera, from what it looks at
  let started = false;

  let view = 0; // index in VIEWS
  let switched = false;
  // Seeing through the dragon's eyes has a camera of its own, so the other one stays as it was.
  const eyes = new THREE.PerspectiveCamera(70, camera.aspect, 0.05, 1000);
  const ahead = new THREE.Vector3();
  let drop = 0.12; // how far down the eyes look

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'F5') return;
    e.preventDefault(); // no reloading the page
    if (e.repeat) return;
    view = (view + 1) % VIEWS.length;
    switched = true;
    controls.enabled = VIEWS[view] !== 'eyes';
  });

  /** Where the camera goes around the focus: behind it, or in front of it. */
  const side = (heading: number) => (VIEWS[view] === 'front' ? heading : heading + Math.PI);

  /** Call every frame, and draw with the camera it returns. */
  function follow(dt: number): THREE.PerspectiveCamera {
    const object = focus();
    if (!object) return camera;
    const inside = VIEWS[view] === 'eyes';
    object.visible = !inside; // its own head would hide everything
    orbit(object, dt);
    const head = mouth();
    if (!inside || !head) return camera;
    head.getWorldPosition(eyes.position).y += 0.25;
    // The higher it flies, the more it looks down at the ground.
    drop = THREE.MathUtils.damp(drop, 0.12 + Math.min(Math.max(altitude(), 0), 6) * 0.15, 4, dt);
    ahead.set(Math.sin(object.rotation.y), -drop, Math.cos(object.rotation.y)).add(eyes.position);
    eyes.lookAt(ahead);
    if (eyes.aspect !== camera.aspect) {
      eyes.aspect = camera.aspect;
      eyes.updateProjectionMatrix();
    }
    return eyes;
  }

  /** The camera stays behind the focus, so that you look where it looks (or in front, to see its face). */
  function orbit(object: THREE.Object3D, dt: number): void {
    const { position, rotation } = object;
    if (!started) {
      started = true;
      controls.target.copy(position).y += 1;
      offset.set(13.6, 0.95, side(rotation.y));
    } else if (switched) {
      offset.setFromVector3(step.copy(camera.position).sub(controls.target));
      offset.theta = side(rotation.y); // jumps there at once
    } else {
      // While it stands still the view can be turned and dragged anywhere.
      if (last.distanceToSquared(position) < 1e-7 && Math.abs(rotation.y - heading) < 1e-4) return;
      offset.setFromVector3(step.copy(camera.position).sub(controls.target));
      const behind = side(rotation.y) - offset.theta;
      offset.theta += Math.atan2(Math.sin(behind), Math.cos(behind)) * (1 - Math.exp(-6 * dt)); // softly
      step.copy(position).sub(controls.target);
      step.y += 1;
      controls.target.addScaledVector(step, 1 - Math.exp(-4 * dt));
    }
    switched = false;
    last.copy(position);
    heading = rotation.y;
    camera.position.setFromSpherical(offset).add(controls.target);
    controls.update();
  }

  return { camera, controls, follow };
}
