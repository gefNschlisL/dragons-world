import type { Dragon } from '../dragon/dragon';
import type { Flowers } from '../scenery/flowers';

const REACH = 1.6; // how close the dragon has to be to a flower

/** The "eat a flower" button: it can be pressed when a hungry dragon stands by a flower. */
export function createFlowerButton() {
  const button = document.createElement('button');
  button.id = 'flower';
  button.setAttribute('aria-label', 'לאכול פרח');
  button.style.backgroundImage = `url(${import.meta.env.BASE_URL}assets/flower_button.webp)`;
  button.disabled = true;
  document.body.appendChild(button);

  let pressed = false;
  button.addEventListener('click', () => {
    pressed = true;
    button.blur(); // so that the keys keep working
  });

  /** Call every frame. */
  return (dragon: Dragon, flowers: Flowers | undefined, ready: boolean): void => {
    const { position } = dragon.object;
    const free = ready && !dragon.isFlying() && !dragon.isChewing();
    button.disabled = !free || !flowers?.near(position, REACH);
    if (pressed && !button.disabled) dragon.chew(flowers!.pick(position, REACH)!);
    pressed = false;
  };
}
