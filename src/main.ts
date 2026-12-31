import * as THREE from 'three';
import { createCamera } from './camera';
import { createDayNight } from './dayNight';
import { loadDragon, type Dragon } from './dragon/dragon';
import { createFlyButton } from './flyButton';
import { waterDragon } from './dragon/shapes';
import { createInput } from './input';
import { addMountain, type Ground } from './mountain';
import { createSelection } from './selection';
import { createWater } from './water';
import { createWorld } from './world';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const world = createWorld();
const { scene } = world;
const updateSky = createDayNight(world);
const { camera } = createCamera(renderer.domElement);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let ground: Ground = () => 0; // flat until the mountain has loaded
addMountain(scene).then((mountain) => (ground = mountain));
const readInput = createInput();
const updateWater = createWater(scene);
const timer = new THREE.Timer();
const dragons: Dragon[] = [];

for (const [shape, x] of [[waterDragon, 9]] as const) {
  loadDragon(shape).then((dragon) => {
    dragon.object.position.set(x, 0, 8); // in front of the mountain
    dragons.push(dragon);
    scene.add(dragon.object);
  });
}

const selection = createSelection(renderer.domElement, camera, dragons);
const updateFlyButton = createFlyButton(() =>
  selection.clicked() || selection()?.isFlying() ? selection() : undefined,
);
const idle = { right: 0, forward: 0, rise: false };

renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.1);
  const input = readInput();
  for (const dragon of dragons) {
    const chosen = dragon === selection();
    dragon.update(camera, chosen ? input : idle, dt, ground);
    if (dragon.mouth) updateWater(dt, chosen && input.spit, dragon.mouth);
  }
  updateFlyButton();
  updateSky(camera);
  renderer.render(scene, camera);
});
