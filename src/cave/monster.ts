import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { wettable } from '../scenery/wetness';
import { createHealthBar } from './healthBar';
import { addShadows } from '../world';
import { createMoves } from './monsterMoves';
import { markArms } from './monsterArms';

const DROP_HURTS = 1 / 5000; // part of its health that one drop of water takes: about 8 seconds of spitting empty it
const SIZE = 1.3; // radius of the circle it takes up, seen from above
const REACH = 4; // closer than this to its middle it claws at the dragon
const CLOSE = 3; // it walks up to this far from the dragon
const SPEED = 1.1; // units a second
const ROAM = 4.5; // how far from the middle of the room it goes
const HEIGHT = 3.3;
const ROAR_EVERY = 5; // seconds of fighting between roars
const ROAR = 1.4; // seconds one roar lasts

/** The monster as friends share it. `led` = its place is meant, as its player is in the cave. */
export type MonsterState = { led: boolean; x: number; z: number; heading: number; health: number };

/** The cave's monster: a horned giant of black stone with fire in its cracks, that looks towards +z. */
export function createMonster(onRoar: () => void) {
  const monster = new THREE.Group();
  const body = new THREE.Group(); // what breathes
  const { uniforms, apply } = createMoves();
  const health = createHealthBar();
  health.bar.position.y = 3.9; // above the horns
  monster.add(body, health.bar);

  new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/monster.glb`).then(({ scene: model }) => {
    const size = new THREE.Box3().setFromObject(model, true).getSize(new THREE.Vector3());
    model.scale.multiplyScalar(HEIGHT / size.y);
    const box = new THREE.Box3().setFromObject(model, true);
    const center = box.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -box.min.y, -center.z);
    model.updateMatrixWorld(true);
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const material = child.material as THREE.MeshStandardMaterial;
      material.metalness = 0;
      material.bumpMap = material.map;
      material.bumpScale = 4;
      apply(material);
      wettable(material);
      // The shader finds the limbs by place, so the points are written as they stand.
      const geometry = (child.geometry as THREE.BufferGeometry).applyMatrix4(child.matrixWorld);
      markArms(geometry);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      addShadows(mesh);
      body.add(mesh);
    });
  });

  let left = 1; // its health, 1 = full
  let shown = 1;
  let fury = 0; // 0 = calm, 1 = attacking
  let up = 0; // 0 = the dragon is on the ground, 1 = it reaches up after it
  let stride = 0; // how far it has walked, for its legs
  let walking = 0; // 0 = standing, 1 = walking
  let fought = 0; // seconds of fighting since the last roar began
  let last = performance.now();

  /** Water has landed at (x, z). */
  function hit(x: number, z: number): void {
    if (Math.hypot(x - monster.position.x, z - monster.position.z) <= SIZE) left = Math.max(0, left - DROP_HURTS);
  }

  /** Walks towards (x, z), but not too close to it and not to the walls. */
  function approach(x: number, z: number, dt: number): boolean {
    const dx = x - monster.position.x;
    const dz = z - monster.position.z;
    const far = Math.hypot(dx, dz);
    if (far <= CLOSE) return false;
    const step = Math.min(SPEED * dt, far - CLOSE);
    const nx = monster.position.x + (dx / far) * step;
    const nz = monster.position.z + (dz / far) * step;
    const out = Math.max(1, Math.hypot(nx, nz) / ROAM);
    const went = Math.hypot(nx / out - monster.position.x, nz / out - monster.position.z);
    monster.position.x = nx / out;
    monster.position.z = nz / out;
    stride += went;
    return went > step * 0.3;
  }

  /** Call every frame with the dragon's place: it goes after it, and says if it hurts it. */
  function watch(x: number, z: number, height: number): boolean {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    const time = now / 1000;
    const ease = (from: number, to: number, speed = 6) => THREE.MathUtils.damp(from, to, speed, dt);
    const { leftArm, rightArm, leftLeg, rightLeg, jaw, glow } = uniforms;
    if (left !== shown) health.set((shown = left));

    if (left === 0) {
      // Asleep: slumped forward, slow deep breaths, and the fire in it almost out.
      const breath = Math.sin(time * 0.8);
      body.scale.set(1 + breath * 0.03, 0.88 + breath * 0.045, 1);
      body.rotation.x = ease(body.rotation.x, 0.28, 2);
      body.rotation.z = ease(body.rotation.z, 0.12, 2);
      for (const limb of [leftArm, rightArm, leftLeg, rightLeg, jaw]) limb.value = ease(limb.value, 0, 2);
      glow.value = ease(glow.value, 0.05, 2);
      return false;
    }

    const wanted = Math.atan2(x - monster.position.x, z - monster.position.z);
    const difference = Math.atan2(Math.sin(wanted - monster.rotation.y), Math.cos(wanted - monster.rotation.y));
    monster.rotation.y += difference * Math.min(1, dt * 3);
    walking = ease(walking, approach(x, z, dt) ? 1 : 0);
    const step = Math.sin(stride * 3.2) * 0.45 * walking;
    leftLeg.value = step;
    rightLeg.value = -step;

    const attacking = Math.hypot(x - monster.position.x, z - monster.position.z) < REACH;
    fury = ease(fury, attacking ? 1 : 0);
    up = ease(up, height > 0.8 ? 1 : 0, 4);
    fought = attacking ? fought + dt : 0;
    if (fought >= ROAR_EVERY) {
      fought = 0;
      onRoar();
    }
    // The first roar comes only after a few blows.
    const roaring = attacking && fought < ROAR && time > ROAR;
    jaw.value = ease(jaw.value, roaring ? 0.55 : 0.04 * fury, 8);

    // The claws come down one after the other. After a dragon in the air they reach overhead.
    const reach = -(1 + up * 1.5);
    const swipe = 0.9 - up * 0.45;
    const blow = (phase: number) => (reach + Math.sin(time * 5 + phase) * swipe) * fury;
    const sway = Math.sin(time * 1.6) * 0.08;
    leftArm.value = ease(leftArm.value, roaring ? -0.5 - up * 2 : blow(0) + sway, 14);
    rightArm.value = ease(rightArm.value, roaring ? -0.5 - up * 2 : blow(Math.PI) - sway, 14);

    body.rotation.x = ease(body.rotation.x, 0);
    body.rotation.z = ease(body.rotation.z, 0);
    body.scale.set(1, 1 + Math.sin(time * 1.6) * 0.015, 1);
    glow.value = 1 + Math.sin(time * 2) * 0.25 + fury * 1.2;
    return attacking;
  }

  const state = (led: boolean): MonsterState => ({ led, x: monster.position.x, z: monster.position.z, heading: monster.rotation.y, health: left });

  /** Takes in a friend's monster: its wounds always, its place from the one who leads it. */
  function adopt(other: MonsterState, follow: boolean): void {
    left = Math.min(left, other.health);
    if (left !== shown) health.set((shown = left));
    if (!follow || !other.led) return;
    const walked = Math.hypot(other.x - monster.position.x, other.z - monster.position.z);
    stride += walked;
    monster.position.x = other.x;
    monster.position.z = other.z;
    monster.rotation.y = other.heading;
  }

  return { monster, size: SIZE, watch, hit, state, adopt };
}
