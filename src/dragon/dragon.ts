import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBlink } from './blink';
import { buildRig } from './rig';
import type { Ground } from '../mountain';
import type { DragonShape } from './shapes';
import { animateWalk, cycleLength, type WalkState } from './walk';

const HEIGHT = 2;
const SPEED = 1.6;
const TURN_SPEED = 3.5; // radians per second
const MAX_TILT = 0.85; // radians: how far the body leans on a slope
const FOLD = 0.4; // how far a leg can fold up to stand on something high
const STRETCH = 0.25; // how far a leg can reach down
const LIMIT = 19; // keeps the dragon on the floor
const FLY_HEIGHT = 2.5; // height right after take off
const MAX_HEIGHT = 24;
const RISE_SPEED = 3;
const TAP = 0.25; // seconds; a shorter press of space while flying means "land"
const FLY_SPEED = 3;

/** The file may scale its mesh internally (for example 0.01). */
function meshScale(model: THREE.Object3D): number {
  let scale = 1;
  const whole = model.getWorldScale(new THREE.Vector3()).x;
  model.traverse((child) => {
    if (child instanceof THREE.SkinnedMesh) scale = child.getWorldScale(new THREE.Vector3()).x / whole;
  });
  return scale;
}

export interface ArrowState {
  right: number;
  forward: number;
  rise: boolean; // space is held
}

export async function loadDragon(shape: DragonShape) {
  const { scene: model } = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/${shape.file}`);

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
  object.rotation.order = 'YXZ'; // first turn to the heading, then lean with the slope
  model.updateMatrixWorld(true);
  const rig = buildRig(model, shape);
  const blink = shape.eyelids ? createBlink(rig.geometry, shape.eyelids, rig.head, rig.headPlace) : undefined;

  // One model unit in world units.
  const unit = model.getWorldScale(new THREE.Vector3()).x * meshScale(model);
  const state: WalkState = { cycle: 0, strength: 0, time: 0, turn: 0, air: 0, feet: rig.legs.map(() => 0) };
  const paw = new THREE.Vector3();
  let flying = false;
  let height = FLY_HEIGHT; // where the dragon is heading while flying
  let shownHeight = FLY_HEIGHT;
  let standing = 0; // height of the ground under the dragon
  let dip = 0; // extra lowering (or raising) of the body so that the paws touch
  let held = 0; // seconds space has been down, 0 = not down
  let wasFlying = false; // when space went down

  /** Takes off, or lands. */
  function toggleFlight(): void {
    flying = !flying;
    if (flying) height = FLY_HEIGHT;
  }

  /** Space takes off; holding it climbs higher; a short tap in the air lands. */
  function handleSpace(down: boolean, dt: number): void {
    if (down) {
      if (held === 0) {
        wasFlying = flying;
        if (!flying) toggleFlight();
      }
      held += dt;
      if (held > TAP) height = Math.min(MAX_HEIGHT, height + RISE_SPEED * dt);
    } else {
      if (held > 0 && held <= TAP && wasFlying) toggleFlight();
      held = 0;
    }
  }

  /** Leans the body over the ground under the four paws, then lets each paw find its own height. */
  function standOn(ground: Ground, dt: number): void {
    // Where each paw is, inside the dragon, and how high the ground is around there.
    const sin = Math.sin(object.rotation.y);
    const cos = Math.cos(object.rotation.y);
    object.updateMatrixWorld(true);
    const paws = rig.legs.map((leg) => {
      leg.foot.getWorldPosition(paw);
      const { x, z } = object.worldToLocal(paw);
      // Measured as if the dragon stood level, so that leaning does not change what it leans on.
      const height = ground(object.position.x + cos * x + sin * z, object.position.z - sin * x + cos * z);
      return { x, z, height, front: leg.front, side: leg.side };
    });
    const mean = (pick: (p: (typeof paws)[number]) => boolean, value: 'x' | 'z' | 'height') => {
      const chosen = paws.filter(pick);
      return chosen.reduce((sum, p) => sum + p[value], 0) / chosen.length;
    };
    const slope = (one: (p: (typeof paws)[number]) => boolean, along: 'x' | 'z') =>
      Math.atan2(
        mean(one, 'height') - mean((p) => !one(p), 'height'),
        Math.abs(mean(one, along) - mean((p) => !one(p), along)),
      );
    const lean = (angle: number) => (flying ? 0 : THREE.MathUtils.clamp(angle, -MAX_TILT, MAX_TILT));

    const under = mean(() => true, 'height');
    standing = THREE.MathUtils.damp(standing, under, under > standing ? 20 : 8, dt);
    object.rotation.x = THREE.MathUtils.damp(object.rotation.x, lean(-slope((p) => p.front, 'z')), 8, dt);
    object.rotation.z = THREE.MathUtils.damp(object.rotation.z, lean(slope((p) => p.side > 0, 'x')), 8, dt);
    const inAir = state.air * (shownHeight + Math.sin(state.time * 2.5) * 0.12);
    object.position.y = Math.max(inAir, standing + state.air * 1.5);

    // How far the ground is above (or below) each paw, if the leg stays as it is.
    object.updateMatrixWorld(true);
    const gaps = paws.map((p) => {
      const flat = object.localToWorld(paw.set(p.x, 0, p.z)); // the paw without the ground
      return ground(flat.x, flat.z) - flat.y;
    });
    // The body comes down until the lowest paw touches, but not so far that the highest cannot fold.
    const wanted = flying ? 0 : Math.max(Math.min(...gaps) + STRETCH, Math.max(...gaps) - FOLD);
    dip = THREE.MathUtils.damp(dip, wanted, 20, dt);
    object.position.y = Math.max(inAir, standing + dip + state.air * 1.5);
    gaps.forEach((gap, i) => {
      const reach = flying ? 0 : THREE.MathUtils.clamp(gap - dip, -STRETCH, FOLD) / unit;
      state.feet[i] = THREE.MathUtils.damp(state.feet[i]!, reach, 20, dt);
    });
  }

  /** Arrows follow the compass: up is north, right is east, however the view is turned. */
  function update(input: ArrowState, dt: number, ground: Ground): void {
    handleSpace(input.rise, dt);
    const moving = input.right !== 0 || input.forward !== 0;
    let turned = 0;
    let travelled = 0;

    if (moving) {
      const x = input.right;
      const z = -input.forward; // north is -z
      const difference = Math.atan2(
        Math.sin(Math.atan2(x, z) - object.rotation.y),
        Math.cos(Math.atan2(x, z) - object.rotation.y),
      );
      // Turn gradually, and slow down while facing the wrong way.
      turned = Math.sign(difference) * Math.min(Math.abs(difference), TURN_SPEED * dt);
      object.rotation.y += turned;
      travelled = (flying ? FLY_SPEED : SPEED) * Math.max(0, Math.cos(difference)) * dt;
      // Climbing: on a slope the same step covers less ground.
      const { position } = object;
      const sin = Math.sin(object.rotation.y);
      const cos = Math.cos(object.rotation.y);
      const slope = flying ? 0 : (ground(position.x + sin, position.z + cos) - ground(position.x, position.z)) / 1;
      const forwards = travelled / Math.hypot(1, slope);
      position.x = THREE.MathUtils.clamp(position.x + sin * forwards, -LIMIT, LIMIT);
      position.z = THREE.MathUtils.clamp(position.z + cos * forwards, -LIMIT, LIMIT);
    }

    // Steps follow the distance walked, so the paws do not slide. Turning also takes steps.
    const stepping = flying ? 0 : travelled / unit + Math.abs(turned) * 3;
    state.cycle = (state.cycle + stepping / cycleLength(shape.stride)) % 1;
    state.strength = THREE.MathUtils.damp(state.strength, moving && !flying ? 1 : 0, 8, dt);
    state.air = THREE.MathUtils.damp(state.air, flying ? 1 : 0, 2.5, dt);
    state.turn = THREE.MathUtils.damp(state.turn, turned / (TURN_SPEED * dt || 1), 6, dt);
    state.time += dt;
    shownHeight = THREE.MathUtils.damp(shownHeight, height, 6, dt);
    standOn(ground, dt);
    animateWalk(rig, state);
    blink?.(dt);
  }

  // Water comes out of here. It follows the head.
  let mouth: THREE.Object3D | undefined;
  if (shape.mouth) {
    mouth = new THREE.Object3D();
    mouth.position.set(0, shape.mouth.y, shape.mouth.z).sub(rig.headPlace);
    rig.head.add(mouth);
  }

  return { object, mouth, update, toggleFlight, isFlying: () => flying };
}

export type Dragon = Awaited<ReturnType<typeof loadDragon>>;
