import { updateUser } from '../account/users';

/** Changing the name or the password. An empty password stays as it was. */
export function createEditForm(name: () => string, onSaved: (newName: string) => void) {
  const form = document.createElement('form');
  form.autocomplete = 'off';
  form.innerHTML = `
    <label>שם משתמש<input name="user" maxlength="40" /></label>
    <label>סיסמה חדשה<input name="password" type="password" maxlength="40" /></label>
    <label>אימות סיסמה<input name="again" type="password" maxlength="40" /></label>
    <button>שמירה</button>
    <p></p>`;
  const field = (which: string) => form.elements.namedItem(which) as HTMLInputElement;
  const message = form.querySelector('p')!;

  form.addEventListener('keydown', (event) => event.stopPropagation()); // typing is not playing
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const newName = field('user').value.trim();
    const problem = await updateUser(name(), newName, field('password').value, field('again').value);
    message.textContent = problem ?? 'נשמר!';
    if (!problem) onSaved(newName);
  });

  /** Starts over, with the name as it is now. */
  function fill(): void {
    form.reset();
    field('user').value = name();
    message.textContent = '';
  }

  return { form, fill };
}
