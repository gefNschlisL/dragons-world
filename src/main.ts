import * as THREE from 'three';
import { createCamera } from './camera';
import { createCamp, type Blocked } from './camp/camp';
import { createCave } from './cave/cave';
import { createClock } from './clock';
import { createDayNight } from './dayNight';
import { loadDragon, type Dragon } from './dragon/dragon';
import { createPrey } from './food/prey';
import { createHunt } from './hunt';
import { waterDragon } from './dragon/shapes';
import { createInput } from './input';
import { createPointer } from './pointer';
import { addMountain, type Ground } from './mountain';
import { addFlowers } from './scenery/flowers';
import { createGrass } from './scenery/grass';
import { addScenery, withScenery } from './scenery/scenery';
import { createSplashes } from './scenery/splashes';
import { dry, soak } from './scenery/wetness';
import { updateWind } from './scenery/wind';
import { createSelection } from './selection';
import { createSound } from './sound';
import { createStats, FULL, type Activity } from './status/stats';
import { createStatusBars } from './status/statusBars';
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
const { camera, controls } = createCamera(renderer.domElement, () => (selection() ?? dragons[0])?.object);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

addScenery(scene);
let ground: Ground = withScenery(() => 0); // until the mountain has loaded
let updatePrey: ReturnType<typeof createPrey> | undefined;
let updateGrass: ReturnType<typeof createGrass> | undefined;
addMountain(scene).then((mountain) => {
  ground = withScenery(mountain);
  updateGrass = createGrass(scene, ground, world.floor); // none grows under the mountain
  addFlowers(scene, ground);
  updatePrey = createPrey(scene, ground, camp.blocked); // only now, so that no animal lands inside the mountain
});
const updateSplashes = createSplashes(scene);
const camp = createCamp(scene, () => ground, () => dragons[0]?.object);
const cave = createCave(scene, camera, controls);
const blocked: Blocked = (x, z, y) => camp.blocked(x, z, y) || cave.blocked(x, z, y);
const updateClock = createClock();
const updateStats = createStats();
const updateStatusBars = createStatusBars();
let hungry = false; // the game starts with a full stomach
const hunt = createHunt(blocked);
const sound = createSound();
createPointer(sound.click);
const readInput = createInput();
const updateWater = createWater(
  scene,
  (x, z) => ground(x, z),
  (drop) => updatePrey?.splash(drop),
  soak,
);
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
const idle = { right: 0, forward: 0, rise: false };

renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.1);
  const input = readInput();
  let bites = 0;
  let activity: Activity = 'resting';
  let burning = false;
  for (const dragon of dragons) {
    const chosen = dragon === selection();
    const arrows = hunt(dragon, chosen ? input : idle, hungry, (from) => (cave.holds(from) ? undefined : updatePrey?.nearest(from)));
    if (chosen && input.flip) dragon.flip();
    if (dragon.lurk(chosen && input.jump, dt)) sound.growl();
    const { x, z } = dragon.object.position;
    if (dragon.update(arrows, dt, ground, blocked, camp.inside(dragon.object.position))) {
      sound.bite();
      bites++;
    }
    const walked = Math.hypot(dragon.object.position.x - x, dragon.object.position.z - z) > 0.001;
    activity = dragon.isFlying() ? 'flying' : walked ? 'walking' : dragon.isAsleep() ? 'sleeping' : 'resting';
    burning = camp.inFire(dragon.object.position);
    cave.update(dragon);
    if (dragon.mouth) updateWater(dt, chosen && input.spit, dragon.mouth);
  }
  dry();
  updateSplashes(dt, dragons[0]?.object);
  camp.update(dt);
  updateWind(dt, dragons[0]?.object);
  updateGrass?.();
  const { isNight, secondsLeft } = updateSky(camera);
  updateClock(isNight, secondsLeft);
  updatePrey?.update(dragons, hungry, dt);
  sound.spit(input.spit && !!selection()?.mouth);
  const stats = updateStats(bites / 3, activity, burning); // a meal is three bites
  hungry = stats.food < FULL;
  updateStatusBars(stats, dragons[0]?.object, camera);
  renderer.render(scene, camera);
});
