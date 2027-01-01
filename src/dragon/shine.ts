import * as THREE from 'three';

/** Gives the dragon's skin fine relief, a wet-looking gloss and a soft blue light around its edges. */
export function shine(dragon: THREE.Object3D): void {
  dragon.traverse((child) => {
    if (!(child instanceof THREE.SkinnedMesh)) return;
    const material = child.material as THREE.MeshStandardMaterial;
    material.metalness = 0;
    material.roughness = 0.5;
    material.roughnessMap = null;
    material.bumpMap = material.map; // the light and dark of the picture become scales
    material.bumpScale = 1.2;
    const before = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(0.25, 0.55, 1.0) * pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0) * 0.35;`,
      );
    };
    material.customProgramCacheKey = () => `${key} shine`;
    material.needsUpdate = true;
  });
}
