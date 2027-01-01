/** The "spin" button: does what the R key does. It can be pressed only while flying. Returns a function to call every frame, which says once per click that it was pressed. */
export function createFlipButton() {
  const button = document.createElement('button');
  button.id = 'flip';
  button.setAttribute('aria-label', 'סיבוב');
  button.style.backgroundImage = `url(${import.meta.env.BASE_URL}assets/flip_button.webp)`;
  button.disabled = true;
  document.body.appendChild(button);

  let pressed = false;
  button.addEventListener('click', () => {
    pressed = true;
    button.blur(); // so that the keys keep working
  });

  return (ready: boolean): boolean => {
    button.disabled = !ready;
    const was = pressed;
    pressed = false;
    return was;
  };
}
