import * as THREE from 'three';

/** A soft round dot of light. */
function dot(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const paint = canvas.getContext('2d')!;
  const glow = paint.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, '#fff');
  glow.addColorStop(0.35, 'rgba(255, 255, 255, 0.8)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  paint.fillStyle = glow;
  paint.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Sparks that rise from a circle of `radius` up to `height`, drifting and cooling from
 * yellow to red. Call `update` every frame with the time in seconds.
 */
export function createSparks(count: number, radius: number, height: number, size: number) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 4); // the fourth is how solid it is
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ map: dot(), size, vertexColors: true, transparent: true, depthWrite: false }));
  points.frustumCulled = false;

  const seeds = Array.from({ length: count }, () => ({ start: Math.random(), speed: 0.35 + Math.random() * 0.6, angle: Math.random() * Math.PI * 2, out: Math.sqrt(Math.random()) }));
  const hot = new THREE.Color('#ffc21f');
  const cold = new THREE.Color('#ff3a00');
  const color = new THREE.Color();

  function update(time: number): void {
    seeds.forEach(({ start, speed, angle, out }, i) => {
      const life = (start + time * speed) % 1; // 0 = just born, 1 = gone
      const wide = radius * out * (1 + life * 0.5);
      positions[i * 3] = Math.cos(angle) * wide + Math.sin(time * 3 + i) * 0.12 * life;
      positions[i * 3 + 1] = life * height;
      positions[i * 3 + 2] = Math.sin(angle) * wide + Math.cos(time * 2.3 + i * 2) * 0.12 * life;
      color.copy(hot).lerp(cold, life).toArray(colors, i * 4);
      colors[i * 4 + 3] = 1 - life * life;
    });
    geometry.getAttribute('position').needsUpdate = true;
    geometry.getAttribute('color').needsUpdate = true;
  }

  return { points, update };
}
