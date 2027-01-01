import { showLogin } from './login';
import { showPage } from './page';
import { createUser } from './users';

/** The page for making a user. */
export function showSignup(onEnter: (user: string) => void): void {
  showPage({
    kind: 'signup',
    fields: [
      ['user', 'text', 'שם משתמש'],
      ['password', 'password', 'סיסמה'],
      ['again', 'password', 'אימות סיסמה'],
    ],
    submit: (value) => createUser(value('user').trim(), value('password'), value('again')),
    onDone: onEnter,
    onOther: () => showLogin(onEnter),
  });
}
