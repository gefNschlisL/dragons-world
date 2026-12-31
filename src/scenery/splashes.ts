import * as THREE from 'three';
import { lakeBottom, WATER_LEVEL } from './lake';

const MAX = 500;
const PER_SPLASH = 130;
const GRAVITY = 9;
const JUMP_SPEED = 0.8; // going up or down faster than this through the surface splashes

/** Water that flies up when a dragon jumps out of the lake or lands in it. */
export function createSplashes(scene: THREE.Scene, landed: (x: number, z: number) => void) {
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 6, 5),
    new THREE.MeshStandardMaterial({ color: '#e4f7ff', emissive: '#4aa8e0', emissiveIntensity: 0.3, roughness: 0.2, transparent: true, opacity: 0.85 }),
    MAX,
  );
  mesh.frustumCulled = false;
  mesh.count = 0;
  scene.add(mesh);

  const drops: { position: THREE.Vector3; velocity: THREE.Vector3; size: number }[] = [];
  const placer = new THREE.Object3D();
  let lastY: number | undefined;

  function splash(x: number, z: number): void {
    for (let i = 0; i < PER_SPLASH && drops.length < MAX; i++) {
      const angle = Math.random() * Math.PI * 2;
      const out = 0.6 + Math.random() * 1.6;
      drops.push({
        position: new THREE.Vector3(x + Math.cos(angle) * 0.6, WATER_LEVEL, z + Math.sin(angle) * 0.6),
        velocity: new THREE.Vector3(Math.cos(angle) * out, 1.5 + Math.random() * 2.5, Math.sin(angle) * out),
        size: 0.025 + Math.random() * 0.045,
      });
    }
  }

  return (dt: number, dragon: THREE.Object3D | undefined): void => {
    if (dragon && dt > 0) {
      const { x, y, z } = dragon.position;
      // Its belly is a little above its feet.
      const height = y + 0.4;
      const crossed = lastY !== undefined && (lastY - WATER_LEVEL) * (height - WATER_LEVEL) < 0;
      if (crossed && Math.abs(height - lastY!) / dt > JUMP_SPEED && lakeBottom(x, z) < -0.15) splash(x, z);
      lastY = height;
    }

    for (let i = drops.length - 1; i >= 0; i--) {
      const drop = drops[i]!;
      drop.velocity.y -= GRAVITY * dt;
      drop.position.addScaledVector(drop.velocity, dt);
      if (drop.position.y >= WATER_LEVEL) continue;
      landed(drop.position.x, drop.position.z);
      drops.splice(i, 1);
    }
    drops.forEach((drop, i) => {
      placer.position.copy(drop.position);
      placer.scale.setScalar(drop.size);
      placer.updateMatrix();
      mesh.setMatrixAt(i, placer.matrix);
    });
    mesh.count = drops.length;
    mesh.instanceMatrix.needsUpdate = true;
  };
}
