import type * as THREE from 'three';
import type { Blocked } from './camp/camp';
import type { ArrowState, Dragon } from './dragon/dragon';

const DETOURS = [0, 0.9, -0.9, 1.8, -1.8, 2.7]; // radians: ways around a wall
const SPRINT = 1.4; // it runs a little faster than its usual walk, or it would hardly ever catch

/** The "hunt" button: the dragon catches food and prepares it by itself, again and again until it is full. */
export function createHunt(blocked: Blocked) {
  const button = document.createElement('button');
  button.id = 'hunt';
  button.setAttribute('aria-label', 'לצוד');
  button.style.backgroundImage = `url(${import.meta.env.BASE_URL}assets/hunt_button.webp)`;
  document.body.appendChild(button);

  let hunting = false;
  button.addEventListener('click', () => {
    hunting = true;
    button.blur(); // so that the keys keep working
  });

  /** Gives the arrows the dragon should press, or `input` when the player is in control. */
  return (
    dragon: Dragon,
    input: ArrowState,
    hungry: boolean,
    nearest: (from: THREE.Vector3) => THREE.Vector3 | undefined,
  ): ArrowState => {
    button.disabled = !hungry; // a full dragon does not hunt
    if (!hungry) hunting = false; // only a full stomach stops it
    button.classList.toggle('on', hunting);
    // While it chews, or while the player moves it, the hunt waits.
    if (!hunting || dragon.isChewing() || input.right || input.forward || input.rise) return input;
    if (dragon.isFlying()) dragon.toggleFlight(); // food is on the ground

    const { position, rotation } = dragon.object;
    const target = nearest(position);
    if (!target) return input;
    const wanted = Math.atan2(target.x - position.x, target.z - position.z);
    const heading =
      DETOURS.map((turn) => wanted + turn).find(
        (angle) => !blocked(position.x + Math.sin(angle) * 1.3, position.z + Math.cos(angle) * 1.3, position.y),
      ) ?? wanted;
    const difference = Math.atan2(Math.sin(heading - rotation.y), Math.cos(heading - rotation.y));
    return {
      right: Math.max(-1, Math.min(1, -difference * 4)),
      forward: Math.abs(difference) < 1 ? SPRINT : 0,
      rise: false,
    };
  };
}
