import { showPage } from './page';
import { showSignup } from './signup';
import { login } from './users';

/** The page for someone who already has a user. */
export function showLogin(onEnter: (user: string) => void): void {
  showPage({
    kind: 'login',
    fields: [
      ['user', 'text', 'שם משתמש'],
      ['password', 'password', 'סיסמה'],
    ],
    submit: (value) => login(value('user').trim(), value('password')),
    onDone: onEnter,
    onOther: () => showSignup(onEnter),
  });
}
