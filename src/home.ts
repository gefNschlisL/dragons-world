import { paintedButton } from './paintedButton';

/** The home page: the picture, with a button over the one painted in it, and another below. */
export function showHome(onCreate: () => void, onLogin: () => void): void {
  const home = document.createElement('div');
  home.id = 'home';
  const picture = document.createElement('div');
  picture.style.backgroundImage = `url(${import.meta.env.BASE_URL}assets/home.webp)`;
  home.style.background = `${picture.style.backgroundImage} center / 100% 100%`;
  const button = (label: string, go: () => void) => {
    const made = document.createElement('button');
    made.setAttribute('aria-label', label);
    made.addEventListener('click', () => {
      home.remove();
      go();
    });
    picture.appendChild(made);
    return made;
  };
  button('יצירת משתמש', onCreate);
  const login = paintedButton('login_button', 'התחברות', () => {
    home.remove();
    onLogin();
  });
  login.classList.add('login');
  picture.appendChild(login);
  home.appendChild(picture);
  document.body.appendChild(home);
}
