import * as THREE from 'three';

export function createWorld(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#87b5e5');

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 20),
    new THREE.MeshBasicMaterial({ color: '#5a9e5a' }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const sun = new THREE.DirectionalLight('#ffffff', 2);
  sun.position.set(5, 10, 5);
  scene.add(sun, new THREE.AmbientLight('#ffffff', 1.5));

  return scene;
}
