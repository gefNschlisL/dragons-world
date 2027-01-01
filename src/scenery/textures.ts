import * as THREE from 'three';

// Surfaces painted in code: each picture repeats without a seam. Its colour multiplies the
// material's own colour, and its light and dark also make the bumps.
const SIZE = 512;

const random = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/** Smooth noise from 0 to 1 that repeats every `cells` squares. */
function noise(u: number, v: number, cells: number): number {
  const x = u * cells;
  const y = v * cells;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const ease = (t: number) => t * t * (3 - 2 * t);
  const at = (i: number, j: number) => random(i % cells, j % cells);
  const top = THREE.MathUtils.lerp(at(x0, y0), at(x0 + 1, y0), ease(x - x0));
  const bottom = THREE.MathUtils.lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), ease(x - x0));
  return THREE.MathUtils.lerp(top, bottom, ease(y - y0));
}

/** Several sizes of noise on top of each other. */
function grain(u: number, v: number, cells: number): number {
  let sum = 0;
  for (let i = 0; i < 5; i++) sum += noise(u, v, cells << i) / (2 << i);
  return sum / 0.97;
}

function paint(color: (u: number, v: number) => [number, number, number]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d')!;
  const picture = context.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const [r, g, b] = color(x / SIZE, y / SIZE);
      picture.data.set([r * 255, g * 255, b * 255, 255], (y * SIZE + x) * 4);
    }
  }
  context.putImageData(picture, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** Stone: blotches, fine grain and dark winding cracks. */
function rockColor(u: number, v: number): [number, number, number] {
  const crack = Math.abs(grain(u + grain(u, v, 8) * 0.08, v, 5) - 0.5) < 0.018 ? 0.55 : 1;
  const light = (0.5 + grain(u, v, 6) * 0.75 + (random(u * SIZE, v * SIZE) - 0.5) * 0.14) * crack;
  const warm = grain(v, u, 4) - 0.5;
  return [light + warm * 0.12, light, light - warm * 0.1];
}

/** Earth under the grass: darker and lighter patches, bare brown spots and little pebbles. */
function groundColor(u: number, v: number): [number, number, number] {
  const light = 0.55 + grain(u, v, 5) * 0.65 + (random(u * SIZE, v * SIZE) - 0.5) * 0.3;
  const bare = THREE.MathUtils.smoothstep(grain(v + 0.3, u, 4), 0.56, 0.72);
  const pebble = noise(u, v, 96) > 0.84 ? 0.25 : 0;
  return [light * (1 + bare * 0.55) + pebble, light * (1 - bare * 0.08) + pebble, light * (1 - bare * 0.25) + pebble];
}

/** Wood: long wavy fibres. */
function woodColor(u: number, v: number): [number, number, number] {
  const ring = Math.sin((u * 14 + grain(u, v, 4) * 2.5) * Math.PI * 2);
  const light = 0.75 + ring * 0.18 + (noise(u, v, 128) - 0.5) * 0.25;
  return [light, light * 0.97, light * 0.93];
}

/** Fur: short soft strands. */
function furColor(u: number, v: number): [number, number, number] {
  const light = 0.72 + noise(u * 1, v, 128) * 0.22 + grain(u, v, 12) * 0.22;
  return [light, light * 0.98, light * 0.96];
}

const painted = new Map<string, THREE.CanvasTexture>();

/** Gives a material the look of a surface, repeated `across` by `along` times. */
export function surface<T extends THREE.MeshStandardMaterial | THREE.MeshLambertMaterial>(
  material: T,
  kind: 'rock' | 'ground' | 'wood' | 'fur',
  across: number,
  along = across,
  depth = 3,
): T {
  if (!painted.has(kind)) painted.set(kind, paint({ rock: rockColor, ground: groundColor, wood: woodColor, fur: furColor }[kind]));
  const texture = painted.get(kind)!.clone(); // the picture is shared, the repeating is not
  texture.repeat.set(across, along);
  material.map = texture;
  material.bumpMap = texture;
  material.bumpScale = depth;
  return material;
}
