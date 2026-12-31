import * as THREE from 'three';
import type { DragonShape } from './shapes';

/**
 * The model has no eyelids. Each lid is a copy of the eye's surface, a little in front of it,
 * showing only the part that the blink has already covered.
 */
type Eyelids = NonNullable<DragonShape['eyelids']>;
type Eye = Eyelids['eyes'][number];

const EDGE = new THREE.Color('rgb(32, 82, 120)');
const CLOSE_TIME = 0.08;
const OPEN_TIME = 0.14;

/** Takes the triangles of one eye (model units) and lifts them off the surface. */
function lidGeometry(source: THREE.BufferGeometry, lids: Eyelids, eye: Eye): THREE.BufferGeometry {
  const position = source.getAttribute('position');
  const index = source.getIndex()!;
  const points: number[] = [];

  for (let i = 0; i < index.count; i += 3) {
    const corners = [0, 1, 2].map((k) =>
      new THREE.Vector3().fromBufferAttribute(position, index.getX(i + k)),
    );
    const isEye = corners.some(
      (c) => c.z > lids.front && Math.hypot((c.x - eye.x) / lids.width, (c.y - eye.y) / lids.height) <= 1,
    );
    if (!isEye) continue;
    for (const c of corners) points.push(c.x, c.y, c.z + lids.height * 0.12);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function lidMaterial(shape: Eyelids, eye: Eye, closed: { value: number }): THREE.Material {
  const material = new THREE.MeshStandardMaterial({ color: shape.color, roughness: 0.7, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.closed = closed;
    shader.uniforms.edge = { value: EDGE };
    shader.uniforms.center = { value: new THREE.Vector2(eye.x, eye.y) };
    shader.uniforms.size = { value: new THREE.Vector2(shape.width, shape.height) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 center;\nuniform vec2 size;\nvarying vec2 place;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nplace = (position.xy - center) / size;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float closed;\nuniform vec3 edge;\nvarying vec2 place;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float upperLine = mix(1.15, -0.35, closed);
         float lowerLine = mix(-1.15, -0.35, closed);
         if (length(place) > 1.0 || (place.y < upperLine && place.y > lowerLine)) discard;
         float fromLine = min(abs(place.y - upperLine), abs(place.y - lowerLine));
         if (fromLine < 0.09) diffuseColor.rgb = edge;`,
      );
  };
  return material;
}

export function createBlink(
  source: THREE.BufferGeometry,
  shape: Eyelids,
  head: THREE.Bone,
  headPlace: THREE.Vector3,
) {
  const closed = { value: 0 }; // 0 = open eyes, 1 = closed

  const lids = shape.eyes.map((eye) => {
    const lid = new THREE.Mesh(lidGeometry(source, shape, eye), lidMaterial(shape, eye, closed));
    lid.position.copy(headPlace).negate(); // geometry is in model space, the bone is not
    lid.visible = false;
    head.add(lid);
    return lid;
  });

  let wait = 2; // seconds until the next blink
  let progress = -1; // seconds since the current blink started, -1 = not blinking

  return (dt: number, asleep: boolean): void => {
    if (asleep) {
      progress = -1;
      closed.value = 1;
      lids.forEach((lid) => (lid.visible = true));
      return;
    }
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
