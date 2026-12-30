import * as THREE from 'three';

/**
 * The model file has no skeleton, so we build one here.
 * All positions are in the model's own units: x = side, y = up, z = forward.
 */
export interface Joint {
  y: number;
  z: number;
}

export interface Leg {
  upper: THREE.Bone;
  lower: THREE.Bone;
  foot: THREE.Bone;
  hip: Joint;
  knee: Joint;
  ankle: Joint;
  side: number; // -1 or 1
  front: boolean;
}

export interface Rig {
  body: THREE.Bone;
  neck: THREE.Bone;
  head: THREE.Bone;
  tail: THREE.Bone[];
  legs: Leg[];
  geometry: THREE.BufferGeometry;
  headPlace: THREE.Vector3;
}

const FRONT = { hip: { y: 3.5, z: 1.1 }, knee: { y: 2.1, z: 0.7 }, ankle: { y: 0.75, z: 1.9 } };
const BACK = { hip: { y: 3.4, z: -2.9 }, knee: { y: 2.0, z: -3.9 }, ankle: { y: 0.75, z: -3.0 } };
const LEG_X = 1.5;
const BODY = new THREE.Vector3(0, 3.8, -1);
const NECK = new THREE.Vector3(0, 5.2, 2.2);
const HEAD = new THREE.Vector3(0, 8.0, 3.0);
const TAIL_Z = [-4.2, -6.4, -8.8];
const TAIL_Y = [3.2, 2.2, 2.0];

/** 0 before `from`, 1 after `to`, smooth in between. Works in both directions. */
function ramp(from: number, to: number, value: number): number {
  const t = THREE.MathUtils.clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

export function buildRig(model: THREE.Object3D): Rig {
  let mesh: THREE.Mesh | undefined;
  model.traverse((child) => {
    if (child instanceof THREE.Mesh) mesh = child;
  });
  if (!mesh) throw new Error('No mesh in the dragon model');

  const bones: THREE.Bone[] = [];
  const places: THREE.Vector3[] = [];
  const addBone = (place: THREE.Vector3, parent?: number) => {
    const bone = new THREE.Bone();
    bone.position.copy(place);
    if (parent !== undefined) {
      bone.position.sub(places[parent]!);
      bones[parent]!.add(bone);
    }
    places.push(place);
    return bones.push(bone) - 1;
  };

  const body = addBone(BODY);
  const neck = addBone(NECK, body);
  const head = addBone(HEAD, neck);
  const tail: number[] = [];
  TAIL_Z.forEach((z, i) => {
    tail.push(addBone(new THREE.Vector3(0, TAIL_Y[i]!, z), tail[i - 1] ?? body));
  });

  const legIndexes = [true, false].flatMap((front) =>
    [-1, 1].map((side) => {
      const shape = front ? FRONT : BACK;
      const at = (joint: Joint) => new THREE.Vector3(side * LEG_X, joint.y, joint.z);
      const upper = addBone(at(shape.hip), body);
      const lower = addBone(at(shape.knee), upper);
      const foot = addBone(at(shape.ankle), lower);
      return { upper, lower, foot, side, front, ...shape };
    }),
  );

  // Decide how much each bone pulls each vertex.
  const geometry = mesh.geometry;
  const position = geometry.getAttribute('position');
  const indices = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);

  for (let v = 0; v < position.count; v++) {
    const x = position.getX(v);
    const y = position.getY(v);
    const z = position.getZ(v);
    const pull = new Map<number, number>();
    let rest = 1;
    const give = (bone: number, amount: number) => {
      const value = Math.min(rest, amount);
      if (value <= 0) return;
      pull.set(bone, (pull.get(bone) ?? 0) + value);
      rest -= value;
    };

    for (const leg of legIndexes) {
      const zMask = leg.front
        ? ramp(-0.4, 0.5, z) * ramp(3.8, 3.2, z)
        : ramp(-1.3, -2.1, z) * ramp(-5.2, -4.4, z);
      const inLeg = zMask * ramp(0.3, 0.8, x * leg.side) * ramp(leg.hip.y + 0.4, leg.hip.y - 0.9, y);
      if (inLeg <= 0) continue;
      const below = ramp(leg.knee.y + 0.35, leg.knee.y - 0.35, y);
      const paw = ramp(leg.ankle.y + 0.45, leg.ankle.y, y);
      give(leg.upper, inLeg * (1 - below));
      give(leg.lower, inLeg * below * (1 - paw));
      give(leg.foot, inLeg * below * paw);
    }

    give(head, ramp(7.1, 8.0, y));
    give(neck, ramp(4.8, 6.4, y) * ramp(0, 1.2, z));

    const inTail = ramp(-3.6, -4.8, z) * rest;
    const second = ramp(-5.8, -7.0, z);
    const third = ramp(-8.2, -9.4, z);
    give(tail[0]!, inTail * (1 - second));
    give(tail[1]!, inTail * second * (1 - third));
    give(tail[2]!, inTail * third);
    give(body, rest);

    const strongest = [...pull].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = strongest.reduce((sum, [, w]) => sum + w, 0);
    strongest.forEach(([bone, w], i) => {
      indices[v * 4 + i] = bone;
      weights[v * 4 + i] = w / total;
    });
  }

  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));

  const skinned = new THREE.SkinnedMesh(geometry, mesh.material);
  skinned.position.copy(mesh.position);
  skinned.quaternion.copy(mesh.quaternion);
  skinned.scale.copy(mesh.scale);
  skinned.frustumCulled = false;
  skinned.add(bones[body]!);
  mesh.parent!.add(skinned);
  mesh.parent!.remove(mesh);
  model.updateMatrixWorld(true);
  skinned.bind(new THREE.Skeleton(bones));

  return {
    geometry,
    headPlace: HEAD,
    body: bones[body]!,
    neck: bones[neck]!,
    head: bones[head]!,
    tail: tail.map((i) => bones[i]!),
    legs: legIndexes.map((leg) => ({
      ...leg,
      upper: bones[leg.upper]!,
      lower: bones[leg.lower]!,
      foot: bones[leg.foot]!,
    })),
  };
}
