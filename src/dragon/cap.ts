import * as THREE from 'three';

/**
 * A model was split into parts (lists of triangle corners). This closes the opening that
 * the split left in each part: a flat lid is added to it, in the colour of the edge.
 * The lids' points are added to the geometry, and the corners to the lists.
 */
export function capCuts(geometry: THREE.BufferGeometry, parts: number[][]): void {
  const position = geometry.getAttribute('position');
  const ids = new Map<string, number>(); // points at the same place count as one
  const id = (i: number) => {
    const key = `${position.getX(i).toFixed(4)},${position.getY(i).toFixed(4)},${position.getZ(i).toFixed(4)}`;
    if (!ids.has(key)) ids.set(key, ids.size);
    return ids.get(key)!;
  };
  const edges = parts.map((part) =>
    part.map((a, i) => {
      const b = part[i % 3 === 2 ? i - 2 : i + 1]!;
      return { a, b, from: id(a), to: id(b) };
    }),
  );
  const owner = new Map<string, number>();
  edges.forEach((list, part) => list.forEach(({ from, to }) => owner.set(`${from}>${to}`, part)));

  const added: { like: number; at: number[]; look: number }[] = [];
  const first = position.count;
  edges.forEach((list, part) => {
    // The edges whose other side now belongs to another part.
    const open = list.filter(({ from, to }) => (owner.get(`${to}>${from}`) ?? part) !== part);
    const parent = new Map<number, number>();
    const find = (i: number): number => {
      const up = parent.get(i) ?? i;
      if (up === i) return i;
      const top = find(up);
      parent.set(i, top);
      return top;
    };
    for (const { from, to } of open) parent.set(find(from), find(to));

    const middles = new Map<number, { sum: number[]; count: number; look: number }>();
    for (const { a, from } of open) {
      const middle = middles.get(find(from)) ?? { sum: [0, 0, 0], count: 0, look: a };
      middle.sum = [middle.sum[0]! + position.getX(a), middle.sum[1]! + position.getY(a), middle.sum[2]! + position.getZ(a)];
      middle.count++;
      middles.set(find(from), middle);
    }
    for (const { a, b, from } of open) {
      const { sum, count, look } = middles.get(find(from))!;
      for (const [like, at] of [
        [b, [position.getX(b), position.getY(b), position.getZ(b)]],
        [a, [position.getX(a), position.getY(a), position.getZ(a)]],
        [a, sum.map((v) => v / count)],
      ] as const) {
        parts[part]!.push(first + added.length);
        added.push({ like, at: [...at], look });
      }
    }
  });
  if (!added.length) return;

  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const values: number[] = [];
    const copy = (i: number) => {
      for (let k = 0; k < attribute.itemSize; k++) values.push(attribute.getComponent(i, k));
    };
    for (let i = 0; i < attribute.count; i++) copy(i);
    for (const { like, at, look } of added) {
      if (name === 'position') values.push(...at);
      else copy(name === 'uv' ? look : like);
    }
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, attribute.itemSize));
  }
}
