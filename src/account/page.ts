/** A page that is a picture, with real fields and buttons lying over the painted ones. */
type Options = {
  kind: 'signup' | 'login';
  fields: [name: string, type: 'text' | 'password', label: string][];
  /** What the main button does: resolves to the reason it did not work, if it did not. */
  submit: (value: (name: string) => string) => Promise<string | undefined>;
  onDone: (user: string) => void;
  /** The small button at the bottom, that leads to the other page. */
  onOther: () => void;
};

export function showPage({ kind, fields, submit, onDone, onOther }: Options): void {
  const page = document.createElement('div');
  page.className = `account ${kind}`;
  page.innerHTML = `
    <form style="background-image: url(${import.meta.env.BASE_URL}assets/${kind}.webp)" autocomplete="off">
      ${fields.map(([name, type, label]) => `<input name="${name}" type="${type}" maxlength="40" placeholder=" " aria-label="${label}" />`).join('')}
      <button type="submit" data-main aria-label="${kind === 'signup' ? 'יצירה' : 'התחברות'}"></button>
      <button type="button" data-other aria-label="${kind === 'signup' ? 'התחברות' : 'יצירת משתמש'}"></button>
      <p></p>
    </form>`;
  document.body.appendChild(page);

  const form = page.querySelector('form')!;
  const value = (name: string) => (form.elements.namedItem(name) as HTMLInputElement).value;

  page.addEventListener('keydown', (event) => event.stopPropagation()); // typing is not playing
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const problem = await submit(value);
    if (problem) {
      page.querySelector('p')!.textContent = problem;
      return;
    }
    page.remove();
    onDone(value('user').trim());
  });
  page.querySelector('[data-other]')!.addEventListener('click', () => {
    page.remove();
    onOther();
  });
}
