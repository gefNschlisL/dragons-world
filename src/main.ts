import * as THREE from 'three';
import { createCamera } from './camera';
import { createCamp } from './camp/camp';
import { createGameOver } from './gameOver';
import { createCave } from './cave/cave';
import { createClock } from './clock';
import { createDayNight } from './dayNight';
import { loadDragon, type Dragon } from './dragon/dragon';
import { createPrey } from './food/prey';
import { createCooking } from './food/cooking';
import { LAKE, lakeBottom } from './scenery/lake';
import { createHunt } from './hunt';
import { waterDragon } from './dragon/shapes';
import { createInput } from './input';
import { createPointer } from './pointer';
import { addMountain, type Ground } from './mountain';
import { addFlowers, type Flowers } from './scenery/flowers';
import { createFlowerButton } from './food/flowerButton';
import { createGrass } from './scenery/grass';
import { addScenery, withScenery } from './scenery/scenery';
import { createSplashes } from './scenery/splashes';
import { dry, soak } from './scenery/wetness';
import { createWaterfall, sweep } from './scenery/waterfall';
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
const { camera, controls, follow } = createCamera(renderer.domElement, () => (selection() ?? dragons[0])?.object, () => (selection() ?? dragons[0])?.mouth, () => {
  const dragon = selection() ?? dragons[0];
  if (!dragon?.isFlying()) return 0;
  const { x, y, z } = dragon.object.position;
  return y - Math.max(ground(x, z), cave.height(x, z));
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

addScenery(scene);
let ground: Ground = withScenery(() => 0); // until the mountain has loaded
let updatePrey: ReturnType<typeof createPrey> | undefined;
let updateGrass: ReturnType<typeof createGrass> | undefined;
let updateWaterfall: ReturnType<typeof createWaterfall> | undefined;
let flowers: Flowers | undefined;
addMountain(scene).then((mountain) => {
  ground = withScenery(mountain);
  updateGrass = createGrass(scene, ground, world.floor); // none grows under the mountain
  flowers = addFlowers(scene, ground);
  updateWaterfall = createWaterfall(scene, ground);
  updatePrey = createPrey(scene, ground, camp.blocked, cooking.take); // only now, so that no animal lands inside the mountain
});
const camp = createCamp(scene, () => ground, () => dragons[0]?.object);
const updateSplashes = createSplashes(scene, camp.wet);
const cave = createCave(scene, camera, controls);
const updateClock = createClock();
const updateStats = createStats();
const updateStatusBars = createStatusBars();
let hungry = false; // the game starts with a full stomach
const TIRED = 0.2; // with less energy than this it drags its feet
let tired = false;
let napping = false; // ran out of energy, and sleeps until it is full again
const hunt = createHunt((x, z, y) => camp.blocked(x, z, y) || camp.inFire(new THREE.Vector3(x, y, z))); // not through the fire
const cooking = createCooking();
const updateFlowerButton = createFlowerButton();
const sound = createSound();
const showGameOver = createGameOver();
let dead = false;
createPointer(sound.click);
const readInput = createInput();
const updateWater = createWater(
  scene,
  (x, z) => Math.max(ground(x, z), cave.height(x, z)),
  (drop) => updatePrey?.splash(drop),
  (x, z) => {
    soak(x, z);
    camp.wet(x, z);
    cave.wet(x, z);
  },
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
const inLake = (dragon: Dragon) => !dragon.isFlying() && lakeBottom(dragon.object.position.x, dragon.object.position.z) < -0.15;
const byFire = (dragon: Dragon) => !dragon.isFlying() && camp.byFire(dragon.object.position);
const lake = new THREE.Vector3(LAKE.x, 0, LAKE.z);

/** Where a hunting dragon goes now: to an animal, to the lake, to the fire, or nowhere. */
function huntGoal(dragon: Dragon): THREE.Vector3 | undefined {
  if (cave.holds(dragon.object.position)) return undefined;
  const step = cooking.step();
  if (!step) return updatePrey?.nearest(dragon.object.position);
  if (step === 'wash') return inLake(dragon) ? undefined : lake;
  if (step === 'roast') return byFire(dragon) ? undefined : camp.fireSpot();
  return undefined; // it waits for the food to cool
}

renderer.setAnimationLoop((time) => {
  if (dead) return; // the world stands still behind the end screen
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.1);
  const input = readInput();
  let bites = 0;
  let activity: Activity = 'resting';
  let burning = false;
  for (const dragon of dragons) {
    const chosen = dragon === selection();
    if (napping && dragon.isFlying()) dragon.toggleFlight(); // comes down to sleep
    const arrows = napping ? idle : hunt(dragon, chosen ? input : idle, hungry, () => huntGoal(dragon));
    if (chosen && input.flip && !napping) dragon.flip();
    if (dragon.lurk(chosen && input.jump && !napping, dt)) sound.growl();
    const { x, z } = dragon.object.position;
    const fast = chosen && input.fast && !tired && !napping;
    if (chosen || dragons.length === 1) updateFlowerButton(dragon, flowers, hungry && !napping && !cooking.holding());
    cooking.update(dragon, inLake(dragon), byFire(dragon), dt);
    if (dragon.update({ ...arrows, fast, slow: tired }, dt, ground, camp.blocked, napping || camp.inside(dragon.object.position))) {
      sound.bite();
      bites++;
    }
    const walked = Math.hypot(dragon.object.position.x - x, dragon.object.position.z - z) > 0.001;
    activity = fast && walked ? 'sprinting' : dragon.isFlying() ? 'flying' : walked ? 'walking' : dragon.isAsleep() ? 'sleeping' : 'resting';
    burning = camp.inFire(dragon.object.position);
    if (cave.update(dragon)) burning = true; // the monster hurts like fire
    if (!dragon.isFlying()) sweep(dragon.object.position, dt);
    if (dragon.mouth) updateWater(dt, chosen && input.spit, dragon.mouth);
  }
  const view = follow(dt);
  dry();
  updateSplashes(dt, dragons[0]?.object);
  camp.update(dt);
  updateWind(dt, dragons[0]?.object);
  updateGrass?.();
  updateWaterfall?.(dt);
  const { isNight, secondsLeft } = updateSky(view);
  updateClock(isNight, secondsLeft);
  updatePrey?.update(dragons, hungry && !cooking.holding(), dt);
  sound.spit(input.spit && !!selection()?.mouth);
  const stats = updateStats(bites / 3, activity, burning); // a meal is three bites
  if (hungry && stats.food >= FULL) sound.fart(); // it has just eaten its fill
  hungry = stats.food < FULL;
  tired = stats.energy < TIRED;
  if (stats.energy === 0) napping = true;
  else if (stats.energy >= FULL) napping = false;
  updateStatusBars(stats, dragons[0]?.object, view);
  if (stats.health === 0) {
    dead = true;
    sound.spit(false);
    showGameOver();
  }
  renderer.render(scene, view);
});
