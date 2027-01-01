/** The "play with friends" button and its small window. */
export function createPanel(onHost: () => void, onJoin: (code: string) => void, onSample: () => boolean) {
  const button = document.createElement('button');
  button.id = 'friends';
  button.textContent = 'לשחק עם חברים';

  const panel = document.createElement('div');
  panel.id = 'friends-panel';
  panel.dir = 'rtl';
  panel.hidden = true;
  panel.innerHTML = `
    <button type="button" data-open>לפתוח משחק</button>
    <form><input inputmode="numeric" maxlength="5" placeholder="קוד של חבר" /><button>להצטרף</button></form>
    <button type="button" data-sample>להוסיף שחקן דוגמה</button>
    <p></p>`;
  document.body.append(button, panel);

  const status = panel.querySelector('p')!;
  const input = panel.querySelector('input')!;
  let code = ''; // of the game opened here, kept on screen

  button.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    button.blur(); // so that space flies, and does not press the button again
  });
  panel.querySelector('[data-open]')!.addEventListener('click', onHost);
  const sample = panel.querySelector<HTMLButtonElement>('[data-sample]')!;
  sample.addEventListener('click', () => {
    sample.textContent = onSample() ? 'להסיר את שחקן הדוגמה' : 'להוסיף שחקן דוגמה';
    sample.blur();
  });
  panel.querySelector('form')!.addEventListener('submit', (event) => {
    event.preventDefault();
    code = '';
    input.blur();
    onJoin(input.value.trim());
  });
  input.addEventListener('keydown', (event) => event.stopPropagation()); // typing does not move the dragon

  return {
    showStatus(text: string): void {
      status.textContent = code ? `הקוד שלך: ${code} · ${text}` : text;
    },
    showCode(opened: string): void {
      code = opened;
      status.textContent = `הקוד שלך: ${code}`;
    },
  };
}
