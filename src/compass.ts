import * as THREE from 'three';

// North is away from the first view (-z), east is to its right (+x).
const FACE = `
<svg viewBox="-50 -50 100 100">
  <circle r="47" fill="rgba(20, 30, 50, 0.75)" stroke="#e8d9a8" stroke-width="3"/>
  <g id="dial">
    <path d="M0-28 L7 0 L-7 0Z" fill="#e5484d"/>
    <path d="M0 28 L7 0 L-7 0Z" fill="#f2f2f2"/>
    <g fill="#fff" font="bold" font-family="sans-serif" font-size="12" text-anchor="middle" dominant-baseline="central">
      <text y="-37" fill="#ff8589">צ</text>
      <text x="37">מז</text>
      <text y="37">ד</text>
      <text x="-37">מע</text>
    </g>
  </g>
  <circle r="3" fill="#e8d9a8"/>
</svg>`;

/** A compass in the corner. Returns a function that turns it to match the view. */
export function createCompass() {
  const compass = document.createElement('div');
  compass.id = 'compass';
  compass.innerHTML = FACE;
  document.body.appendChild(compass);
  const dial = compass.querySelector('#dial')!;
  const view = new THREE.Vector3();

  return (camera: THREE.Camera): void => {
    camera.getWorldDirection(view);
    // Looking straight down, "ahead" is the top of the screen.
    if (Math.hypot(view.x, view.z) < 0.01) view.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const heading = THREE.MathUtils.radToDeg(Math.atan2(view.x, -view.z));
    dial.setAttribute('transform', `rotate(${-heading})`);
  };
}
