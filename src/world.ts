import * as THREE from 'three';

export function createWorld() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#87b5e5');

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshBasicMaterial({ color: '#5a9e5a' }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const sunLight = new THREE.DirectionalLight('#ffffff', 2);
  sunLight.position.set(5, 10, 5);
  const ambient = new THREE.AmbientLight('#ffffff', 1.5);
  scene.add(sunLight, ambient);

  return { scene, floor: floor.material, sunLight, ambient };
}

export type World = ReturnType<typeof createWorld>;
