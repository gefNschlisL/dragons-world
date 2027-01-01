import * as THREE from 'three';
import { addShadows } from '../world';

// The shoulder joint of monster.glb, standing 3.3 high: this far to each side.
const SHOULDER = { x: 0.85, y: 2.1, z: 0.1 };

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
 * Cuts the arms off the one-piece model, so that each swings from its shoulder as a whole.
 * Adds the body and both arms to `body`, and returns the two joints to turn.
 */
export function cutArms(body: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, armMaterial: THREE.Material) {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex()!.array;
  const parts: number[][] = [[], [], []]; // right arm (-x), body, left arm (+x)
  for (let t = 0; t < index.length; t += 3) {
    const corners = [index[t]!, index[t + 1]!, index[t + 2]!];
    const middle = (axis: 'getX' | 'getY' | 'getZ') => corners.reduce((sum, i) => sum + position[axis](i), 0) / 3;
    parts[armSide(middle('getX'), middle('getY'), middle('getZ')) + 1]!.push(...corners);
  }
  returnCrumbs(position, parts);

  const piece = (triangles: number[], look: THREE.Material) => {
    const part = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) part.setAttribute(name, attribute);
    part.setIndex(triangles);
    const mesh = new THREE.Mesh(part, look);
    mesh.frustumCulled = false;
    return mesh;
  };
  body.add(piece(parts[1]!, material));

  // A round rock in each shoulder fills the place of the cut.
  const stone = new THREE.MeshStandardMaterial({ color: '#332e31', roughness: 0.9, flatShading: true });
  const rock = new THREE.IcosahedronGeometry(0.3, 1);
  const [right, left] = [-1, 1].map((side) => {
    const joint = new THREE.Group();
    joint.position.set(side * SHOULDER.x, SHOULDER.y, SHOULDER.z);
    const arm = piece(parts[side + 1]!, armMaterial);
    arm.position.copy(joint.position).negate();
    joint.add(arm, new THREE.Mesh(rock, stone));
    body.add(joint);
    return joint;
  });
  addShadows(body);
  return { left: left!, right: right! };
}
