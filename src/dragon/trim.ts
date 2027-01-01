import * as THREE from 'three';
import { capCuts } from './cap';

/** Takes out of a model the triangles that lie in a part that is not the body. */
export function trim(model: THREE.Object3D, leftover: (x: number, y: number, z: number) => boolean): void {
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const geometry = child.geometry as THREE.BufferGeometry;
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex()!.array;
    const kept: number[] = [];
    const removed: number[] = [];
    for (let t = 0; t < index.length; t += 3) {
      const corners = [index[t]!, index[t + 1]!, index[t + 2]!];
      const out = corners.every((i) => leftover(position.getX(i), position.getY(i), position.getZ(i)));
      (out ? removed : kept).push(...corners);
    }
    capCuts(geometry, [kept, removed]);
    geometry.setIndex(kept);
  });
}
