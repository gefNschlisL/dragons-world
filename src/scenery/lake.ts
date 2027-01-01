import * as THREE from 'three';
import { addOutdoor } from './outdoor';
import { windTime } from './wind';

export const LAKE = { x: 11, z: -9, radius: 4.5, depth: 0.9 };
const SLOPE = 3; // width of the sloping shore
const RINGS = 20; // from the middle to the shore
export const WATER_LEVEL = -0.08;
const POINTS = 96; // around the shore

/** The distance from the middle to the shore in each direction: bays and headlands, not a circle. */
function shore(angle: number): number {
  return LAKE.radius * (1 + 0.2 * Math.sin(2 * angle + 0.6) + 0.11 * Math.sin(3 * angle + 2.1) + 0.05 * Math.sin(7 * angle));
}

/** The shore line, shrunk towards the middle: `share` 1 is the shore itself. */
function outline(share = 1): { x: number; z: number }[] {
  return Array.from({ length: POINTS }, (_, i) => {
    const angle = (i / POINTS) * Math.PI * 2;
    const radius = shore(angle) * share;
    return { x: LAKE.x + Math.cos(angle) * radius, z: LAKE.z + Math.sin(angle) * radius };
  });
}

/** The shore line for a flat shape that is later laid down, which turns z around. */
export const lakeOutline = () => outline().map(({ x, z }) => new THREE.Vector2(x, -z));

/** How far the bottom is below the floor: 0 outside the lake. */
export function lakeBottom(x: number, z: number): number {
  const inside = shore(Math.atan2(z - LAKE.z, x - LAKE.x)) - Math.hypot(x - LAKE.x, z - LAKE.z);
  if (inside <= 0) return 0;
  const down = THREE.MathUtils.smoothstep(inside / SLOPE, 0, 1);
  // Mounds and hollows, which fade out towards the shore.
  const bumps = 0.2 * Math.sin(x * 2.1 + z * 0.8) * Math.sin(z * 1.7 - x * 0.6) + 0.08 * Math.sin(x * 4.3) * Math.sin(z * 3.9);
  return Math.min(0, -LAKE.depth * down + bumps * Math.min(1, inside));
}

/** The sandy bottom, darker where it is deeper. */
function createBed(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const sand = new THREE.Color('#c9b277');
  const mud = new THREE.Color('#5f5436');
  const color = new THREE.Color();
  for (let ring = 0; ring <= RINGS; ring++) {
    for (const { x, z } of outline(ring / RINGS)) {
      const y = ring === RINGS ? 0 : lakeBottom(x, z);
      positions.push(x, y, z);
      color.copy(sand).lerp(mud, Math.min(1, -y / LAKE.depth));
      colors.push(color.r, color.g, color.b);
    }
  }
  for (let ring = 0; ring < RINGS; ring++) {
    for (let i = 0; i < POINTS; i++) {
      const a = ring * POINTS + i;
      const b = ring * POINTS + ((i + 1) % POINTS);
      indices.push(a, b + POINTS, a + POINTS, a, b, b + POINTS);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Pebbles that lie on the bottom. */
function createStones(): THREE.Group {
  const stones = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: '#7d8188', roughness: 0.9, flatShading: true });
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 45; i++) {
    const angle = i * 2.4; // spreads them evenly, like seeds in a sunflower
    const radius = shore(angle) * 0.92 * Math.sqrt((i + 0.5) / 45);
    const x = LAKE.x + Math.cos(angle) * radius;
    const z = LAKE.z + Math.sin(angle) * radius;
    const stone = new THREE.Mesh(geometry, material);
    const size = 0.08 + ((i * 7) % 5) * 0.035;
    stone.scale.set(size, size * 0.6, size * 0.8);
    stone.position.set(x, lakeBottom(x, z) + size * 0.2, z);
    stone.rotation.y = i;
    stone.receiveShadow = true;
    stones.add(stone);
  }
  return stones;
}

/** The surface of the water, with rings of points so that waves can move it. */
function createSurface(): THREE.Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let ring = 0; ring <= RINGS; ring++) {
    for (const { x, z } of outline(ring / RINGS)) positions.push(x, WATER_LEVEL, z);
  }
  for (let ring = 0; ring < RINGS; ring++) {
    for (let i = 0; i < POINTS; i++) {
      const a = ring * POINTS + i;
      const b = ring * POINTS + ((i + 1) % POINTS);
      indices.push(a, b + POINTS, a + POINTS, a, b, b + POINTS);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setIndex(indices);

  const material = new THREE.MeshStandardMaterial({ color: '#2f8fd8', roughness: 0.12, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = windTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
      uniform float time;
      // Two gentle waves that cross each other.
      float waveHeight(vec2 p) {
        return 0.028 * sin(p.x * 2.2 + p.y * 0.9 + time * 1.7) + 0.018 * sin(p.y * 3.4 - p.x * 1.3 + time * 2.3);
      }`)
      .replace('#include <beginnormal_vertex>', `
      // The slope of the waves, a little exaggerated so that the light shows them.
      float high = waveHeight(position.xz);
      vec3 objectNormal = normalize(vec3((high - waveHeight(position.xz + vec2(0.1, 0.0))) * 30.0, 1.0, (high - waveHeight(position.xz + vec2(0.0, 0.1))) * 30.0));`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += high;');
  };
  const water = new THREE.Mesh(geometry, material);
  water.receiveShadow = true;
  return water;
}

export function addLake(scene: THREE.Scene): void {
  const bed = new THREE.Mesh(createBed(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  bed.receiveShadow = true;
  addOutdoor(scene, bed, createStones(), createSurface());
}
