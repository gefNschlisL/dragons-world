/**
 * The end screen: a picture with a "back to life" button painted on it.
 * Returns a function to call when the dragon has died; pressing the button starts the game again.
 */
export function createGameOver(): () => void {
  const screen = document.createElement('div');
  screen.id = 'gameover';
  screen.hidden = true;
  const picture = document.createElement('div');
  picture.style.backgroundImage = `url(${import.meta.env.BASE_URL}assets/game_over.webp)`;
  const button = document.createElement('button');
  button.setAttribute('aria-label', 'חזור לחיים');
  button.addEventListener('click', () => location.reload());
  picture.appendChild(button);
  screen.appendChild(picture);
  document.body.appendChild(screen);

  return () => {
    screen.hidden = false;
  };
}
