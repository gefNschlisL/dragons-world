import * as THREE from 'three';
import type { Ground } from '../mountain';
import type { Rig } from './rig';

const SAMPLES = 80; // points checked on each tail bone
const CLEARANCE = 0.03; // world units the tail stays above the ground
const MAX_LIFT = 1.2; // radians

/** Points on the underside and around each tail bone, measured from that bone. */
function samplePoints(rig: Rig) {
  const position = rig.geometry.getAttribute('position');
  const indices = rig.geometry.getAttribute('skinIndex');
  const weights = rig.geometry.getAttribute('skinWeight');

  return rig.tail.map((bone) => {
    // Where the bone rests, in the coordinates of the mesh.
    const place = new THREE.Vector3();
    for (let part: THREE.Object3D | null = bone; part instanceof THREE.Bone; part = part.parent) place.add(part.position);
    const skeletonIndex = boneIndex(bone);

    const points: THREE.Vector3[] = [];
    for (let v = 0; v < position.count; v++) {
      for (let k = 0; k < 4; k++) {
        if (indices.getComponent(v, k) === skeletonIndex && weights.getComponent(v, k) >= 0.5) {
          points.push(new THREE.Vector3().fromBufferAttribute(position, v).sub(place));
        }
      }
    }
    // The lowest half of the samples are the lowest points; the rest are spread over the whole part.
    points.sort((a, b) => a.y - b.y);
    const every = Math.max(1, Math.floor(points.length / (SAMPLES / 2)));
    return { bone, points: [...points.slice(0, SAMPLES / 2), ...points.filter((_, i) => i % every === 0)] };
  });
}

/** The number by which the mesh knows a bone: they are numbered in the order they were made. */
function boneIndex(bone: THREE.Bone): number {
  let root: THREE.Object3D = bone;
  while (root.parent && !(root instanceof THREE.SkinnedMesh)) root = root.parent;
  return (root as THREE.SkinnedMesh).skeleton.bones.indexOf(bone);
}

/** Lifts the tail just enough that it does not sink into the ground. Call after posing the dragon. */
export function createTailGuard(rig: Rig) {
  const parts = samplePoints(rig);
  const base = rig.tail[0]!;
  const root = new THREE.Vector3();
  const point = new THREE.Vector3();
  let lift = 0;

  return (ground: Ground, dt: number): void => {
    base.rotation.x = lift; // positive raises the tail
    base.updateWorldMatrix(true, true);
    root.setFromMatrixPosition(base.matrixWorld);

    let wanted = 0;
    for (const { bone, points } of parts) {
      for (const local of points) {
        point.copy(local).applyMatrix4(bone.matrixWorld);
        const arm = Math.hypot(point.x - root.x, point.z - root.z);
        if (arm < 0.3) continue; // too close to the body for lifting to help
        wanted = Math.max(wanted, lift + (ground(point.x, point.z) + CLEARANCE - point.y) / arm);
      }
    }
    // Up quickly, down gently.
    wanted = Math.min(MAX_LIFT, wanted);
    lift = THREE.MathUtils.damp(lift, wanted, wanted > lift ? 25 : 6, dt);
    base.rotation.x = lift;
  };
}
