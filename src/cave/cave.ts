import * as THREE from 'three';
import type { MapControls } from 'three/addons/controls/MapControls.js';
import type { Blocked } from '../camp/camp';
import type { Dragon } from '../dragon/dragon';
import { createArch } from './arch';
import { createRoom, RADIUS } from './room';

const DOOR = { x: -1.1, z: 0.55, heading: 0.75 }; // in the crack of the mountain, looking out of it
const ROOM = new THREE.Vector3(0, 0, 100); // far outside the map
const CEILING = 3.5; // how high the dragon can fly inside

/** A cave behind a doorway in the mountain: walking into the doorway takes the dragon there and back. */
export function createCave(scene: THREE.Scene, camera: THREE.Camera, controls: MapControls) {
  const out = new THREE.Vector3(Math.sin(DOOR.heading), 0, Math.cos(DOOR.heading));
  const door = createArch('#0a0708');
  door.position.set(DOOR.x, 0, DOOR.z);
  door.rotation.y = DOOR.heading;
  scene.add(door);

  const room = createRoom();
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

  const blocked: Blocked = (x, z) => {
    const far = Math.hypot(x - ROOM.x, z - ROOM.z);
    return far < 30 && far > RADIUS - 1.2;
  };

  /** Moves the dragon and the camera to the other side. */
  function pass(dragon: Dragon, enter: boolean): void {
    inside = enter;
    room.visible = enter;
    lights.forEach((light) => (light.intensity = enter ? 25 : 0));
    if (enter) {
      view.copy(camera.position).sub(controls.target);
      dragon.moveTo(ROOM.x, ROOM.z + RADIUS - 4, Math.PI, ROOM, CEILING);
      controls.target.set(ROOM.x, 1, ROOM.z + 1);
      camera.position.set(ROOM.x, 9, ROOM.z + 14);
    } else {
      dragon.moveTo(DOOR.x + out.x * 2.4, DOOR.z + out.z * 2.4, DOOR.heading);
      controls.target.copy(dragon.object.position).y += 1;
      camera.position.copy(controls.target).add(view);
    }
    controls.update();
    shade.animate([{ opacity: 1 }, { opacity: 0 }], 600);
  }

  /** Is the dragon on foot at one of the doorways? */
  function update(dragon: Dragon): void {
    const { x, y, z } = dragon.object.position;
    if (dragon.isFlying() || y > 1) return;
    if (inside) {
      if (Math.hypot(x - ROOM.x, z - (ROOM.z + RADIUS - 1.6)) < 0.8) pass(dragon, false);
    } else if (Math.hypot(x - DOOR.x - out.x * 0.6, z - DOOR.z - out.z * 0.6) < 0.8) pass(dragon, true);
  }

  return { update, blocked, holds };
}
