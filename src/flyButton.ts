import type { Dragon } from './dragon/dragon';

/** A button for the clicked dragon: take off or land. Returns a function that refreshes it. */
export function createFlyButton(selected: () => Dragon | undefined) {
  const button = document.createElement('button');
  button.id = 'fly';
  button.hidden = true;
  document.body.appendChild(button);

  button.addEventListener('click', () => {
    selected()?.toggleFlight();
    button.blur(); // so that the keys keep working
  });

  return () => {
    const dragon = selected();
    button.hidden = !dragon;
    const label = dragon?.isFlying() ? 'לנחות' : 'לעוף';
    if (button.textContent !== label) button.textContent = label;
  };
}
