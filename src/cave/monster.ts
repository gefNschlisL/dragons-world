import * as THREE from 'three';
import { wettable } from '../scenery/wetness';
import { addShadows } from '../world';
import { createHealthBar } from './healthBar';

const DROP_HURTS = 1 / 5000; // part of its health that one drop of water takes: about 8 seconds of spitting empty it
const SIZE = 1.3; // radius of the circle it takes up, seen from above
const REACH = 3.8; // closer than this to its middle it claws at the dragon

/** The cave's monster: a big round horned creature that looks towards +z. */
export function createMonster() {
  const skin = wettable(new THREE.MeshStandardMaterial({ color: '#5b3d6e', roughness: 0.95, flatShading: true }));
  const belly = wettable(new THREE.MeshStandardMaterial({ color: '#8a6a92', roughness: 0.95, flatShading: true }));
  const bone = new THREE.MeshStandardMaterial({ color: '#e8dcc0', roughness: 0.6, flatShading: true });
  const dark = new THREE.MeshStandardMaterial({ color: '#1a0f16', roughness: 1 });
  const glow = new THREE.MeshBasicMaterial({ color: '#ffd93b' });

  const monster = new THREE.Group();
  const body = new THREE.Group(); // what breathes; the feet stay put

  /** A ball, stretched, at a place. */
  const ball = (material: THREE.Material, size: [number, number, number], at: [number, number, number], to: THREE.Group = body) => {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), material);
    mesh.scale.set(...size);
    mesh.position.set(...at);
    to.add(mesh);
    return mesh;
  };
  /** A pointed thing: a horn, a tooth or a claw. It points up before it is turned. */
  const spike = (radius: number, long: number, at: [number, number, number], turn: [number, number, number], to: THREE.Group = body) => {
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(radius, long, 8), bone);
    mesh.position.set(...at);
    mesh.rotation.set(...turn);
    to.add(mesh);
  };

  ball(skin, [1.15, 1.3, 1], [0, 1.6, 0]);
  ball(belly, [0.8, 0.75, 0.5], [0, 1.15, 0.6]);
  ball(dark, [0.6, 0.24, 0.2], [0, 1.72, 0.9]); // the mouth
  const eyes: THREE.Mesh[] = [];
  const pupils: THREE.Mesh[] = [];
  const shut: THREE.Mesh[] = []; // the lines of closed eyes
  for (const side of [-1, 1]) {
    eyes.push(ball(glow, [0.2, 0.2, 0.12], [side * 0.38, 2.25, 0.88]));
    pupils.push(ball(dark, [0.06, 0.13, 0.05], [side * 0.36, 2.24, 1]));
    shut.push(ball(dark, [0.21, 0.035, 0.08], [side * 0.38, 2.23, 0.93]));
    shut[shut.length - 1]!.visible = false;
    ball(skin, [0.34, 0.12, 0.2], [side * 0.4, 2.52, 0.82]).rotation.z = side * 0.4; // a frowning brow
    spike(0.22, 0.95, [side * 0.75, 2.95, 0], [0, 0, -side * 0.6]);
    ball(skin, [0.32, 0.75, 0.32], [side * 1.2, 1.35, 0.15]).rotation.z = side * 0.35; // an arm
    ball(skin, [0.34, 0.3, 0.34], [side * 1.42, 0.7, 0.25]); // its hand
    for (const k of [-1, 0, 1]) spike(0.07, 0.24, [side * 1.42 + k * 0.17, 0.5, 0.52], [2.2, 0, 0]);
    ball(skin, [0.42, 0.28, 0.6], [side * 0.6, 0.26, 0.2], monster); // a foot
    for (const k of [-1, 0, 1]) spike(0.07, 0.22, [side * 0.6 + k * 0.18, 0.18, 0.8], [Math.PI / 2, 0, 0], monster);
    spike(0.08, 0.28, [side * 0.36, 1.82, 1.07], [Math.PI, 0, 0]); // fangs
    spike(0.06, 0.18, [side * 0.14, 1.57, 1.08], [0, 0, 0]);
  }
  for (let i = 0; i < 4; i++) spike(0.16, 0.5, [0, 2.8 - i * 0.55, -0.55 - Math.sin((i + 1) * 0.6) * 0.4], [-0.5 - i * 0.35, 0, 0]);
  const health = createHealthBar();
  health.bar.position.y = 3.9; // above the horns
  monster.add(body, health.bar);
  addShadows(monster);

  let left = 1; // its health, 1 = full
  let shown = 1;

  /** Water has landed at (x, z). */
  function hit(x: number, z: number): void {
    if (Math.hypot(x - monster.position.x, z - monster.position.z) <= SIZE) left = Math.max(0, left - DROP_HURTS);
  }

  /** Call every frame: it breathes, blinks and keeps its eyes on whoever is at (x, z). With no health left it sleeps. */
  function watch(x: number, z: number): boolean {
    const time = performance.now() / 1000;
    if (left !== shown) health.set((shown = left));
    if (left === 0) {
      // Asleep: eyes closed, slow deep breaths, leaning a little to one side.
      for (const open of [...eyes, ...pupils]) open.visible = false;
      for (const line of shut) line.visible = true;
      body.scale.set(1 + Math.sin(time * 0.8) * 0.03, 0.94 + Math.sin(time * 0.8) * 0.045, 1);
      body.rotation.z = THREE.MathUtils.lerp(body.rotation.z, 0.12, 0.03);
      body.rotation.x = 0;
      return false;
    }
    const attacking = Math.hypot(x - monster.position.x, z - monster.position.z) < REACH;
    body.rotation.x = attacking ? Math.abs(Math.sin(time * 7)) * 0.3 : 0; // lunges forward again and again
    body.scale.set(1 + Math.sin(time * 1.6) * 0.02, 1 + Math.sin(time * 1.6) * 0.035, 1);
    for (const eye of eyes) eye.scale.y = time % 4 < 0.15 ? 0.03 : 0.2;
    const wanted = Math.atan2(x - monster.position.x, z - monster.position.z);
    const difference = Math.atan2(Math.sin(wanted - monster.rotation.y), Math.cos(wanted - monster.rotation.y));
    monster.rotation.y += difference * 0.03; // slowly
    return attacking;
  }

  return { monster, size: SIZE, watch, hit };
}
