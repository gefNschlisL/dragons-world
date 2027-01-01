import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBlink } from './blink';
import { buildRig } from './rig';
import { createTailGuard } from './tail';
import { trim } from './trim';
import type { Blocked } from '../camp/camp';
import type { Ground } from '../mountain';
import type { DragonShape } from './shapes';
import { animateWalk, cycleLength, type WalkState } from './walk';

const HEIGHT = 2;
const SPEED = 1.6;
const FAST = 2; // times faster while Ctrl is held
const SLOW = 0.35; // share of its speed when it is worn out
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
const CHOMP = 0.9; // seconds for one chew
const CHOMPS = 3; // chews until the food is gone
const JUMP_TIME = 0.9; // seconds in the air
const JUMP_HEIGHT = 1.2;
const DOZE_AFTER = 0.5; // seconds of lying still in the tent before it falls asleep
const FLIP_TIME = 1; // seconds for one backflip
const BANK = 0.8; // radians it leans while turning in the air
const LURK_TIME = 0.5; // seconds it lies in wait at least, before it can pounce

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
  fast?: boolean; // Ctrl is held
  slow?: boolean; // worn out
}

export async function loadDragon(shape: DragonShape) {
  const { scene: model } = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/${shape.file}`);

  if (shape.leftover) trim(model, shape.leftover);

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
  // Flips and banking turn around the middle of the body, not around the paws.
  const pivot = new THREE.Group();
  pivot.position.y = HEIGHT / 2;
  model.position.y -= HEIGHT / 2;
  pivot.add(model);
  object.add(pivot);
  object.rotation.order = 'YXZ'; // first turn to the heading, then lean with the slope
  object.updateMatrixWorld(true);
  const rig = buildRig(model, shape);
  const blink = shape.eyelids ? createBlink(rig.geometry, shape.eyelids, rig.head, rig.headPlace) : undefined;

  // One model unit in world units.
  const unit = model.getWorldScale(new THREE.Vector3()).x * meshScale(model);
  const guardTail = createTailGuard(rig);
  const state: WalkState = { cycle: 0, strength: 0, time: 0, turn: 0, air: 0, jump: 0, crouch: 0, curl: 0, feet: rig.legs.map(() => 0) };
  const paw = new THREE.Vector3();
  let flying = false;
  let height = FLY_HEIGHT; // where the dragon is heading while flying
  let shownHeight = FLY_HEIGHT;
  let standing = 0; // height of the ground under the dragon
  let dip = 0; // extra lowering (or raising) of the body so that the paws touch
  let held = 0; // seconds space has been down, 0 = not down
  let wasFlying = false; // when space went down

  let food: THREE.Object3D | undefined; // what is being chewed
  let chewing = 0; // seconds since it was taken

  /** Takes something into the mouth, without eating it. */
  function hold(piece: THREE.Object3D): void {
    if (!mouth) return;
    piece.position.set(0, -0.05 / unit, 0.12 / unit);
    piece.rotation.set(0, 0, 0);
    piece.scale.setScalar(0.8 / unit);
    piece.visible = true;
    mouth.add(piece);
  }

  /** Puts a piece of food in the mouth, and eats it. */
  function chew(piece: THREE.Object3D): void {
    if (!mouth) return;
    food?.removeFromParent();
    food = piece;
    hold(piece);
    chewing = 0;
  }

  /** Nods the head and makes the food smaller bite by bite. Says when a new bite starts. */
  function munch(dt: number): boolean {
    if (!food) return false;
    const before = chewing;
    chewing += dt;
    const bite = Math.floor(chewing / CHOMP);
    if (bite >= CHOMPS) {
      food.removeFromParent();
      food = undefined;
      return false;
    }
    rig.head.rotation.x += Math.abs(Math.sin((chewing / CHOMP) * Math.PI * 2)) * 0.22;
    food.scale.setScalar((0.8 / unit) * (1 - (bite / CHOMPS) * 0.8));
    return before === 0 || Math.floor(before / CHOMP) !== bite;
  }

  let jumping = JUMP_TIME; // seconds since the jump began

  let lurking = 0; // seconds spent lying in wait, 0 = not lurking
  let waiting = false; // it pounced, and stays low until it is moved

  /** Lies in wait while `held`, and pounces when let go. Says when the pounce begins. */
  function lurk(held: boolean, dt: number): boolean {
    const ready = !flying && jumping >= JUMP_TIME;
    if (!ready) lurking = 0;
    else if (held || (lurking > 0 && lurking < LURK_TIME)) lurking += dt;
    else if (lurking > 0) {
      lurking = 0;
      jumping = 0;
      waiting = true;
      return true;
    }
    return false;
  }

  let flipping = FLIP_TIME; // seconds since the backflip began

  /** Turns over backwards, if it is in the air. */
  function flip(): void {
    if (flying && flipping >= FLIP_TIME) flipping = 0;
  }

  let dozing = 0; // seconds it has been still in a cosy place

  const middle = new THREE.Vector3(); // of the square it may walk in
  let ceiling = MAX_HEIGHT;

  /** Puts it somewhere else at once, in a square of its own around `center`. */
  function moveTo(x: number, z: number, heading: number, center = new THREE.Vector3(), top = MAX_HEIGHT): void {
    object.position.set(x, 0, z);
    object.rotation.set(0, heading, 0);
    middle.copy(center);
    ceiling = top;
    standing = dip = 0;
  }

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
      if (held > TAP) height = Math.min(ceiling, height + RISE_SPEED * dt);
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
    // On foot the ground decides, also below the floor (the lake); in the air, the flying height.
    const settle = (y: number) => (state.air > 0.01 ? Math.max(inAir, y) : y);
    object.position.y = settle(standing + state.air * 1.5);

    // How far the ground is above (or below) each paw, if the leg stays as it is.
    object.updateMatrixWorld(true);
    const gaps = paws.map((p) => {
      const flat = object.localToWorld(paw.set(p.x, 0, p.z)); // the paw without the ground
      return ground(flat.x, flat.z) - flat.y;
    });
    // The body comes down until the lowest paw touches, but not so far that the highest cannot fold.
    const wanted = flying ? 0 : Math.max(Math.min(...gaps), Math.max(...gaps) - FOLD);
    dip = THREE.MathUtils.damp(dip, wanted, 20, dt);
    object.position.y = settle(standing + dip + state.air * 1.5);
    gaps.forEach((gap, i) => {
      const reach = flying ? 0 : THREE.MathUtils.clamp(gap - dip, -STRETCH, FOLD) / unit;
      state.feet[i] = THREE.MathUtils.damp(state.feet[i]!, reach, 20, dt);
    });
  }

  /** Arrows are the dragon's own directions: up is forward, down is back, left and right turn it. */
  function update(input: ArrowState, dt: number, ground: Ground, blocked: Blocked, cosy: boolean): boolean {
    handleSpace(input.rise, dt);
    const moving = input.right !== 0 || input.forward !== 0;
    if (moving || flying) waiting = false;
    // Its right hand side is a turn towards smaller angles.
    const turned = -input.right * TURN_SPEED * dt;
    object.rotation.y += turned;
    let travelled = 0; // negative when walking backwards

    if (input.forward !== 0) {
      travelled = input.forward * (flying ? FLY_SPEED : SPEED) * (input.slow ? SLOW : input.fast ? FAST : 1) * dt;
      // Climbing: on a slope the same step covers less ground.
      const { position } = object;
      const sin = Math.sin(object.rotation.y);
      const cos = Math.cos(object.rotation.y);
      const ahead = Math.sign(travelled); // one unit the way it is going
      const slope = flying ? 0 : ground(position.x + sin * ahead, position.z + cos * ahead) - ground(position.x, position.z);
      const along = travelled / Math.hypot(1, slope);
      const x = THREE.MathUtils.clamp(position.x + sin * along, middle.x - LIMIT, middle.x + LIMIT);
      const z = THREE.MathUtils.clamp(position.z + cos * along, middle.z - LIMIT, middle.z + LIMIT);
      // Walls stop it, unless it is already among them.
      if (!blocked(x, z, position.y) || blocked(position.x, position.z, position.y)) position.set(x, position.y, z);
      else travelled = 0;
    }

    // Steps follow the distance walked, so the paws do not slide. Turning also takes steps.
    const stepping = flying ? 0 : travelled / unit + Math.abs(turned) * 3;
    state.cycle = THREE.MathUtils.euclideanModulo(state.cycle + stepping / cycleLength(shape.stride), 1);
    state.strength = THREE.MathUtils.damp(state.strength, moving && !flying ? 1 : 0, 8, dt);
    state.air = THREE.MathUtils.damp(state.air, flying ? 1 : 0, 2.5, dt);
    state.turn = THREE.MathUtils.damp(state.turn, turned / (TURN_SPEED * dt || 1), 6, dt);
    state.time += dt;
    shownHeight = THREE.MathUtils.damp(shownHeight, height, 6, dt);
    jumping = Math.min(JUMP_TIME, jumping + dt);
    const arc = Math.sin((jumping / JUMP_TIME) * Math.PI); // 0 to 1 and back
    state.jump = Math.min(1, arc * 1.6) * (1 - state.air);
    state.crouch = THREE.MathUtils.damp(state.crouch, lurking > 0 || (waiting && jumping >= JUMP_TIME * 0.8) ? 1 : 0, 12, dt);
    dozing = cosy && !moving && !flying && lurking === 0 ? dozing + dt : 0;
    state.curl = THREE.MathUtils.damp(state.curl, dozing > DOZE_AFTER ? 1 : 0, 4, dt);
    standOn(ground, dt);
    object.position.y += arc * JUMP_HEIGHT * (1 - state.air);
    animateWalk(rig, state);
    flipping = Math.min(FLIP_TIME, flipping + dt);
    const done = THREE.MathUtils.smoothstep(flipping / FLIP_TIME, 0, 1);
    pivot.rotation.x = -done * Math.PI * 2; // nose up and all the way over
    pivot.rotation.z = THREE.MathUtils.damp(pivot.rotation.z, flying ? input.right * BANK : 0, 5, dt);
    guardTail(ground, dt);
    blink?.(dt, dozing > DOZE_AFTER);
    return munch(dt);
  }

  /** Moves as a friend's dragon does elsewhere, with steps and wings to match. */
  function mimic(pose: { x: number; y: number; z: number; rx: number; ry: number; rz: number; flying: boolean }, dt: number): void {
    const { position } = object;
    const beforeX = position.x;
    const beforeZ = position.z;
    const ease = 1 - Math.exp(-12 * dt); // smooths the gaps between messages
    position.x += (pose.x - position.x) * ease;
    position.y += (pose.y - position.y) * ease;
    position.z += (pose.z - position.z) * ease;
    object.rotation.set(pose.rx, pose.ry, pose.rz);
    const travelled = Math.hypot(position.x - beforeX, position.z - beforeZ);
    flying = pose.flying;
    state.cycle = (state.cycle + (flying ? 0 : travelled / unit) / cycleLength(shape.stride)) % 1;
    state.strength = THREE.MathUtils.damp(state.strength, !flying && travelled > dt * 0.3 ? 1 : 0, 8, dt);
    state.air = THREE.MathUtils.damp(state.air, flying ? 1 : 0, 2.5, dt);
    state.time += dt;
    animateWalk(rig, state);
    blink?.(dt, false);
  }

  // Water comes out of here. It follows the head.
  let mouth: THREE.Object3D | undefined;
  if (shape.mouth) {
    mouth = new THREE.Object3D();
    mouth.position.set(0, shape.mouth.y, shape.mouth.z).sub(rig.headPlace);
    rig.head.add(mouth);
  }

  return { object, mouth, mimic, moveTo, update, flip, lurk, chew, isChewing: () => food !== undefined, isAsleep: () => dozing > DOZE_AFTER, toggleFlight, isFlying: () => flying };
}

export type Dragon = Awaited<ReturnType<typeof loadDragon>>;
