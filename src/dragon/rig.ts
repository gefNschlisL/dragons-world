import * as THREE from 'three';
import { ramp, type DragonShape, type Joint } from './shapes';

/** The model files have no skeleton, so we build one here from the dragon's shape. */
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
  wings: { bone: THREE.Bone; side: number }[];
  legs: Leg[];
  geometry: THREE.BufferGeometry;
  headPlace: THREE.Vector3;
  shape: DragonShape;
}

export function buildRig(model: THREE.Object3D, shape: DragonShape): Rig {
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

  const point = (joint: Joint, x = 0) => new THREE.Vector3(x, joint.y, joint.z);
  const headPlace = point(shape.head);
  const body = addBone(point(shape.body));
  const neck = addBone(point(shape.neck), body);
  const head = addBone(headPlace, neck);
  const tail: number[] = [];
  shape.tail.forEach((joint, i) => {
    tail.push(addBone(point(joint), tail[i - 1] ?? body));
  });

  const legIndexes = [true, false].flatMap((front) =>
    [-1, 1].map((side) => {
      const part = front ? shape.front : shape.back;
      const at = (joint: Joint) => point(joint, side * part.x);
      const upper = addBone(at(part.hip), body);
      const lower = addBone(at(part.knee), upper);
      const foot = addBone(at(part.ankle), lower);
      return { upper, lower, foot, side, front, ...part };
    }),
  );

  const wings = shape.wings
    ? [-1, 1].map((side) => {
        const { x, y, z } = shape.wings!.root;
        return { side, bone: addBone(new THREE.Vector3(side * x, y, z), body) };
      })
    : [];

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

    for (const wing of wings) give(wing.bone, shape.wings!.area(x * wing.side, y, z));

    for (const leg of legIndexes) {
      const inLeg = leg.area(x * leg.side, y, z);
      if (inLeg <= 0) continue;
      // Soft handover around the knee and the ankle.
      const soft = (leg.knee.y - leg.ankle.y) * 0.27;
      const below = ramp(leg.knee.y + soft, leg.knee.y - soft, y);
      const paw = ramp(leg.ankle.y + soft * 1.3, leg.ankle.y, y);
      give(leg.upper, inLeg * (1 - below));
      give(leg.lower, inLeg * below * (1 - paw));
      give(leg.foot, inLeg * below * paw);
    }

    give(head, shape.headArea(x, y, z));
    give(neck, shape.neckArea(x, y, z));

    const [a, b, c, d] = shape.tailSplit;
    const inTail = shape.tailArea(x, y, z) * rest;
    const second = ramp(a, b, z);
    const third = ramp(c, d, z);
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
    headPlace,
    shape,
    body: bones[body]!,
    neck: bones[neck]!,
    head: bones[head]!,
    tail: tail.map((i) => bones[i]!),
    wings: wings.map((wing) => ({ side: wing.side, bone: bones[wing.bone]! })),
    legs: legIndexes.map((leg) => ({
      ...leg,
      upper: bones[leg.upper]!,
      lower: bones[leg.lower]!,
      foot: bones[leg.foot]!,
    })),
  };
}
