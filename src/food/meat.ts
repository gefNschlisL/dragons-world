import * as THREE from 'three';

/** A piece of meat on a bone, built from simple shapes. */
export function createMeat(): THREE.Group {
  const meat = new THREE.MeshStandardMaterial({ color: '#b5523b', roughness: 0.6 });
  const bone = new THREE.MeshStandardMaterial({ color: '#f4ead5', roughness: 0.8 });
  const piece = new THREE.Group();

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), meat);
  body.scale.set(1.3, 1, 1);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.45, 8), bone);
  stick.rotation.z = Math.PI / 2;
  stick.position.x = 0.48;
  piece.add(body, stick);
  for (const z of [-0.07, 0.07]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), bone);
    knob.position.set(0.72, 0, z);
    piece.add(knob);
  }
  return piece;
}
