import * as THREE from 'three';
import { addOutdoor } from './outdoor';
import type { Ground } from '../mountain';
import { WATER_LEVEL } from './lake';

// The water runs along this line, from high on the mountain into the lake.
const FROM_X = 0.4;
const TO_X = 7.4;
const Z = -9;
const STEP = 0.2;
const BENDS = 0.25; // how far it winds to the sides
const FOAM = 70; // white bubbles where it lands and where it reaches the lake
const CURRENT = 3.5; // how fast it sweeps along: faster than a dragon can walk against
const LETS_GO = 8.6; // well inside the lake

const middle = (x: number): number => Z + Math.sin(x * 1.7) * BENDS;
const halfWidth = (x: number): number => THREE.MathUtils.lerp(0.4, 0.85, (x - FROM_X) / (TO_X - FROM_X));

/** Is this spot under the water on its way to the lake? Nothing grows there. */
export function inStream(x: number, z: number): boolean {
  return x > FROM_X && x < TO_X && Math.abs(z - middle(x)) < halfWidth(x) + 0.2;
}

/** Whoever stands in the water is swept down to the lake. */
export function sweep(position: THREE.Vector3, dt: number): void {
  const { x, z } = position;
  if (x <= FROM_X || x >= LETS_GO || Math.abs(z - middle(x)) >= halfWidth(x) + 0.2) return;
  position.x += CURRENT * dt;
  // Towards the middle of the stream, so that it is not thrown out at a bend.
  position.z = THREE.MathUtils.damp(z, middle(position.x), 6, dt);
}

/** White streaks on blue, painted on a canvas. It repeats, so it can slide forever. */
function createStreaks(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const paint = canvas.getContext('2d')!;
  paint.fillStyle = '#4aa8e6';
  paint.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 90; i++) {
    paint.fillStyle = `rgba(235, 250, 255, ${0.2 + Math.random() * 0.6})`;
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    const long = 10 + Math.random() * 40;
    const wide = 1 + Math.random() * 3;
    paint.fillRect(x, y, wide, long);
    paint.fillRect(x, y - 128, wide, long); // the part that runs off the bottom comes in at the top
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** A waterfall down the mountain and a short stream to the lake. Returns a function to call every frame. */
export function createWaterfall(scene: THREE.Scene, ground: Ground) {
  const positions: number[] = [];
  const places: number[] = [];
  const indices: number[] = [];
  const path: THREE.Vector3[] = [];
  let y = Infinity;
  let along = 0;
  const count = Math.round((TO_X - FROM_X) / STEP);
  for (let i = 0; i <= count; i++) {
    const x = FROM_X + i * STEP;
    const z = middle(x);
    const half = halfWidth(x);
    // Above the highest rock across its width, and water never climbs back up.
    const rock = Math.max(...[-1, -0.5, 0, 0.5, 1].map((side) => ground(x, z + side * half)));
    y = Math.min(y, Math.max(WATER_LEVEL, rock) + 0.07);
    const point = new THREE.Vector3(x, y, z);
    if (i > 0) along += point.distanceTo(path[i - 1]!);
    path.push(point);
    positions.push(x, y, z - half, x, y, z + half);
    places.push(0, -along / 2, 1, -along / 2);
    if (i > 0) indices.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(places, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const streaks = createStreaks();
  const water = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ map: streaks, roughness: 0.15, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
  );
  water.receiveShadow = true;

  // Foam at the foot of the fall (the first spot on flat ground) and at the lake.
  const foot = path.find((p) => p.y < 0.2) ?? path[path.length - 1]!;
  const spots = [foot, path[path.length - 1]!];
  const foam = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 6, 5),
    new THREE.MeshStandardMaterial({ color: '#f2fbff', emissive: '#7fc4ea', emissiveIntensity: 0.3, transparent: true, opacity: 0.85 }),
    FOAM,
  );
  foam.frustumCulled = false;
  addOutdoor(scene, water, foam);

  const bubble = new THREE.Object3D();
  let time = 0;
  return (dt: number): void => {
    time += dt;
    streaks.offset.y = (time * 1.1) % 1;
    for (let i = 0; i < FOAM; i++) {
      const spot = spots[i % 2]!;
      const age = (time * (1 + (i % 5) * 0.15) + i * 0.137) % 1; // each bubble rises, falls and starts again
      const angle = i * 2.4;
      const out = 0.15 + age * 0.7;
      bubble.position.set(spot.x + Math.cos(angle) * out * 0.6, spot.y + Math.sin(age * Math.PI) * (i % 2 ? 0.15 : 0.55), spot.z + Math.sin(angle) * out);
      bubble.scale.setScalar(0.09 * (1 - age) + 0.02);
      bubble.updateMatrix();
      foam.setMatrixAt(i, bubble.matrix);
    }
    foam.instanceMatrix.needsUpdate = true;
  };
}
