import * as THREE from 'three';

const DRIES_IN = 3 * 60; // seconds
const CELL = 40 / 256; // size of one square of the map
// The map covers the floor, and further along z also the cave.
const LEFT = -20;
const BACK = -20;
const COLUMNS = 256;
const ROWS = 845; // up to z = 112
const SPLASH = 0.35; // how far one drop wets
const REFRESH = 0.5; // seconds between drying steps

// How wet each spot of the world is, seen from above: 0 dry, 1 soaked.
const levels = new Float32Array(COLUMNS * ROWS);
const pixels = new Uint8Array(COLUMNS * ROWS);
const map = new THREE.DataTexture(pixels, COLUMNS, ROWS, THREE.RedFormat);
map.magFilter = map.minFilter = THREE.LinearFilter;
map.needsUpdate = true;
let changed = false;
let last = Date.now();

/** Water has landed here. */
export function soak(x: number, z: number): void {
  const reach = Math.ceil(SPLASH / CELL);
  const column = Math.floor((x - LEFT) / CELL);
  const row = Math.floor((z - BACK) / CELL);
  for (let j = Math.max(0, row - reach); j <= Math.min(ROWS - 1, row + reach); j++) {
    for (let i = Math.max(0, column - reach); i <= Math.min(COLUMNS - 1, column + reach); i++) {
      if (Math.hypot(i - column, j - row) > reach) continue;
      levels[j * COLUMNS + i] = 1;
      pixels[j * COLUMNS + i] = 255;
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
        wetPlace = ((modelMatrix * wetPoint).xz - vec2(${LEFT.toFixed(1)}, ${BACK.toFixed(1)})) / vec2(${(COLUMNS * CELL).toFixed(4)}, ${(ROWS * CELL).toFixed(4)});`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 wetPlace;\nuniform sampler2D wetMap;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.52, 0.7), texture2D(wetMap, wetPlace).r);');
  };
  material.customProgramCacheKey = () => `${key} wet`;
  return material;
}
