/** A button that is a picture from public/assets. The class `painted` cuts off its white margin. */
export function paintedButton(picture: string, label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'painted';
  button.setAttribute('aria-label', label);
  button.style.backgroundImage = `url(${import.meta.env.BASE_URL}assets/${picture}.webp)`;
  button.addEventListener('click', () => {
    button.blur(); // so that the keys keep working
    onClick();
  });
  return button;
}
