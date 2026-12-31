import * as THREE from 'three';

const MAX_DROPS = 600;
const DROPS_PER_SECOND = 320;
const MIN_BURST = 0.35; // even a short tap spits a little
const SPEED = 4.5;
const GRAVITY = 9;

interface Drop {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  size: number;
}

/**
 * A stream of drops that leaves the mouth, arcs down and splashes on the ground.
 * `flying` is told where every drop is, and `landed` where one hits the ground.
 */
export function createWater(
  scene: THREE.Scene,
  ground: (x: number, z: number) => number,
  flying: (position: THREE.Vector3) => void,
  landed: (x: number, z: number) => void,
) {
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshStandardMaterial({
      color: '#d4f3ff',
      emissive: '#3a9bd6',
      emissiveIntensity: 0.35,
      roughness: 0.15,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    }),
    MAX_DROPS,
  );
  mesh.frustumCulled = false;
  mesh.count = 0;
  scene.add(mesh);

  const drops: Drop[] = [];
  const placer = new THREE.Object3D();
  const origin = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  let burst = 0;
  let pending = 0;

  const spread = (amount: number) => (Math.random() - 0.5) * amount;

  function add(position: THREE.Vector3, velocity: THREE.Vector3, size: number): void {
    if (drops.length < MAX_DROPS) drops.push({ position, velocity, size });
  }

  return (dt: number, pressed: boolean, mouth: THREE.Object3D): void => {
    burst = pressed ? Math.max(burst, MIN_BURST) : burst;
    if (pressed || burst > 0) {
      burst -= dt;
      mouth.getWorldPosition(origin);
      aim.set(0, 0.12, 1).normalize().applyQuaternion(mouth.getWorldQuaternion(rotation));
      for (pending += DROPS_PER_SECOND * dt; pending >= 1; pending--) {
        const velocity = aim.clone().multiplyScalar(SPEED + spread(0.8));
        velocity.x += spread(0.5);
        velocity.y += spread(0.5);
        velocity.z += spread(0.5);
        // Spread the start times inside the frame, so the stream has no gaps.
        const start = origin.clone().addScaledVector(velocity, Math.random() * dt);
        add(start, velocity, 0.022 + Math.random() * 0.028);
      }
    }

    for (let i = drops.length - 1; i >= 0; i--) {
      const drop = drops[i]!;
      drop.velocity.y -= GRAVITY * dt;
      drop.position.addScaledVector(drop.velocity, dt);
      flying(drop.position);
      const floor = ground(drop.position.x, drop.position.z);
      if (drop.position.y > floor + 0.02) continue;
      landed(drop.position.x, drop.position.z);
      const hit = drop.position.y > floor - 0.3 ? floor : drop.position.y; // much lower: it hit a side
      drops.splice(i, 1);
      // A big drop breaks into small ones that bounce up.
      if (drop.size > 0.035) {
        for (let k = 0; k < 2; k++) {
          add(
            new THREE.Vector3(drop.position.x, hit + 0.03, drop.position.z),
            new THREE.Vector3(spread(1.8), 0.7 + Math.random(), spread(1.8)),
            drop.size * 0.45,
          );
        }
      }
    }

    drops.forEach((drop, i) => {
      placer.position.copy(drop.position);
      placer.lookAt(aim.copy(drop.position).add(drop.velocity));
      placer.scale.set(drop.size, drop.size, drop.size * 2); // stretched along its movement
      placer.updateMatrix();
      mesh.setMatrixAt(i, placer.matrix);
    });
    mesh.count = drops.length;
    mesh.instanceMatrix.needsUpdate = true;
  };
}
