import * as THREE from 'three';
import { createCamera } from './camera';
import { createClock } from './clock';
import { createDayNight } from './dayNight';
import { loadDragon, type Dragon } from './dragon/dragon';
import { createFlyButton } from './flyButton';
import { createFood } from './food';
import { createHunger } from './hunger';
import { waterDragon } from './dragon/shapes';
import { createInput } from './input';
import { addMountain, type Ground } from './mountain';
import { createSelection } from './selection';
import { createSound } from './sound';
import { createWater } from './water';
import { addShadows, createWorld } from './world';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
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
let updateFood: ReturnType<typeof createFood> | undefined;
addMountain(scene).then((mountain) => {
  ground = mountain;
  updateFood = createFood(scene, mountain); // only now, so that no food lands inside the mountain
});
const updateClock = createClock();
const updateHunger = createHunger();
let hungry = false; // the game starts with a full stomach
const sound = createSound();
const readInput = createInput();
const updateWater = createWater(scene);
const timer = new THREE.Timer();
const dragons: Dragon[] = [];

for (const [shape, x] of [[waterDragon, 9]] as const) {
  loadDragon(shape).then((dragon) => {
    dragon.object.position.set(x, 0, 8); // in front of the mountain
    dragons.push(dragon);
    addShadows(dragon.object);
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
    const bites = dragon.update(chosen ? input : idle, dt, ground);
    if (bites) sound.bite();
    if (dragon.mouth) updateWater(dt, chosen && input.spit, dragon.mouth);
  }
  updateFlyButton();
  const { isNight, secondsLeft } = updateSky(camera);
  updateClock(isNight, secondsLeft);
  const meals = updateFood?.(dragons, hungry) ?? 0;
  sound.spit(input.spit && !!selection()?.mouth);
  hungry = updateHunger(meals);
  renderer.render(scene, camera);
});
