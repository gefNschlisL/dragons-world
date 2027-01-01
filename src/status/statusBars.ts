import * as THREE from 'three';
import type { Stats } from './stats';

const ABOVE = 2.5; // world units from the dragon's feet to the bars
const BARS = [
  ['health', '❤️', '#e5484d'],
  ['food', '🍖', '#5ecb6b'],
  ['energy', '⚡', '#f5c542'],
] as const;

/**
 * Three small bars floating over a dragon's head, or under the clock when the dragon is not seen.
 * A `tag` is written above them.
 */
export function createStatusBars(tag = '') {
  const panel = document.createElement('div');
  panel.className = 'status';
  panel.innerHTML = (tag && `<em>${tag}</em>`) + BARS.map(([name, icon, color]) => `<p class="${name}"><span>${icon}</span><b><i style="background: ${color}"></i></b></p>`).join('');
  document.body.appendChild(panel);
  const fills = BARS.map(([name]) => [name, panel.querySelector<HTMLElement>(`.${name} i`)!] as const);
  const point = new THREE.Vector3();

  const show = (stats: Stats, dragon: THREE.Object3D | undefined, camera: THREE.Camera): void => {
    for (const [name, fill] of fills) fill.style.width = `${stats[name] * 100}%`;
    if (dragon) point.copy(dragon.position).setY(dragon.position.y + ABOVE).project(camera);
    const unseen = dragon?.visible === false;
    panel.hidden = !dragon || (!unseen && point.z > 1); // behind the camera
    panel.style.left = `${unseen ? window.innerWidth / 2 : ((point.x + 1) / 2) * window.innerWidth}px`;
    panel.style.top = `${unseen ? 120 : ((1 - point.y) / 2) * window.innerHeight}px`;
  };

  return Object.assign(show, { remove: (): void => panel.remove() });
}
