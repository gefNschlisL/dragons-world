import * as THREE from 'three';

const DRIES_IN = 3 * 60; // seconds
const SIZE = 256; // cells along each side of the map
const WORLD = 40; // the map covers the floor
const SPLASH = 0.35; // how far one drop wets
const REFRESH = 0.5; // seconds between drying steps

// How wet each spot of the world is, seen from above: 0 dry, 1 soaked.
const levels = new Float32Array(SIZE * SIZE);
const pixels = new Uint8Array(SIZE * SIZE);
const map = new THREE.DataTexture(pixels, SIZE, SIZE, THREE.RedFormat);
map.magFilter = map.minFilter = THREE.LinearFilter;
map.needsUpdate = true;
let changed = false;
let last = Date.now();

/** Water has landed here. */
export function soak(x: number, z: number): void {
  const cell = WORLD / SIZE;
  const reach = Math.ceil(SPLASH / cell);
  const column = Math.floor((x + WORLD / 2) / cell);
  const row = Math.floor((z + WORLD / 2) / cell);
  for (let j = Math.max(0, row - reach); j <= Math.min(SIZE - 1, row + reach); j++) {
    for (let i = Math.max(0, column - reach); i <= Math.min(SIZE - 1, column + reach); i++) {
      if (Math.hypot(i - column, j - row) > reach) continue;
      levels[j * SIZE + i] = 1;
      pixels[j * SIZE + i] = 255;
      changed = true;
    }
  }
}

/** Call every frame: dries everything a little. */
export function dry(): void {
  const seconds = (Date.now() - last) / 1000;
  if (seconds >= REFRESH) {
    last += seconds * 1000;
    for (let i = 0; i < levels.length; i++) {
      if (levels[i] === 0) continue;
      levels[i] = Math.max(0, levels[i]! - seconds / DRIES_IN);
      // Stays clearly wet for most of the time, and fades out at the end.
      pixels[i] = Math.round(Math.sqrt(levels[i]!) * 255);
      changed = true;
    }
  }
  if (changed) map.needsUpdate = true;
  changed = false;
}

/** Makes a material turn darker and bluer where the world is wet. */
export function wettable<T extends THREE.Material>(material: T): T {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.wetMap = { value: map };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 wetPlace;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 wetPoint = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        wetPoint = instanceMatrix * wetPoint;
        #endif
        wetPlace = (modelMatrix * wetPoint).xz / ${WORLD.toFixed(1)} + 0.5;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 wetPlace;\nuniform sampler2D wetMap;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.52, 0.7), texture2D(wetMap, wetPlace).r);');
  };
  material.customProgramCacheKey = () => `${key} wet`;
  return material;
}
