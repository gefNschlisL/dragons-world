import * as THREE from 'three';

/** A heart and a red bar that float over someone's head, like the dragon's. */
export function createHealthBar() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 56;
  const paint = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  bar.scale.set(2.2, (2.2 * 56) / 256, 1);

  /** `health` from 0 (empty) to 1 (full). */
  function set(health: number): void {
    paint.clearRect(0, 0, 256, 56);
    paint.fillStyle = 'rgba(20, 30, 50, 0.75)';
    paint.beginPath();
    paint.roundRect(0, 0, 256, 56, 16);
    paint.fill();
    paint.font = '30px sans-serif';
    paint.textBaseline = 'middle';
    paint.fillText('❤️', 12, 30);
    paint.fillStyle = 'rgba(255, 255, 255, 0.25)';
    paint.fillRect(60, 20, 180, 16);
    paint.fillStyle = '#e8495a';
    paint.fillRect(60, 20, 180 * THREE.MathUtils.clamp(health, 0, 1), 16);
    texture.needsUpdate = true;
  }
  set(1);
  return { bar, set };
}
