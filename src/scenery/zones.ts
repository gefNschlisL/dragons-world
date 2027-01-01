import * as THREE from 'three';
import { addOutdoor } from './outdoor';

const ZONE = 8; // length of a zone's side
const MARGIN = 1; // the wind moves plants a little past their place

/**
 * Copies of one plant, split by the square of the field they stand in, so that a square
 * that is out of view is not drawn. Says in which mesh, and where in it, each place went.
 */
export function addInZones(scene: THREE.Scene, geometry: THREE.BufferGeometry, material: THREE.Material, places: THREE.Matrix4[]) {
  const zones = new Map<string, number[]>();
  places.forEach((place, i) => {
    const key = `${Math.floor(place.elements[12]! / ZONE)},${Math.floor(place.elements[14]! / ZONE)}`;
    if (!zones.has(key)) zones.set(key, []);
    zones.get(key)!.push(i);
  });

  const spots: { mesh: THREE.InstancedMesh; index: number }[] = [];
  for (const members of zones.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, members.length);
    members.forEach((i, index) => {
      mesh.setMatrixAt(index, places[i]!);
      spots[i] = { mesh, index };
    });
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += MARGIN;
    mesh.receiveShadow = true;
    addOutdoor(scene, mesh);
  }
  return spots;
}
