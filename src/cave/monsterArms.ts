import * as THREE from 'three';

const BEND = 0.45; // how far from where it joins the body an arm moves entirely

/** Is this point of the model part of an arm? -1 or 1 says of which side, 0 says no. */
function armSide(x: number, y: number, z: number): number {
  if (y < 0.55 || y > 2.55 || z < -0.55) return 0;
  const inner = y < 1 ? 0.95 : y < 1.65 ? 0.74 : 0.86; // the arm hangs farther out than the body
  return Math.abs(x) > inner ? Math.sign(x) : 0;
}

/**
 * The cut can leave small pieces of a hand with the body, hanging in the air when the arm
 * moves. Whatever of the body is not joined to its main part goes to the arm of its side.
 */
function returnCrumbs(position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, parts: number[][]): void {
  const body = parts[1]!;
  // Points at the same place count as one, also where the picture on the model has a seam.
  const ids = new Map<string, number>();
  const parent: number[] = [];
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const place = body.map((i) => {
    const key = `${position.getX(i).toFixed(3)},${position.getY(i).toFixed(3)},${position.getZ(i).toFixed(3)}`;
    if (!ids.has(key)) ids.set(key, parent.push(parent.length) - 1);
    return ids.get(key)!;
  });
  for (let t = 0; t < body.length; t += 3) {
    for (const other of [t + 1, t + 2]) parent[find(place[other]!)] = find(place[t]!);
  }
  const sizes = new Map<number, number>();
  for (const id of place) sizes.set(find(id), (sizes.get(find(id)) ?? 0) + 1);
  const main = [...sizes].sort((a, b) => b[1] - a[1])[0]![0];

  const kept: number[] = [];
  for (let t = 0; t < body.length; t += 3) {
    const corners = body.slice(t, t + 3);
    if (find(place[t]!) === main) kept.push(...corners);
    else parts[position.getX(corners[0]!) < 0 ? 0 : 2]!.push(...corners);
  }
  parts[1] = kept;
}

/**
 * Writes on every point of the model how much it moves with an arm: 0 for the body, towards
 * 1 (left) or -1 (right) along an arm. It grows from 0 where the arm joins the body, so the
 * skin bends there and never comes apart.
 */
export function markArms(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex()!.array;
  const parts: number[][] = [[], [], []]; // right arm (-x), body, left arm (+x)
  for (let t = 0; t < index.length; t += 3) {
    const corners = [index[t]!, index[t + 1]!, index[t + 2]!];
    const middle = (axis: 'getX' | 'getY' | 'getZ') => corners.reduce((sum, i) => sum + position[axis](i), 0) / 3;
    parts[armSide(middle('getX'), middle('getY'), middle('getZ')) + 1]!.push(...corners);
  }
  returnCrumbs(position, parts);

  const point = (i: number) => new THREE.Vector3().fromBufferAttribute(position, i);
  const key = (i: number) => point(i).toArray().map((v) => v.toFixed(3)).join();
  const onBody = new Set(parts[1]!.map(key));
  const share = new Float32Array(position.count);
  for (const side of [-1, 1]) {
    const arm = [...new Set(parts[side + 1]!)];
    const joins = arm.filter((i) => onBody.has(key(i))).map(point);
    for (const i of arm) {
      const at = point(i);
      const far = joins.reduce((least, join) => Math.min(least, at.distanceTo(join)), Infinity);
      share[i] = side * THREE.MathUtils.smoothstep(far, 0, BEND);
    }
  }
  geometry.setAttribute('arm', new THREE.BufferAttribute(share, 1));
}
