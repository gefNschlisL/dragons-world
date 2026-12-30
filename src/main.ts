import * as THREE from 'three';
import { createCamera } from './camera';
import { loadDragon, type Dragon } from './dragon/dragon';
import { babyDragon, waterDragon } from './dragon/shapes';
import { createInput } from './input';
import { createSelection } from './selection';
import { createWater } from './water';
import { createWorld } from './world';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const scene = createWorld();
const { camera } = createCamera(renderer.domElement);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const readInput = createInput();
const updateWater = createWater(scene);
const timer = new THREE.Timer();
const dragons: Dragon[] = [];

for (const [shape, x] of [[babyDragon, -1.3], [waterDragon, 1.3]] as const) {
  loadDragon(shape).then((dragon) => {
    dragon.object.position.x = x;
    dragons.push(dragon);
    scene.add(dragon.object);
  });
}

const selection = createSelection(renderer.domElement, camera, dragons);
const idle = { right: 0, forward: 0 };

renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.1);
  const input = readInput();
  for (const dragon of dragons) {
    const chosen = dragon === selection();
    dragon.update(camera, chosen ? input : idle, dt);
    if (dragon.mouth) updateWater(dt, chosen && input.spit, dragon.mouth);
  }
  renderer.render(scene, camera);
});
