import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBlink } from './blink';
import { buildRig } from './rig';
import { animateWalk, CYCLE_LENGTH, type WalkState } from './walk';

const HEIGHT = 2;
const SPEED = 1.6;
const TURN_SPEED = 3.5; // radians per second
const LIMIT = 9; // keeps the dragon on the floor

export interface ArrowState {
  right: number;
  forward: number;
}

export async function loadDragon() {
  const { scene: model } = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/baby_dragon.glb`);

  // Resize the model and put its feet on the floor, centered.
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  const scale = HEIGHT / size.y;
  model.scale.multiplyScalar(scale);
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.y -= box.min.y;
  model.position.z -= center.z;

  const object = new THREE.Group();
  object.add(model);
  model.updateMatrixWorld(true);
  const rig = buildRig(model);
  const blink = createBlink(rig.geometry, rig.head, rig.headPlace);

  // One model unit in world units (the file itself is scaled by 0.01).
  const unit = HEIGHT / 13.3;
  const state: WalkState = { cycle: 0, strength: 0, time: 0, turn: 0 };

  /** Arrows are relative to the camera: "up" always means away from the viewer. */
  function update(camera: THREE.Camera, input: ArrowState, dt: number): void {
    const moving = input.right !== 0 || input.forward !== 0;
    let turned = 0;
    let travelled = 0;

    if (moving) {
      const forward = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
      const x = forward.x * input.forward - forward.z * input.right;
      const z = forward.z * input.forward + forward.x * input.right;
      const difference = Math.atan2(
        Math.sin(Math.atan2(x, z) - object.rotation.y),
        Math.cos(Math.atan2(x, z) - object.rotation.y),
      );
      // Turn gradually, and slow down while facing the wrong way.
      turned = Math.sign(difference) * Math.min(Math.abs(difference), TURN_SPEED * dt);
      object.rotation.y += turned;
      travelled = SPEED * Math.max(0, Math.cos(difference)) * dt;
      object.position.x += Math.sin(object.rotation.y) * travelled;
      object.position.z += Math.cos(object.rotation.y) * travelled;
      object.position.x = THREE.MathUtils.clamp(object.position.x, -LIMIT, LIMIT);
      object.position.z = THREE.MathUtils.clamp(object.position.z, -LIMIT, LIMIT);
    }

    // Steps follow the distance walked, so the paws do not slide. Turning also takes steps.
    const stepping = travelled / unit + Math.abs(turned) * 3;
    state.cycle = (state.cycle + stepping / CYCLE_LENGTH) % 1;
    state.strength = THREE.MathUtils.damp(state.strength, moving ? 1 : 0, 8, dt);
    state.turn = THREE.MathUtils.damp(state.turn, turned / (TURN_SPEED * dt || 1), 6, dt);
    state.time += dt;
    animateWalk(rig, state);
    blink(dt);
  }

  // Water comes out of here. It follows the head.
  const mouth = new THREE.Object3D();
  mouth.position.set(0, 8.85, 6.1).sub(rig.headPlace);
  rig.head.add(mouth);

  return { object, mouth, update };
}

export type Dragon = Awaited<ReturnType<typeof loadDragon>>;
