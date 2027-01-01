/** The "spin" button: does what the R key does. It can be pressed only while flying. Returns a function to call every frame, which says once per click that it was pressed. */
export function createFlipButton() {
  const button = document.createElement('button');
  button.id = 'flip';
  button.setAttribute('aria-label', 'סיבוב');
  button.style.backgroundImage = `url(${import.meta.env.BASE_URL}assets/flip_button.webp)`;
  button.disabled = true;
  document.body.appendChild(button);

  const tip = document.createElement('div');
  tip.id = 'flip-tip';
  tip.dir = 'rtl';
  tip.textContent = 'אפשר גם במקש R';
  tip.hidden = true;
  document.body.appendChild(tip);
  let fading = 0; // the timer that takes the tip away

  let pressed = false;
  button.addEventListener('click', () => {
    pressed = true;
    tip.hidden = false;
    clearTimeout(fading);
    fading = window.setTimeout(() => (tip.hidden = true), 2500);
    button.blur(); // so that the keys keep working
  });

  return (ready: boolean): boolean => {
    button.disabled = !ready;
    const was = pressed;
    pressed = false;
    return was;
  };
}
