import * as THREE from 'three';
import { createCamera } from './camera';
import { loadDragon, type Dragon } from './dragon/dragon';
import { createInput } from './input';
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
let dragon: Dragon | undefined;

loadDragon().then((loaded) => {
  dragon = loaded;
  scene.add(dragon.object);
});

renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.1);
  const input = readInput();
  if (dragon) {
    dragon.update(camera, input, dt);
    updateWater(dt, input.spit, dragon.mouth);
  }
  renderer.render(scene, camera);
});
