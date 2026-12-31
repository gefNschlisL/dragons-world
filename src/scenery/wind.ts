import * as THREE from 'three';

// Shared by every plant: the same wind, and the same dragon walking through.
const uniforms = {
  time: { value: 0 },
  walker: { value: new THREE.Vector3(0, 100, 0) },
  clearing: { value: new THREE.Vector3(0, 0, 0) }, // x, z, radius
};

/** No plants grow in this circle. */
export function clearPlants(x: number, z: number, radius: number): void {
  uniforms.clearing.value.set(x, z, radius);
}

/** The clock of the wind, for other things that it moves. */
export const windTime = uniforms.time;

export function updateWind(dt: number, dragon: THREE.Object3D | undefined): void {
  uniforms.time.value += dt;
  if (dragon) uniforms.walker.value.copy(dragon.position);
}

/**
 * A material for plants (instanced, placed and resized but not turned) that sway in the wind and
 * bend away from a walking dragon. `height` is the height of the plant before resizing.
 */
export function createSwayingMaterial(height: number): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float time;\nuniform vec3 walker;\nuniform vec3 clearing;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 root = instanceMatrix[3].xyz;
        float size = instanceMatrix[0].x;
        float tip = position.y / ${height.toFixed(2)}; // 0 at the root, which stays put
        // Wind: waves that travel over the field, with a small quick shiver.
        float wave = sin(time * 1.8 + root.x * 0.45 + root.z * 0.3);
        float shiver = sin(time * 4.3 + root.x * 2.1 + root.z * 1.7);
        vec2 push = vec2(1.0, 0.6) * (0.09 + wave * 0.11 + shiver * 0.025);
        // A dragon on the ground pushes the plants away and flattens them.
        vec2 away = root.xz - walker.xz;
        float near = (1.0 - smoothstep(0.4, 1.4, length(away))) * (1.0 - smoothstep(0.5, 1.5, walker.y));
        push += normalize(away + 0.001) * near * 0.45;
        transformed.xz += push * tip * tip / size;
        transformed.y *= 1.0 - near * 0.6;
        if (distance(root.xz, clearing.xy) < clearing.z) transformed = vec3(0.0);`,
      );
  };
  // Plants of different heights need different programs.
  material.customProgramCacheKey = () => `sway ${height}`;
  return material;
}
