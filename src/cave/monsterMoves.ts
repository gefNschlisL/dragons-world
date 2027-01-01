import type * as THREE from 'three';

/**
 * The model is one piece of stone without a skeleton, so its legs and jaw are moved in the
 * shader, each found by where it is: the legs below, the jaw in front.
 * The numbers fit monster.glb when it stands 3.3 high, centred, looking towards +z.
 */
export function createMoves() {
  // Radians. A negative leg angle swings it forward and up.
  const uniforms = {
    leftLeg: { value: 0 },
    rightLeg: { value: 0 },
    jaw: { value: 0 },
    glow: { value: 1 }, // of the orange cracks and eyes; near 0 they are dark
  };

  /** With `still`, only the fire's glow reaches the material: for the arms, which are turned whole. */
  function apply(material: THREE.MeshStandardMaterial, still = false): void {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, still ? { leftLeg: { value: 0 }, rightLeg: { value: 0 }, jaw: { value: 0 } } : {});
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
        uniform float leftLeg, rightLeg, jaw;
        // Turns a point around a side-to-side line through the pivot.
        vec3 swing(vec3 point, vec3 pivot, float angle) {
          float c = cos(angle), s = sin(angle);
          vec3 p = point - pivot;
          return pivot + vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
        }
        float legShare(vec3 p) {
          return (1.0 - smoothstep(0.75, 1.15, p.y)) * smoothstep(0.05, 0.3, abs(p.x)) * smoothstep(-0.7, -0.4, p.z);
        }
        float jawShare(vec3 p) {
          return (1.0 - smoothstep(2.28, 2.38, p.y)) * smoothstep(1.7, 1.95, p.y) * (1.0 - smoothstep(0.55, 0.75, abs(p.x))) * smoothstep(0.65, 0.9, p.z);
        }
        vec3 moved(vec3 point, vec3 from, vec3 hip, vec3 hinge) {
          vec3 p = swing(point, hip, (from.x < 0.0 ? rightLeg : leftLeg) * legShare(from));
          return swing(p, hinge, jaw * jawShare(from));
        }`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        objectNormal = moved(objectNormal, position, vec3(0.0), vec3(0.0));`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed = moved(position, position, vec3(0.0, 1.1, 0.0), vec3(0.0, 2.35, 0.65));`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float glow;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float fire = smoothstep(0.08, 0.3, diffuseColor.r - diffuseColor.b);
        diffuseColor.rgb *= mix(1.0, clamp(glow, 0.05, 1.0), fire);
        totalEmissiveRadiance += diffuseColor.rgb * fire * glow;`);
    };
    material.customProgramCacheKey = () => 'monster';
  }

  return { uniforms, apply };
}
