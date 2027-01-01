import { deleteUser } from '../account/users';
import { paintedButton } from '../paintedButton';
import { createEditForm } from './editForm';

/** The user who is playing, as the settings need them. */
export type Player = { name: string; rename(name: string): void; forget(): void };

const START = 'dragons-start'; // which page to open after leaving the game

/** Says whether the player asked to log out, and so should land on the login page. */
export function askedToLogin(): boolean {
  const asked = sessionStorage.getItem(START) === 'login';
  sessionStorage.removeItem(START);
  return asked;
}

/** Reloading is the clean way out of the game: it ends the world and any game with friends. */
function leave(to: 'home' | 'login'): void {
  sessionStorage.setItem(START, to);
  location.reload();
}

/** The gear in the top left corner, and what opens under it. */
export function createSettings() {
  let player: Player | undefined;

  const gear = document.createElement('button');
  gear.id = 'settings';
  gear.setAttribute('aria-label', 'הגדרות');
  gear.style.setProperty('--picture', `url(${import.meta.env.BASE_URL}assets/settings_button.webp)`);

  const menu = document.createElement('div');
  menu.id = 'settings-menu';
  menu.dir = 'rtl';
  menu.hidden = true;

  const edit = createEditForm(
    () => player!.name,
    (name) => player!.rename(name),
  );

  // Deleting is for ever, so it is asked about first.
  const sure = document.createElement('div');
  sure.innerHTML = '<p>למחוק את החשבון לתמיד?</p><button type="button" data-yes>כן, למחוק</button><button type="button">ביטול</button>';
  sure.addEventListener('click', (event) => {
    if (!(event.target instanceof HTMLButtonElement)) return;
    sure.hidden = true;
    if (!event.target.hasAttribute('data-yes') || !player) return;
    player.forget();
    deleteUser(player.name);
    leave('home');
  });

  const own = [
    paintedButton('edit_button', 'עריכת חשבון', () => {
      edit.fill();
      edit.form.hidden = !edit.form.hidden;
      sure.hidden = true;
    }),
    paintedButton('logout_button', 'התנתקות', () => leave('login')),
    paintedButton('to_home_button', 'דף הבית', () => leave('home')),
    paintedButton('delete_button', 'מחיקת חשבון', () => {
      sure.hidden = !sure.hidden;
      edit.form.hidden = true;
    }),
  ];
  menu.append(own[0]!, edit.form, own[1]!, own[2]!, own[3]!, sure);

  gear.addEventListener('click', () => {
    gear.blur();
    menu.hidden = !menu.hidden;
    edit.form.hidden = sure.hidden = true;
    // Before logging in there is no account to change: only the way home.
    for (const button of own) button.hidden = !player && button !== own[2];
  });
  document.body.append(gear, menu);

  return {
    signedIn(who: Player): void {
      player = who;
      menu.hidden = true;
    },
  };
}
