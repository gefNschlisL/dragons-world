import * as THREE from 'three';
import { showOutdoor } from '../scenery/outdoor';
import type { MapControls } from 'three/addons/controls/MapControls.js';
import type { Dragon } from '../dragon/dragon';
import { createArch } from './arch';
import { createRoom, RADIUS } from './room';

const DOOR = { x: -1.1, z: 0.55, heading: 0.75 }; // in the crack of the mountain, looking out of it
const ROOM = new THREE.Vector3(0, 0, 100); // far outside the map
const CEILING = 2.6; // how high the dragon can fly inside
const BODY = 0.7; // half the width of the dragon
const FARTHEST = 13; // the camera inside, from what it looks at
const LOOK = 6; // how far from the middle it can look

/** A cave behind a doorway in the mountain: walking into the doorway takes the dragon there and back. */
export function createCave(scene: THREE.Scene, camera: THREE.Camera, controls: MapControls, onRoar: () => void) {
  const out = new THREE.Vector3(Math.sin(DOOR.heading), 0, Math.cos(DOOR.heading));
  const door = createArch('#0a0708');
  door.position.set(DOOR.x, 0, DOOR.z);
  door.rotation.y = DOOR.heading;
  scene.add(door);

  const { room, solids, watch, hit, state, adopt } = createRoom(onRoar);
  room.position.copy(ROOM);
  room.visible = false;
  scene.add(room);
  // The lights stay in the scene all the time; they are only dimmed.
  const lights = [['#6fc8ff', -4], ['#ffb36b', 4]].map(([color, x]) => {
    const light = new THREE.PointLight(color as string, 0, 16);
    light.position.set(ROOM.x + (x as number), 2.5, ROOM.z - 2);
    scene.add(light);
    return light;
  });

  const shade = document.createElement('div');
  shade.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none';
  document.body.appendChild(shade);

  const view = new THREE.Vector3(); // how the camera looked at things outside
  let inside = false;

  const holds = ({ x, z }: THREE.Vector3): boolean => Math.hypot(x - ROOM.x, z - ROOM.z) < 30;

  /** How high the cave's own things reach at a place, for the water that hits them. */
  function height(x: number, z: number): number {
    const dx = x - ROOM.x;
    const dz = z - ROOM.z;
    const far = Math.hypot(dx, dz);
    if (far > 30) return 0;
    if (far > RADIUS + 0.2) return 8; // the wall
    return solids.reduce((top, s) => (Math.hypot(dx - s.x, dz - s.z) < s.radius ? Math.max(top, s.height) : top), 0);
  }

  /** Water has landed here. */
  const wet = (x: number, z: number): void => hit(x - ROOM.x, z - ROOM.z);

  /** Nothing can be walked or flown through: the dragon slides along the rocks and the walls. */
  function keepOut(position: THREE.Vector3): void {
    let dx = position.x - ROOM.x;
    let dz = position.z - ROOM.z;
    for (const s of solids) {
      const away = Math.hypot(dx - s.x, dz - s.z);
      const near = s.radius + BODY;
      if (away >= near || away === 0 || position.y > s.height) continue;
      dx = s.x + ((dx - s.x) / away) * near;
      dz = s.z + ((dz - s.z) / away) * near;
    }
    // The dome closes in higher up, so there is less room to fly.
    const dome = Math.sqrt(Math.max(0, 88 - ((position.y + 1.8) / 0.75) ** 2));
    const limit = Math.min(RADIUS - 1.2, dome - 0.8);
    const far = Math.hypot(dx, dz);
    if (far > limit) {
      dx *= limit / far;
      dz *= limit / far;
    }
    position.x = ROOM.x + dx;
    position.z = ROOM.z + dz;
  }

  /** Stops the view from being dragged away from the cave. */
  function keepNear(): void {
    const { target } = controls;
    const far = Math.hypot(target.x - ROOM.x, target.z - ROOM.z);
    const pull = Math.min(1, LOOK / (far || 1));
    const back = new THREE.Vector3(
      ROOM.x + (target.x - ROOM.x) * pull,
      THREE.MathUtils.clamp(target.y, 0, 3),
      ROOM.z + (target.z - ROOM.z) * pull,
    ).sub(target);
    if (back.lengthSq() === 0) return;
    target.add(back);
    camera.position.add(back);
    controls.update();
  }

  const outside = controls.maxDistance;

  /** Moves the dragon and the camera to the other side. */
  function pass(dragon: Dragon, enter: boolean): void {
    inside = enter;
    room.visible = enter;
    showOutdoor(!enter);
    controls.maxDistance = enter ? FARTHEST : outside;
    lights.forEach((light) => (light.intensity = enter ? 25 : 0));
    if (enter) {
      view.copy(camera.position).sub(controls.target);
      dragon.moveTo(ROOM.x, ROOM.z + RADIUS - 4, Math.PI, ROOM, CEILING);
      controls.target.set(ROOM.x, 1, ROOM.z + 1);
      camera.position.set(ROOM.x, 8, ROOM.z + 11);
    } else {
      dragon.moveTo(DOOR.x + out.x * 2.4, DOOR.z + out.z * 2.4, DOOR.heading);
      controls.target.copy(dragon.object.position).y += 1;
      camera.position.copy(controls.target).add(view);
    }
    controls.update();
    shade.animate([{ opacity: 1 }, { opacity: 0 }], 600);
  }

  /** Call every frame, after the dragon has moved. Says when the monster is hurting it. */
  function update(dragon: Dragon): boolean {
    let hurt = false;
    if (inside) {
      keepOut(dragon.object.position);
      keepNear();
      const attacking = watch(dragon.object.position.x - ROOM.x, dragon.object.position.z - ROOM.z, dragon.object.position.y);
      hurt = attacking && dragon.object.position.y < 3;
    }
    // On foot at one of the doorways, it goes through.
    const { x, y, z } = dragon.object.position;
    if (dragon.isFlying() || y > 1) return hurt;
    if (inside) {
      if (Math.hypot(x - ROOM.x, z - (ROOM.z + RADIUS - 1.6)) < 0.8) pass(dragon, false);
    } else if (Math.hypot(x - DOOR.x - out.x * 0.6, z - DOOR.z - out.z * 0.6) < 0.8) pass(dragon, true);
    return hurt;
  }

  return { update, height, wet, holds, state: () => state(inside), adopt };
}
