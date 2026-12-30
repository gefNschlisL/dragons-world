import * as THREE from 'three';

/**
 * The model has no eyelids. Each lid is a slightly bigger copy of the eyeball,
 * showing only the part that the blink has already covered.
 */
const SKIN = new THREE.Color('rgb(80, 169, 212)');
const EDGE = new THREE.Color('rgb(32, 82, 120)');
const EYE_X = 1.08;
const EYE_Y = 9.93;
const CLOSE_TIME = 0.08;
const OPEN_TIME = 0.14;

/** Takes the eyeball triangles (model units) and inflates them a little. */
function lidGeometry(source: THREE.BufferGeometry, side: number): THREE.BufferGeometry {
  const position = source.getAttribute('position');
  const index = source.getIndex()!;
  const center = new THREE.Vector3(side * EYE_X, EYE_Y, 3.0);
  const vertex = new THREE.Vector3();
  const points: number[] = [];

  for (let i = 0; i < index.count; i += 3) {
    const corners = [0, 1, 2].map((k) =>
      new THREE.Vector3().fromBufferAttribute(position, index.getX(i + k)),
    );
    // The eyeballs are the only surfaces lying this close to the eye centers.
    const isEye = corners.every(
      (c) => c.z > 2.6 && Math.hypot(c.x - center.x, c.y - center.y) <= 1.02 && c.distanceTo(center) <= 1.08,
    );
    if (!isEye) continue;
    for (const corner of corners) {
      vertex.copy(corner).sub(center).multiplyScalar(1.07).add(center);
      points.push(vertex.x, vertex.y, vertex.z);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createBlink(source: THREE.BufferGeometry, head: THREE.Bone, headPlace: THREE.Vector3) {
  const closed = { value: 0 }; // 0 = open eyes, 1 = closed
  const material = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.7, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.closed = closed;
    shader.uniforms.edge = { value: EDGE };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float eyeHeight;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\neyeHeight = position.y - ${EYE_Y};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float closed;\nuniform vec3 edge;\nvarying float eyeHeight;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float upperLine = mix(1.15, -0.35, closed);
         float lowerLine = mix(-1.15, -0.35, closed);
         if (eyeHeight < upperLine && eyeHeight > lowerLine) discard;
         float fromLine = min(abs(eyeHeight - upperLine), abs(eyeHeight - lowerLine));
         if (fromLine < 0.09) diffuseColor.rgb = edge;`,
      );
  };

  const lids = [-1, 1].map((side) => {
    const lid = new THREE.Mesh(lidGeometry(source, side), material);
    lid.position.copy(headPlace).negate(); // geometry is in model space, the bone is not
    lid.visible = false;
    head.add(lid);
    return lid;
  });

  let wait = 2; // seconds until the next blink
  let progress = -1; // seconds since the current blink started, -1 = not blinking

  return (dt: number): void => {
    if (progress < 0) {
      wait -= dt;
      if (wait <= 0) progress = 0;
    } else {
      progress += dt;
      if (progress >= CLOSE_TIME + OPEN_TIME) {
        progress = -1;
        // Random pause; sometimes a quick second blink.
        wait = Math.random() < 0.2 ? 0.12 : 1.5 + Math.random() * 4.5;
      }
    }
    closed.value =
      progress < 0
        ? 0
        : progress < CLOSE_TIME
          ? progress / CLOSE_TIME
          : 1 - (progress - CLOSE_TIME) / OPEN_TIME;
    lids.forEach((lid) => (lid.visible = progress >= 0));
  };
}
