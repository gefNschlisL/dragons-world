import * as THREE from 'three';
import { wettable } from '../scenery/wetness';

// The color at the foot and at the tip, and the light it gives off.
const COLORS = {
  blue: { deep: '#4a6488', pale: '#d4ecff', glow: '#5c86b8' },
  purple: { deep: '#4b1f80', pale: '#c98bff', glow: '#7a2fd0' },
};
type Color = keyof typeof COLORS;

/** A six sided pillar with a pointed tip, darker at the foot, standing on (0, 0, 0). */
function pillar(radius: number, height: number, { deep, pale }: (typeof COLORS)[Color]): THREE.BufferGeometry {
  const from = new THREE.Color(deep);
  const to = new THREE.Color(pale);
  const profile = [
    new THREE.Vector2(radius * 0.75, 0),
    new THREE.Vector2(radius, height * 0.72),
    new THREE.Vector2(0, height),
  ];
  const geometry = new THREE.LatheGeometry(profile, 6).toNonIndexed();
  const position = geometry.getAttribute('position');
  const colors: number[] = [];
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    color.lerpColors(from, to, position.getY(i) / height);
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const glass = (glow: string) =>
  new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.15,
    flatShading: true,
    transparent: true,
    opacity: 0.85,
    emissive: glow,
    emissiveIntensity: 0.3,
  });
const materials = { blue: wettable(glass(COLORS.blue.glow)), purple: wettable(glass(COLORS.purple.glow)) };

// Where each pillar of a cluster stands (x, z), how thick and tall it is, and how it leans (towards x, z).
const PILLARS = [
  { x: 0, z: 0, radius: 0.27, height: 2.3, leanX: -0.08, leanZ: 0 },
  { x: 0.42, z: 0.05, radius: 0.17, height: 1.35, leanX: 0.22, leanZ: 0.05 },
  { x: 0.7, z: 0.2, radius: 0.12, height: 1.05, leanX: 0.35, leanZ: 0.15 },
  { x: -0.45, z: 0.15, radius: 0.19, height: 0.95, leanX: -0.55, leanZ: 0.2 },
  { x: -0.6, z: -0.1, radius: 0.13, height: 0.8, leanX: -1.05, leanZ: -0.1 },
  { x: -0.15, z: 0.4, radius: 0.12, height: 0.7, leanX: -0.3, leanZ: 0.6 },
  { x: 0.25, z: 0.45, radius: 0.1, height: 0.55, leanX: 0.4, leanZ: 0.7 },
  { x: 0.2, z: -0.35, radius: 0.16, height: 1.2, leanX: 0.15, leanZ: -0.3 },
];

/** A bunch of see-through crystals growing out of one spot, like the ones on the mountain. */
export function createCrystals(color: Color): THREE.Group {
  const cluster = new THREE.Group();
  for (const { x, z, radius, height, leanX, leanZ } of PILLARS) {
    const crystal = new THREE.Mesh(pillar(radius, height, COLORS[color]), materials[color]);
    crystal.position.set(x, 0, z);
    crystal.rotation.set(leanZ, 0, -leanX);
    cluster.add(crystal);
  }
  return cluster;
}
